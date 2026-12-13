import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Page } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { AiAdvice } from './AiAdvice';
import { search } from './service';
import { Pages, QueryPanel } from './ui';

type GradeItem = { id: string; revision: number; quizTitle: string; prompt: string; rubric: string;
  learnerAlias: string; answer: string; maxPoints: number; points: number | null; feedback: string | null; finalized: boolean };

export function Grading() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState('PENDING');
  const query = useQuery(useCallback((signal: AbortSignal) =>
    call<Page<GradeItem>>('/teacher/grading' + search({ page, status }), { signal }), [call, page, status]));
  return <main className="content form-stack">
    <Link to="/teacher" className="back-link">← Müəllim paneli</Link>
    <h1>Əl ilə qiymətləndirmə</h1>
    <label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
      <option value="PENDING">Gözləyən</option><option value="FINALIZED">Qiymətləndirilmiş</option>
    </select></label>
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Bu statusda cavab yoxdur.</p>}
      {data.content.map(item => <GradeForm key={item.id + ':' + item.revision} item={item} refresh={query.reload} />)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

function GradeForm({ item, refresh }: { item: GradeItem; refresh: () => void }) {
  const { call } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function grade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      await call('/teacher/grading/answers/' + item.id, jsonRequest('PUT', {
        revision: item.revision, points: Number(fields.get('points')),
        feedback: String(fields.get('feedback')).trim(), reason: item.finalized ? String(fields.get('reason')).trim() : null,
      }));
      refresh();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-stack"><form className="form-stack" onSubmit={event => void grade(event)}>
    <h2>{item.quizTitle}</h2><p>{item.prompt}</p><p className="muted">{item.rubric}</p>
    <blockquote className="student-answer">{item.answer}</blockquote>
    <p>{item.learnerAlias}</p>
    <label>Xal (maksimum {item.maxPoints})<input name="points" required type="number" min={0} max={item.maxPoints} step="0.01" defaultValue={item.points ?? ''} /></label>
    <label>Rəy<textarea name="feedback" maxLength={2000} defaultValue={item.feedback ?? ''} /></label>
    {item.finalized && <label>Dəyişikliyin səbəbi<textarea name="reason" maxLength={500} required /></label>}
    {error && <Feedback>{error}</Feedback>}
    <button className="button primary align-start" disabled={busy}>Qiyməti saxla</button>
  </form>{!item.finalized && <AiAdvice target={{ answerId: item.id }} />}</section>;
}
