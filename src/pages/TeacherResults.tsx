import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Feedback, Loading } from '../components/Feedback';
import { describeError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { displayDate, quizPath, statusLabel } from '../lib/teacher';
import type { Page, VersionSummary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { AiAdvice } from '../v2/AiAdvice';
import { QueryPanel } from '../v2/ui';
import { saveFile } from '../v2/Classrooms';

type Summary = { completedAttempts: number; bestScore: number | null; averagePercent: number | null };
type Row = { attemptId: string; playerName: string; score: number; totalQuestions: number; durationSec: number; status: 'SUBMITTED' | 'TIMED_OUT'; finishedAt: string };
type Results = { page: Page<Row>; summary: Summary };
type Insights = { started: number; completed: number; learners: number; guests: number; pending: number;
  medianPercent: number | null; averagePercent?: number | null; passes: number; passEligible: number; partial: number; blank: number };
type Distribution = { questionId: string; position: number; text: string; presented: number; blank: number;
  options: { id: string; text: string; selected: number }[] };
type Stats = { distribution: { below50: number; from50Below80: number; atLeast80: number };
  hardest: { questionId: string; position: number; text: string; errorPercent: number }[] };

export function TeacherResults() {
  const id = useParams().id ?? '';
  return <ResultsPage key={id} id={id} />;
}

function ResultsPage({ id }: { id: string }) {
  const { call, download } = useAuth();
  const path = quizPath(id);
  const [version, setVersion] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState('score');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [comparison, setComparison] = useState('');
  const [showDistribution, setShowDistribution] = useState(false);
  const [timelineId, setTimelineId] = useState('');
  const versionQuery = version ? '?versionId=' + encodeURIComponent(version) : '';

  const filters = new URLSearchParams(version ? { versionId: version } : {});
  if (mode) filters.set('mode', mode);
  if (from) filters.set('from', from + 'T00:00:00Z');
  if (to) filters.set('to', to + 'T00:00:00Z');
  if (/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(assignmentId)) filters.set('assignmentId', assignmentId);
  const insightsQuery = '?' + filters.toString();
  const loadInsights = useCallback((signal: AbortSignal) => call<Insights>(path + '/insights' + insightsQuery, { signal }), [call, path, insightsQuery]);
  const insights = useQuery(loadInsights);
  const compareFilters = new URLSearchParams(filters);
  if (comparison) compareFilters.set('versionId', comparison);
  const comparisonQuery = '?' + compareFilters.toString();
  const comparisonData = useQuery(useCallback((signal: AbortSignal) => comparison
    ? call<Insights>(path + '/insights' + comparisonQuery, { signal }) : Promise.resolve(null), [call, comparison, path, comparisonQuery]));
  const optionData = useQuery(useCallback((signal: AbortSignal) => showDistribution
    ? call<Distribution[]>(path + '/option-distribution' + insightsQuery, { signal }) : Promise.resolve([]),
  [call, insightsQuery, path, showDistribution]));
  const loadVersions = useCallback((signal: AbortSignal) => call<VersionSummary[]>(path + '/versions', { signal }), [call, path]);
  const loadStats = useCallback((signal: AbortSignal) => call<Stats>(path + '/stats' + versionQuery, { signal }), [call, path, versionQuery]);
  const loadResults = useCallback((signal: AbortSignal) => {
    const search = new URLSearchParams({ sort, page: String(page), size: '20' });
    if (version) search.set('versionId', version);
    return call<Results>(path + '/results?' + search, { signal });
  }, [call, path, page, sort, version]);

  const versions = useQuery(loadVersions);
  const stats = useQuery(loadStats);
  const results = useQuery(loadResults);

  async function exportFile(format: 'csv' | 'xlsx' | 'pdf') {
    setError('');
    setExporting(true);
    try {
      const blob = await download(path + '/results.' + format + (format === 'csv' ? versionQuery : insightsQuery));
      saveFile(blob, 'quizhub-' + id + '.' + format);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setExporting(false);
    }
  }

  const summary = results.data?.summary;
  return <main className="content form-stack">
    <Link to={'/teacher/quizzes/' + id + '/edit'} className="back-link">← Redaktor</Link>
    <header className="section-heading"><div><p className="eyebrow">Müəllim paneli</p><h1>Nəticələr</h1></div>
      <button className="button primary" disabled={exporting || !results.data} onClick={() => void exportFile('csv')}>CSV yüklə</button>
    </header>
    <div className="columns-two filters">
      <label>Versiya<select value={version} onChange={event => { setVersion(event.target.value); setPage(0); }}>
        <option value="">Cari dərc olunmuş versiya</option>
        {versions.data?.filter(item => item.status !== 'DRAFT').map(item =>
          <option key={item.id} value={item.id}>v{item.versionNumber} · {statusLabel[item.status]}</option>)}
      </select></label>
      <label>Sıralama<select value={sort} onChange={event => { setSort(event.target.value); setPage(0); }}>
        <option value="score">Ən yüksək xal</option><option value="finishedAt">Ən yeni cəhd</option><option value="durationSec">Ən qısa müddət</option>
      </select></label>
    </div>
    {Boolean(error || results.error || stats.error || versions.error) &&
      <Feedback>{error || describeError(results.error || stats.error || versions.error)}</Feedback>}
    {results.loading && <Loading />}
    {summary && <div className="stats-grid">
      <div className="panel metric"><p>Bitmiş cəhdlər</p><strong>{summary.completedAttempts}</strong></div>
      <div className="panel metric"><p>Ən yüksək xal</p><strong>{summary.bestScore ?? '—'}</strong></div>
      <div className="panel metric"><p>Orta faiz</p><strong>{summary.averagePercent === null ? '—' : summary.averagePercent + '%'}</strong></div>
    </div>}
    <details className="panel form-stack">
      <summary>Geniş statistika və filtrlənmiş ixrac</summary>
      <div className="columns-two filters">
        <label>Oyun rejimi<select value={mode} onChange={event => setMode(event.target.value)}>
          <option value="">Hamısı</option><option value="ASSESSMENT">Qiymətləndirmə</option><option value="PRACTICE">Məşq</option>
        </select></label>
        <label>Tapşırıq identifikatoru<input value={assignmentId} onChange={event => setAssignmentId(event.target.value.trim())} /></label>
        <label>Başlanğıc günü (UTC)<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label>Son gün (UTC, daxil deyil)<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
      </div>
      <div className="actions">
        <button className="button" disabled={exporting || !insights.data} onClick={() => void exportFile('xlsx')}>XLSX yüklə</button>
        <button className="button" disabled={exporting || !insights.data} onClick={() => void exportFile('pdf')}>PDF yüklə</button>
      </div>
      {insights.loading && <Loading />}
      {Boolean(insights.error) && <Feedback>{describeError(insights.error)}</Feedback>}
      {insights.data && <dl className="result-breakdown">
        <div><dt>Tamamlanıb / başladı</dt><dd>{insights.data.completed} / {insights.data.started}</dd></div>
        <div><dt>Tələbə hesabı / qonaq cəhdi</dt><dd>{insights.data.learners} / {insights.data.guests}</dd></div>
        <div><dt>Median nəticə</dt><dd>{insights.data.medianPercent == null ? '—' : insights.data.medianPercent + '%'}</dd></div>
        <div><dt>Qiymət gözləyir</dt><dd>{insights.data.pending}</dd></div>
        <div><dt>Keçid həddini ödəyib</dt><dd>{insights.data.passes} / {insights.data.passEligible}</dd></div>
        <div><dt>Qismən / boş cavab</dt><dd>{insights.data.partial} / {insights.data.blank}</dd></div>
      </dl>}
      <AiAdvice key={version} target={{ quizId: id, versionId: version || null }} />
    </details>
    <section className="panel form-stack">
      <h2>Versiyaların müqayisəsi</h2>
      <label>Müqayisə ediləcək versiya<select value={comparison} onChange={event => setComparison(event.target.value)}>
        <option value="">Versiya seç</option>
        {versions.data?.filter(item => item.status !== 'DRAFT' && item.id !== (version || versions.data?.find(candidate => candidate.status === 'PUBLISHED')?.id))
          .map(item => <option key={item.id} value={item.id}>v{item.versionNumber} · {item.title}</option>)}
      </select></label>
      {comparison && <QueryPanel query={comparisonData}>{other => other && insights.data && <div className="table-wrap"><table>
        <thead><tr><th scope="col">Göstərici</th><th scope="col">Əsas versiya</th><th scope="col">Müqayisə versiyası</th></tr></thead>
        <tbody>{([
          ['Tamamlanmış cəhd', insights.data.completed, other.completed],
          ['Orta faiz', insights.data.averagePercent, other.averagePercent],
          ['Median faiz', insights.data.medianPercent, other.medianPercent],
          ['Keçən / qiymətləndirilən', insights.data.passes + ' / ' + insights.data.passEligible, other.passes + ' / ' + other.passEligible],
        ] as const).map(([label, left, right]) => <tr key={label}><th scope="row">{label}</th><td>{left ?? '—'}</td><td>{right ?? '—'}</td></tr>)}</tbody>
      </table></div>}</QueryPanel>}
    </section>
    <details className="panel form-stack" onToggle={event => setShowDistribution(event.currentTarget.open)}>
      <summary>Cavab variantlarının paylanması</summary>
      {showDistribution && <QueryPanel query={optionData}>{items => items.length === 0 ? <p>Məlumat yoxdur.</p> : items.map(item =>
        <article key={item.questionId} className="form-stack"><h3>{item.position}. {item.text}</h3>
          <p>{item.presented} təqdim edilib · {item.blank} boş cavab</p>
          <ul className="learner-list">{item.options.map(option => <li key={option.id} className="split">
            <span>{option.text}</span><strong>{option.selected} / {item.presented}</strong>
          </li>)}</ul>
        </article>)}</QueryPanel>}
    </details>
    {results.data && <section className="panel form-stack">
      <h2>Cəhdlər</h2>
      {results.data.page.content.length === 0 ? <p className="muted">Bu versiyada tamamlanmış cəhd yoxdur.</p> :
        <div className="table-wrap"><table>
          <thead><tr><th>İştirakçı</th><th>Xal</th><th>Status</th><th>Müddət</th><th>Bitmə vaxtı</th><th>Hadisələr</th></tr></thead>
          <tbody>{results.data.page.content.map(row => <tr key={row.attemptId}>
            <td>{row.playerName}</td><td>{row.score} / {row.totalQuestions}</td>
            <td>{row.status === 'SUBMITTED' ? 'Tamamlanıb' : 'Vaxt bitib'}</td><td>{row.durationSec} san.</td>
            <td>{displayDate(row.finishedAt)}</td>
            <td><button className="button" type="button" aria-expanded={timelineId === row.attemptId}
              onClick={() => setTimelineId(current => current === row.attemptId ? '' : row.attemptId)}>Hadisələr</button></td>
          </tr>)}</tbody>
        </table></div>}
      {results.data.page.totalPages > 1 && <nav className="actions" aria-label="Nəticə səhifələri">
        <button className="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Əvvəlki</button>
        <span>{page + 1} / {results.data.page.totalPages}</span>
        <button className="button" disabled={results.data.page.last} onClick={() => setPage(page + 1)}>Növbəti</button>
      </nav>}
    </section>}
    {timelineId && <AttemptTimeline key={timelineId} path={path + '/attempts/' + timelineId + '/events'} />}
    {stats.data && <div className="columns-two">
      <section className="panel form-stack"><h2>Faiz paylanması</h2>
        {Object.entries({ '0–49%': stats.data.distribution.below50, '50–79%': stats.data.distribution.from50Below80, '80–100%': stats.data.distribution.atLeast80 }).map(([range, count]) =>
          <div key={range}><div className="split"><span>{range}</span><strong>{count}</strong></div>
            <progress max={Math.max(1, summary?.completedAttempts ?? 0)} value={count} aria-label={range} /></div>)}
      </section>
      <section className="panel form-stack"><h2>Ən çətin suallar</h2>
        {stats.data.hardest.length === 0 ? <p className="muted">Məlumat yoxdur.</p> : stats.data.hardest.map(question =>
          <div className="version-row" key={question.questionId}><span>{question.position}. {question.text}</span><strong>{question.errorPercent}%</strong></div>)}
      </section>
    </div>}
  </main>;
}

const eventLabels: Record<string, string> = { VISIBILITY_HIDDEN: 'Tab gizləndi', FULLSCREEN_EXIT: 'Tam ekrandan çıxıldı', RECONNECT: 'Bağlantı bərpa olundu', DUPLICATE_CONNECTION: 'Paralel bağlantı müşahidə olunub', UNUSUAL_ANSWER_TIMING: 'Qısa cavab aralıqları müşahidə olunub' };
function AttemptTimeline({ path }: { path: string }) {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<{ type: string; occurredAt: string }[]>(path, { signal }), [call, path]);
  const { data, error, loading } = useQuery(load);
  return <section className="panel form-stack"><h2>Cəhd hadisələri</h2>
    {loading && <Loading />}{Boolean(error) && <Feedback>{describeError(error)}</Feedback>}
    {data && (data.length ? <ul>{data.map((event, index) => <li key={event.occurredAt + index}>
      {eventLabels[event.type] ?? event.type} · {displayDate(event.occurredAt)}</li>)}</ul> : <p className="muted">Hadisə qeydə alınmayıb.</p>)}
  </section>;
}
