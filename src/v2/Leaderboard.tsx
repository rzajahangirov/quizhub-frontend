import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useQuery } from '../lib/useQuery';
import { rankMetrics, rankPeriods } from './model';
import type { OwnRank, RankMetric, RankPeriod, RankRow } from './model';
import { v2 } from './service';
import { Pages, QueryPanel } from './ui';

const decimal = new Intl.NumberFormat('az', { maximumFractionDigits: 2 });
const periodOrder: RankPeriod[] = ['ALL_TIME', 'THIS_MONTH', 'LAST_30_DAYS', 'LAST_7_DAYS'];
const metricOrder: RankMetric[] = ['RANK_POINTS', 'BEST_ACCURACY', 'BEST_AVERAGE', 'MOST_QUIZZES', 'MOST_CORRECT', 'MOST_ANSWERED'];

/** The figure a row is ranked by, formatted for display. */
export function headline(row: RankRow, metric: RankMetric) {
  switch (metric) {
    case 'BEST_ACCURACY': return decimal.format(row.accuracy) + '%';
    case 'BEST_AVERAGE': return decimal.format(row.average) + '%';
    case 'MOST_QUIZZES': return row.quizzes + ' viktorina';
    case 'MOST_CORRECT': return row.correct + ' düzgün';
    case 'MOST_ANSWERED': return row.answered + ' cavab';
    default: return decimal.format(row.rankPoints) + ' xal';
  }
}

function initials(alias: string) {
  return alias.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase() || '?';
}

function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return <div className="pill-row" role="radiogroup" aria-label={label}>
    {options.map(([key, text]) => <button key={key} type="button" role="radio" className="pill" aria-checked={value === key} onClick={() => onChange(key)}>{text}</button>)}
  </div>;
}

function Podium({ rows, metric }: { rows: RankRow[]; metric: RankMetric }) {
  const places = [
    { row: rows[1], className: 'second' }, { row: rows[0], className: 'first' }, { row: rows[2], className: 'third' },
  ];
  return <ol className="podium" aria-label="İlk üç yer">
    {places.map(({ row, className }) => !row ? <li key={className} className={className + ' empty'} aria-hidden="true"><div className="step" /></li>
      : <li key={row.rank} className={className}>
      <span className="avatar" aria-hidden="true">{initials(row.alias)}</span>
      <span className="name">{row.alias}</span>
      <span className="chip">{decimal.format(row.accuracy)}% dəqiqlik</span>
      <div className="step"><b>{row.rank}</b><span>{headline(row, metric)}</span></div>
    </li>)}
  </ol>;
}

function OwnPosition({ own, metric }: { own: OwnRank; metric: RankMetric }) {
  if (own.row) return <section className="you-card" aria-label="Sənin yerin">
    <span className="rank-badge">#{own.row.rank}</span>
    <div><strong>Sən, {own.row.alias}</strong><p className="muted">{headline(own.row, metric)}, {own.row.quizzes} reytinqli viktorina</p></div>
  </section>;
  return <section className="you-card" aria-label="Sənin yerin">
    <span className="rank-badge">—</span>
    <p>{own.reason === 'OPTED_OUT' ? <>Qlobal sıralamada görünmək üçün <Link to="/student/settings">profildə razılıq ver</Link>.</>
      : own.reason === 'INSUFFICIENT_SAMPLE' ? 'Bu metrik üçün nümunə sayı hələ kifayət etmir.' : 'Bu dövrdə reytinqli nəticən yoxdur.'}</p>
  </section>;
}

export function Leaderboard() {
  const { account, call } = useAuth();
  const student = account?.role === 'STUDENT';
  const [metric, setMetric] = useState<RankMetric>('RANK_POINTS');
  const [period, setPeriod] = useState<RankPeriod>('ALL_TIME');
  const [page, setPage] = useState(0);
  const query = useQuery(useCallback((signal: AbortSignal) => v2.ranks(metric, period, page, signal), [metric, period, page]));
  const own = useQuery(useCallback((signal: AbortSignal) => student ? v2.ownRank(call, metric, period, signal) : Promise.resolve(null), [call, metric, period, student]));
  const ownRow = own.data?.row ?? null;
  return <main className="content form-stack">
    <div className="form-stack">
      <h1>Qlobal sıralama</h1>
      <p className="muted">Hesabla oynanan reytinqli açıq viktorinalar sayılır. Hər viktorinanın yalnız ilk nəticəsi hesaba düşür.</p>
    </div>
    <Pills label="Dövr" value={period} options={periodOrder.map(key => [key, rankPeriods[key]])} onChange={next => { setPeriod(next); setPage(0); }} />
    <Pills label="Metrik" value={metric} options={metricOrder.map(key => [key, rankMetrics[key]])} onChange={next => { setMetric(next); setPage(0); }} />
    {metric === 'BEST_ACCURACY' && <p className="muted">Minimum 3 viktorina və 20 cavab.</p>}
    {metric === 'BEST_AVERAGE' && <p className="muted">Minimum 3 viktorina.</p>}
    {student && own.data && <OwnPosition own={own.data} metric={metric} />}
    <QueryPanel query={query}>{data => <>
      {data.rows.length === 0 ? <div className="empty-state"><p>Bu seçim üçün hələ nəticə yoxdur.</p></div> : <>
        {page === 0 && <Podium rows={data.rows.slice(0, 3)} metric={data.metric} />}
        <div className="table-wrap"><table className="rank-table">
          <caption>{rankMetrics[data.metric]}, {rankPeriods[data.period].toLowerCase()}</caption>
          <thead><tr><th scope="col">Yer</th><th scope="col">Ləqəb</th><th scope="col">Xal</th><th scope="col">Viktorina</th><th scope="col">Cavab</th><th scope="col">Düzgün</th><th scope="col">Dəqiqlik</th><th scope="col">Orta</th></tr></thead>
          <tbody>{data.rows.map(row => <tr key={row.rank} className={ownRow?.rank === row.rank ? 'you' : undefined} aria-current={ownRow?.rank === row.rank ? 'true' : undefined}>
            <td><span className="rank-badge">{row.rank}</span></td><th scope="row">{row.alias}</th><td>{decimal.format(row.rankPoints)}</td>
            <td>{row.quizzes}</td><td>{row.answered}</td><td>{row.correct}</td><td>{decimal.format(row.accuracy)}%</td><td>{decimal.format(row.average)}%</td>
          </tr>)}</tbody>
        </table></div>
      </>}
      <Pages page={page} total={Math.ceil(data.total / data.size)} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}
