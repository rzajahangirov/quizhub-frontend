import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { displayDate } from '../lib/teacher';
import type { Page } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { saveFile } from './Classrooms';
import { difficulties, questionTypes } from './model';
import type { Notification, TypedQuestion } from './model';
import { search } from './service';
import { Pages, QueryPanel } from './ui';
import { QuestionImage } from './QuestionImage';

const notificationLabels: Record<string, string> = {
  ASSIGNMENT_PUBLISHED: 'Yeni sinif tapşırığı dərc edildi.',
  ASSIGNMENT_DUE_SOON: 'Tapşırığın son tarixi yaxınlaşır.',
  GRADE_FINALIZED: 'Cəhdinizin qiyməti hazırdır.',
  ACHIEVEMENT_EARNED: 'Yeni nailiyyət qazandınız.',
  CLASSROOM_APPROVED: 'Sinif üzvlüyünüz təsdiqləndi.',
  QUIZ_MODERATION_NOTICE: 'Viktorinanızın açıq kataloq statusu dəyişdi.',
};
function notificationPath(item: Notification) {
  if (item.type === 'LIVE_INVITE' && item.joinCode) return '/live/' + encodeURIComponent(item.joinCode);
  const id = item.resourceId ? encodeURIComponent(item.resourceId) : null;
  if (item.type === 'ACHIEVEMENT_EARNED') return '/student/achievements';
  if (!id) return null;
  switch (item.type) {
    case 'ASSIGNMENT_PUBLISHED': case 'ASSIGNMENT_DUE_SOON': return '/student/assignments/' + id;
    case 'GRADE_FINALIZED': return '/student/history/' + id;
    case 'CLASSROOM_APPROVED': return '/student/classrooms/' + id;
    case 'QUIZ_MODERATION_NOTICE': return '/teacher/quizzes/' + id + '/edit';
    default: return null;
  }
}

