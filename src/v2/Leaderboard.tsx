import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useQuery } from '../lib/useQuery';
import { rankMetrics, rankPeriods } from './model';
import type { RankMetric, RankPeriod } from './model';
import { v2 } from './service';
import { Pages, QueryPanel } from './ui';

function OwnPosition({ metric, period }: { metric: RankMetric; period: RankPeriod }) {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => v2.ownRank(call, metric, period, signal), [call, metric, period]);
  const query = useQuery(load);
  return <QueryPanel query={query}>{data => <p className="panel">
    {data.row ? 'Sənin sıran: ' + data.row.rank
      : data.reason === 'OPTED_OUT' ? <>Qlobal sıralama üçün razılıq verə bilərsən. <Link to="/student/settings">Profil</Link></>
      : data.reason === 'INSUFFICIENT_SAMPLE' ? 'Bu metrik üçün nümunə sayı kifayət etmir.' : 'Bu dövrdə uyğun nəticən yoxdur.'}
  </p>}</QueryPanel>;
}

const decimal = new Intl.NumberFormat('az', { maximumFractionDigits: 2 });

export function Leaderboard() {
  const { account } = useAuth();
  const [metric, setMetric] = useState<RankMetric>('RANK_POINTS');
  const [period, setPeriod] = useState<RankPeriod>('ALL_TIME');
  const [page, setPage] = useState(0);
  const load = useCallback((signal: AbortSignal) => v2.ranks(metric, period, page, signal), [metric, period, page]);
  const query = useQuery(load);
  return <main className="content form-stack">
    <h1>Qlobal sıralama</h1>
    <p>Hesabla tamamlanan uyğun açıq viktorinalar sıralanır. Hər viktorinanın ilk uyğun nəticəsi hesablanır.</p>
    <div className="columns-two">
      <label>Metrik<select value={metric} onChange={event => { setMetric(event.target.value as RankMetric); setPage(0); }}>
        {Object.entries(rankMetrics).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
      <label>Dövr (UTC)<select value={period} onChange={event => { setPeriod(event.target.value as RankPeriod); setPage(0); }}>
        {Object.entries(rankPeriods).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
    </div>
    {metric === 'BEST_ACCURACY' && <p className="muted">Minimum 3 viktorina və 20 cavab.</p>}
    {metric === 'BEST_AVERAGE' && <p className="muted">Minimum 3 viktorina.</p>}
    {account?.role === 'STUDENT' && <OwnPosition metric={metric} period={period} />}
    <QueryPanel query={query}>{data => <>
      {data.rows.length === 0 ? <p className="muted">Bu seçim üçün uyğun nəticə yoxdur.</p> : <>
        {page === 0 && <div className="stats-grid">{data.rows.slice(0, 3).map(row => <div className="panel" key={row.rank}>
          <strong>{row.rank}. {row.alias}</strong><p>{decimal.format(row.rankPoints)} xal</p>
        </div>)}</div>}
        <div className="table-wrap"><table>
          <caption>{rankMetrics[data.metric]} · {rankPeriods[data.period]}</caption>
          <thead><tr><th scope="col">Sıra</th><th scope="col">Ləqəb</th><th scope="col">Xal</th><th scope="col">Viktorina</th><th scope="col">Cavab</th><th scope="col">Düzgün</th><th scope="col">Dəqiqlik</th><th scope="col">Orta</th></tr></thead>
          <tbody>{data.rows.map(row => <tr key={row.rank}>
            <td>{row.rank}</td><th scope="row">{row.alias}</th><td>{decimal.format(row.rankPoints)}</td>
            <td>{row.quizzes}</td><td>{row.answered}</td><td>{row.correct}</td><td>{decimal.format(row.accuracy)}%</td><td>{decimal.format(row.average)}%</td>
          </tr>)}</tbody>
        </table></div>
      </>}
      <Pages page={page} total={Math.ceil(data.total / data.size)} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}
