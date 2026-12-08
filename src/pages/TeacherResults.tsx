import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Feedback, Loading } from '../components/Feedback';
import { describeError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { displayDate, quizPath, statusLabel } from '../lib/teacher';
import type { Page, VersionSummary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';

type Summary = { completedAttempts: number; bestScore: number | null; averagePercent: number | null };
type Row = { attemptId: string; playerName: string; score: number; totalQuestions: number; durationSec: number; status: 'SUBMITTED' | 'TIMED_OUT'; finishedAt: string };
type Results = { page: Page<Row>; summary: Summary };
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
  const versionQuery = version ? '?versionId=' + encodeURIComponent(version) : '';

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

  async function exportCsv() {
    setError('');
    setExporting(true);
    try {
      const blob = await download(path + '/results.csv' + versionQuery);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'quizhub-' + id + '.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <button className="button primary" disabled={exporting || !results.data} onClick={() => void exportCsv()}>CSV yüklə</button>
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
    {results.data && <section className="panel form-stack">
      <h2>Cəhdlər</h2>
      {results.data.page.content.length === 0 ? <p className="muted">Bu versiyada tamamlanmış cəhd yoxdur.</p> :
        <div className="table-wrap"><table>
          <thead><tr><th>İştirakçı</th><th>Xal</th><th>Status</th><th>Müddət</th><th>Bitmə vaxtı</th></tr></thead>
          <tbody>{results.data.page.content.map(row => <tr key={row.attemptId}>
            <td>{row.playerName}</td><td>{row.score} / {row.totalQuestions}</td>
            <td>{row.status === 'SUBMITTED' ? 'Tamamlanıb' : 'Vaxt bitib'}</td><td>{row.durationSec} san.</td>
            <td>{displayDate(row.finishedAt)}</td>
          </tr>)}</tbody>
        </table></div>}
      {results.data.page.totalPages > 1 && <nav className="actions" aria-label="Nəticə səhifələri">
        <button className="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Əvvəlki</button>
        <span>{page + 1} / {results.data.page.totalPages}</span>
        <button className="button" disabled={results.data.page.last} onClick={() => setPage(page + 1)}>Növbəti</button>
      </nav>}
    </section>}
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