export function Inbox() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const query = useQuery(useCallback((signal: AbortSignal) =>
    call<{ page: Page<Notification>; unread: number }>('/notifications' + search({ page }), { signal }), [call, page]));
  async function mark(id?: string) {
    setBusy(true); setError('');
    try {
      await call(id ? '/notifications/' + id + '/read' : '/notifications/read-all', { method: id ? 'PATCH' : 'POST' });
      query.reload();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack"><h1>Bildirişlər</h1>
    {error && <Feedback>{error}</Feedback>}
    <QueryPanel query={query}>{data => <>
      <div className="actions"><p>{data.unread} oxunmamış bildiriş</p>
        <button className="button" disabled={busy || !data.unread} onClick={() => void mark()}>Hamısını oxunmuş et</button>
      </div>
      {!data.page.content.length && <p className="muted">Bildiriş yoxdur.</p>}
      {data.page.content.map(item => {
        const path = notificationPath(item);
        const label = notificationLabels[item.type] ?? item.message;
        return <article className="panel split" key={item.id}>
          <div>{path ? <Link to={path}>{label}</Link> : <p>{label}</p>}<p className="muted">{displayDate(item.createdAt)}</p></div>
          {!item.readAt && <button className="button" disabled={busy} onClick={() => void mark(item.id)}>Oxundu</button>}
        </article>;
      })}
      <Pages page={page} total={data.page.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

type ImportRow = { row: number; text: string; errors: string[] };
type ImportPreview = { importId: string; rows: ImportRow[]; valid: boolean };

export function CsvImport({ path, revision, refresh }: { path: string; revision?: number; refresh: () => void }) {
  const { call, download } = useAuth();
  const importPath = path + (revision === undefined ? '/import' : '/draft/import');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    setPreview(null); setError('');
    if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024) {
      setError('Maksimum 2 MB həcmli CSV seçin.'); return;
    }
    setBusy(true);
    try { setPreview(await call<ImportPreview>(importPath + '/preview', { method: 'POST', body: form })); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  async function apply() {
    if (!preview?.valid) return;
    setBusy(true); setError('');
    try { await call(importPath, jsonRequest('POST', { importId: preview.importId, revision })); setPreview(null); refresh(); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-stack"><h2>CSV idxalı</h2>
    <button className="button align-start" onClick={() => void download('/quizzes/import/template.csv')
      .then(blob => saveFile(blob, 'quizhub-questions.csv')).catch(failure => setError(describeError(failure)))}>CSV şablonunu yüklə</button>
    <form className="actions" onSubmit={event => void verify(event)}>
      <label>Sual faylı<input required type="file" name="file" accept=".csv,text/csv" /></label>
      <button className="button" disabled={busy}>Faylı yoxla</button>
    </form>
    {error && <Feedback>{error}</Feedback>}
    {preview && <><ol>{preview.rows.map(row => <li key={row.row}>{row.text}
      {row.errors.length > 0 && <p><Feedback>{row.errors.join(' · ')}</Feedback></p>}
    </li>)}</ol>
      <button className="button primary align-start" disabled={busy || !preview.valid} onClick={() => void apply()}>{revision === undefined ? 'Banka əlavə et' : 'Qaralamaya əlavə et'}</button></>}
  </section>;
}

type AiJob = { id: string; status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED'; suggestions: TypedQuestion[]; errorCode: string | null };
export function AuthoringAssistant({ onApply }: { onApply: (question: TypedQuestion) => Promise<void> }) {
  const { call } = useAuth();
  const capabilities = useQuery(useCallback((signal: AbortSignal) => call<{ configured: boolean; purposes: string[] }>('/ai/capabilities', { signal }), [call]));
  const [job, setJob] = useState<AiJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState<number[]>([]);
  const [extraction, setExtraction] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  async function previewFile() {
    if (!file) return;
    setBusy(true); setError('');
    const body = new FormData(); body.set('file', file);
    try { setExtraction((await call<{ text: string }>('/ai/documents/preview', { method: 'POST', body })).text); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!job || !['PENDING', 'RUNNING'].includes(job.status)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void call<AiJob>('/ai/jobs/' + job.id, { signal: controller.signal })
        .then(next => { if (!controller.signal.aborted) setJob(next); })
        .catch(failure => { if (!controller.signal.aborted) setError(describeError(failure)); });
    }, 1800);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [call, job]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const file = fields.get('file');
    const document = file instanceof File && file.size > 0;
    if (document && file.size > 10 * 1024 * 1024) { setError('Fayl maksimum 10 MB ola bilər.'); return; }
    setError(''); setBusy(true); setGenerating(true); setApplied([]);
    try {
      setJob(await call<AiJob>(document ? '/ai/jobs/from-document' : '/ai/jobs', document
        ? { method: 'POST', body: fields } : jsonRequest('POST', { topic: String(fields.get('topic')).trim(),
          count: Number(fields.get('count')), language: fields.get('language'), difficulty: fields.get('difficulty'), types: [fields.get('type')] })));
    } catch (failure) { setError(describeError(failure, { 503: 'AI provayderi konfiqurasiya edilməyib.' })); }
    finally { setBusy(false); setGenerating(false); }
  }

  async function add(index: number, question: TypedQuestion) {
    setBusy(true); setError('');
    try { await onApply(question); setApplied(current => [...current, index]); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  return <section className="panel form-stack"><h2>AI ilə sual hazırla</h2>
    <QueryPanel query={capabilities}>{data => data.configured ? <form className="form-stack" onSubmit={event => void generate(event)}>
      <label>Mövzu<input name="topic" maxLength={300} /></label>
      <label>PDF və ya DOCX<input name="file" type="file" accept=".pdf,.docx" onChange={event => {
        setFile(event.target.files?.[0] ?? null); setExtraction('');
      }} /></label>
      {file && <button type="button" className="button align-start" disabled={busy} onClick={() => void previewFile()}>Mətni önizlə</button>}
      {extraction && <textarea aria-label="Çıxarılan mətn" value={extraction} readOnly rows={8} />}
      <div className="columns-two">
        <label>Sual sayı<input name="count" required type="number" min={1} max={20} defaultValue={3} /></label>
        <label>Dil<select name="language"><option>AZ</option><option>EN</option></select></label>
        <label>Çətinlik<select name="difficulty">{Object.entries(difficulties).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Tip<select name="type">{Object.entries(questionTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <button className="button primary align-start" disabled={busy || Boolean(job && ['PENDING', 'RUNNING'].includes(job.status))}>{generating ? 'Hazırlanır…' : 'Təklif al'}</button>
      {generating && <p role="status" className="muted">Süni intellekt sualları hazırlayır. Sualların sayından asılı olaraq bu, bir neçə dəqiqə çəkə bilər.</p>}
    </form> : <Feedback variant="info">AI provayderi konfiqurasiya edilməyib.</Feedback>}</QueryPanel>
    {error && <Feedback>{error}</Feedback>}
    {job && <p role="status">{{ PENDING: 'Növbədə', RUNNING: 'Hazırlanır', SUCCEEDED: 'Təkliflər hazırdır', FAILED: 'Əməliyyat uğursuz oldu', CANCELLED: 'Ləğv edildi' }[job.status]}</p>}
    {job && ['PENDING', 'RUNNING'].includes(job.status) && <button className="button" disabled={busy} onClick={() => {
      void call<AiJob>('/ai/jobs/' + job.id + '/cancel', { method: 'POST' }).then(setJob).catch(failure => setError(describeError(failure)));
    }}>Ləğv et</button>}
    {job?.status === 'SUCCEEDED' && job.suggestions.map((item, index) => <article className="panel split" key={index}>
      <div><p>{item.text}</p><small>{questionTypes[item.type]} · {item.points} xal</small></div>
      <button className="button" disabled={busy || applied.includes(index)} onClick={() => void add(index, item)}>{applied.includes(index) ? 'Əlavə olundu' : 'Qaralamaya əlavə et'}</button>
    </article>)}
  </section>;
}

export function MediaPicker({ value, onChange }: { value?: string; onChange: (id: string | undefined) => void }) {
  const { call } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function upload(file: File | undefined) {
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Maksimum 5 MB PNG, JPEG və ya WebP seçin.'); return;
    }
    setBusy(true);
    const body = new FormData(); body.set('file', file);
    try { onChange((await call<{ id: string }>('/media', { method: 'POST', body })).id); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <div className="form-stack">
    <label>Sual şəkli (PNG, JPEG və ya WebP)<input disabled={busy} type="file" accept="image/png,image/jpeg,image/webp"
      onChange={event => void upload(event.target.files?.[0])} /></label>
    {value && <QuestionImage id={value} />}
    {value && <button type="button" className="button align-start" onClick={() => onChange(undefined)}>Şəkil seçimini sil</button>}
    {error && <Feedback>{error}</Feedback>}
  </div>;
}

type ModerationItem = { id: string; label: string; status: string; role?: string };
const moderationRoutes = { quizzes: '/admin/quizzes', users: '/admin/users', reports: '/admin/reports' };
export function Admin() {
  const { call } = useAuth();
  const [tab, setTab] = useState<keyof typeof moderationRoutes>('quizzes');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const overview = useQuery(useCallback((signal: AbortSignal) => call<{ students: number; teachers: number; publicQuizzes: number; openReports: number }>('/admin/overview', { signal }), [call]));
  const listing = useQuery(useCallback((signal: AbortSignal) => call<Page<ModerationItem>>(moderationRoutes[tab] + search({ page }), { signal }), [call, page, tab]));
  async function update(event: FormEvent<HTMLFormElement>, item: ModerationItem) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    setBusy(true); setError('');
    try {
      const action = tab === 'quizzes' ? '/moderation' : tab === 'users' ? '/status' : '';
      const status = tab === 'reports' ? 'RESOLVED' : tab === 'users'
        ? item.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED'
        : item.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN';
      await call(moderationRoutes[tab] + '/' + item.id + action, jsonRequest('PATCH', { status, reason }));
      listing.reload(); overview.reload();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack"><h1>Platforma idarəetməsi</h1>
    <QueryPanel query={overview}>{data => <dl className="stats-grid learner-metrics">
      <div className="panel"><dt>Tələbə</dt><dd>{data.students}</dd></div><div className="panel"><dt>Müəllim</dt><dd>{data.teachers}</dd></div>
      <div className="panel"><dt>Açıq viktorina</dt><dd>{data.publicQuizzes}</dd></div><div className="panel"><dt>Açıq bildiriş</dt><dd>{data.openReports}</dd></div>
    </dl>}</QueryPanel>
    <label>Bölmə<select value={tab} onChange={event => { setTab(event.target.value as keyof typeof moderationRoutes); setPage(0); }}>
      <option value="quizzes">Viktorinalar</option><option value="users">Hesablar</option><option value="reports">Bildirilən məzmun</option>
    </select></label>
    {error && <Feedback>{error}</Feedback>}
    <QueryPanel query={listing}>{data => <>
      {!data.content.length && <p className="muted">Bu bölmədə qeyd yoxdur.</p>}
      {data.content.map(item => <article className="panel form-stack" key={item.id}><h2>{item.label}</h2><p className="muted">{[item.role, item.status].filter(Boolean).join(' · ')}</p>
        {(tab !== 'users' || item.role !== 'SUPER_ADMIN') && <form className="actions" onSubmit={event => void update(event, item)}>
          <label>Səbəb<input name="reason" required maxLength={500} /></label>
          <button disabled={busy} className="button">{tab === 'reports' ? 'Həll et' : tab === 'users' ? item.status === 'SUSPENDED' ? 'Aktivləşdir' : 'Hesabı dayandır' : item.status === 'HIDDEN' ? 'Bərpa et' : 'Gizlət'}</button>
        </form>}
      </article>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}
