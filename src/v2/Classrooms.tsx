import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { writeGuest } from '../lib/guest';
import type { Started } from '../lib/guest';
import { displayDate } from '../lib/teacher';
import type { Page, Summary, VersionSummary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import type { Assignment, Classroom, ClassroomMember, Grade, Gradebook, GradeDetail } from './model';
import { search } from './service';
import { Pages, QueryPanel } from './ui';

export function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  return (name: string) => String(form.get(name) ?? '').trim();
}

const gradeLabels: Record<Grade['state'], string> = {
  MISSING: 'Təhvil verilməyib', IN_PROGRESS: 'Davam edir', PENDING: 'Qiymət gözlənilir',
  FINAL: 'Tamamlanıb', EXCUSED: 'Üzrlü',
};

export function Classrooms({ teacher = false }: { teacher?: boolean }) {
  const { call } = useAuth();
  const prefix = teacher ? '/teacher/classrooms' : '/student/classrooms';
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback((signal: AbortSignal) => call<Page<Classroom>>('/classrooms' + search({ page }), { signal }), [call, page]);
  const query = useQuery(load);

  async function submit(event: FormEvent<HTMLFormElement>) {
    const get = fields(event);
    setBusy(true); setError('');
    try {
      const result = teacher
        ? await call<Classroom>('/classrooms', jsonRequest('POST', { name: get('name'), description: get('description'), joinPolicy: get('policy') }))
        : await call<Classroom>('/classrooms/join', jsonRequest('POST', { code: get('code').toUpperCase() }));
      navigate(prefix + '/' + result.id);
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  return <main className="content form-stack"><h1>Siniflər</h1>
    <Link className="back-link" to={teacher ? '/teacher' : '/student'}>← Panel</Link>
    <form className="panel form-stack" onSubmit={event => void submit(event)}>
      {teacher ? <>
        <label>Sinif adı<input name="name" required maxLength={100} /></label>
        <label>Təsvir<textarea name="description" maxLength={1000} /></label>
        <label>Qoşulma<select name="policy"><option value="OPEN">Avtomatik qəbul</option><option value="APPROVAL">Müəllim təsdiqi</option></select></label>
      </> : <label>Dəvət kodu<input name="code" required autoCapitalize="characters" maxLength={12} /></label>}
      {error && <Feedback>{error}</Feedback>}
      <button className="button primary align-start" disabled={busy}>{teacher ? 'Sinif yarat' : 'Sinfə qoşul'}</button>
    </form>
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Sinif yoxdur.</p>}
      <div className="quiz-grid">{data.content.map(item => <article className="panel quiz-card" key={item.id}>
        <h2><Link to={prefix + '/' + item.id}>{item.name}</Link></h2>
        <p>{item.description}</p><p className="muted">{item.status === 'ARCHIVED' ? 'Arxiv' : item.membership === 'PENDING' ? 'Təsdiq gözlənilir' : 'Aktiv'}</p>
      </article>)}</div>
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function ClassroomDetail({ teacher = false }: { teacher?: boolean }) {
  const { call } = useAuth();
  const navigate = useNavigate();
  const id = encodeURIComponent(useParams().id ?? '');
  const path = '/classrooms/' + id;
  const load = useCallback((signal: AbortSignal) => call<Classroom>(path, { signal }), [call, path]);
  const query = useQuery(load);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function action(route: string) {
    setError(''); setBusy(true);
    try {
      await call(path + route, { method: 'POST' });
      if (route === '/leave') navigate('/student/classrooms'); else query.reload();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  return <main className="content form-stack"><Link className="back-link" to={teacher ? '/teacher/classrooms' : '/student/classrooms'}>← Siniflər</Link>
    <QueryPanel query={query}>{room => <>
      <h1>{room.name}</h1><p>{room.description}</p>
      {room.inviteCode && <p className="panel">Dəvət kodu <code>{room.inviteCode}</code></p>}
      {room.membership === 'PENDING' && <Feedback variant="info">Müəllimin təsdiqi gözlənilir.</Feedback>}
      {error && <Feedback>{error}</Feedback>}
      <div className="actions">
        {teacher && room.status === 'ACTIVE' && <>
          <button className="button" disabled={busy} onClick={() => void action('/invite-code/rotate')}>Dəvət kodunu dəyiş</button>
          <button className="button" disabled={busy} onClick={() => {
            if (window.confirm('Sinif arxivlənsin?')) void action('/archive');
          }}>Arxivlə</button>
        </>}
        {!teacher && ['ACTIVE', 'PENDING'].includes(room.membership ?? '') && <button className="button" disabled={busy} onClick={() => {
          if (window.confirm('Sinifdən ayrılmaq istəyirsiniz?')) void action('/leave');
        }}>Sinifdən ayrıl</button>}
      </div>
      {teacher && <Roster path={path} />}
      {(teacher || room.membership === 'ACTIVE') && <AssignmentList path={path} teacher={teacher} active={room.status === 'ACTIVE'} />}
      {teacher && <GradebookPanel path={path} />}
    </>}</QueryPanel>
  </main>;
}

function Roster({ path }: { path: string }) {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback((signal: AbortSignal) => call<Page<ClassroomMember>>(path + '/members' + search({ page }), { signal }), [call, path, page]);
  const query = useQuery(load);
  async function change(id: string, status: 'ACTIVE' | 'REMOVED') {
    setBusy(true); setError('');
    try { await call(path + '/members/' + id, jsonRequest('PATCH', { status })); query.reload(); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <section className="panel form-stack"><h2>İştirakçılar</h2>{error && <Feedback>{error}</Feedback>}
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Hələ iştirakçı yoxdur.</p>}
      {data.content.map(item => <div className="split" key={item.id}>
        <span>{item.alias} · {{ ACTIVE: 'Aktiv', PENDING: 'Gözləyir', REMOVED: 'Çıxarılıb', LEFT: 'Ayrılıb' }[item.status]}</span>
        <div className="actions">
          {item.status === 'PENDING' && <button className="button" disabled={busy} onClick={() => void change(item.id, 'ACTIVE')}>Təsdiqlə</button>}
          {['ACTIVE', 'PENDING'].includes(item.status) && <button className="button" disabled={busy} onClick={() => void change(item.id, 'REMOVED')}>Çıxar</button>}
        </div>
      </div>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </section>;
}

function AssignmentList({ path, teacher, active }: { path: string; teacher: boolean; active: boolean }) {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const load = useCallback((signal: AbortSignal) => call<Page<Assignment>>(path + '/assignments' + search({ page }), { signal }), [call, path, page]);
  const query = useQuery(load);
  return <section className="panel form-stack"><h2>Tapşırıqlar</h2>
    {teacher && active && <details><summary>Tapşırıq yarat</summary><AssignmentForm path={path} refresh={query.reload} /></details>}
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Tapşırıq yoxdur.</p>}
      {data.content.map(item => <div className="split" key={item.id}>
        <Link to={(teacher ? '/teacher' : '/student') + '/assignments/' + item.id}>{item.title}</Link><span>{displayDate(item.dueAt)}</span>
      </div>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </section>;
}

function AssignmentForm({ path, refresh }: { path: string; refresh: () => void }) {
  const { call } = useAuth();
  const [quizId, setQuizId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const quizzes = useQuery(useCallback((signal: AbortSignal) => call<Page<Summary>>('/quizzes?status=PUBLISHED&size=100', { signal }), [call]));
  const versions = useQuery(useCallback((signal: AbortSignal) => quizId
    ? call<VersionSummary[]>('/quizzes/' + encodeURIComponent(quizId) + '/versions', { signal }) : Promise.resolve([]), [call, quizId]));
  function date(value: string) { return value ? new Date(value).toISOString() : null; }
  async function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const get = fields(event);
    setBusy(true); setError('');
    try {
      await call(path + '/assignments', jsonRequest('POST', { title: get('title'), instructions: get('instructions'),
        quizVersionId: get('version'), openAt: date(get('openAt')), dueAt: date(get('dueAt')), lateUntil: date(get('lateUntil')),
        attemptsAllowed: Number(get('attempts')), gradePolicy: get('gradePolicy') }));
      form.reset(); setQuizId(''); refresh();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <form className="form-stack" onSubmit={event => void submit(event)}>
    <label>Başlıq<input name="title" required maxLength={100} /></label>
    <label>Təlimat<textarea name="instructions" maxLength={2000} /></label>
    <QueryPanel query={quizzes}>{data => <label>Viktorina<select value={quizId} onChange={event => setQuizId(event.target.value)} required>
      <option value="">Viktorina seç</option>{data.content.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>}</QueryPanel>
    {quizId && <QueryPanel query={versions}>{data => <label>Dərc olunmuş versiya<select name="version" required>
      <option value="">Versiya seç</option>{data.filter(item => item.status !== 'DRAFT').map(item => <option key={item.id} value={item.id}>v{item.versionNumber} · {item.title}</option>)}
    </select></label>}</QueryPanel>}
    <div className="columns-two">
      <label>Açılış<input type="datetime-local" name="openAt" /></label>
      <label>Son tarix<input type="datetime-local" name="dueAt" /></label>
      <label>Gec təhvilin son tarixi<input type="datetime-local" name="lateUntil" /></label>
      <label>Cəhd sayı<input name="attempts" type="number" min={1} max={100} defaultValue={1} required /></label>
      <label>Qiymət seçimi<select name="gradePolicy"><option value="BEST">Ən yaxşı</option><option value="LATEST">Sonuncu</option></select></label>
    </div>
    {error && <Feedback>{error}</Feedback>}
    <button className="button primary align-start" disabled={busy || !quizId || !versions.data?.length}>Qaralama yarat</button>
  </form>;
}

function GradebookPanel({ path }: { path: string }) {
  const { call, download } = useAuth();
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ path: string; label: string } | null>(null);
  const query = useQuery(useCallback((signal: AbortSignal) => call<Gradebook>(path + '/gradebook' + search({ page }), { signal }), [call, path, page]));
  return <section className="panel form-stack"><h2>Qiymət jurnalı</h2>
    <div className="actions">{(['csv', 'xlsx', 'pdf'] as const).map(format =>
      <button key={format} className="button" onClick={() => {
        setError('');
        void download(path + '/gradebook.' + format).then(blob => saveFile(blob, 'quizhub-gradebook.' + format))
          .catch(failure => setError(describeError(failure)));
      }}>{format.toUpperCase()} yüklə</button>)}</div>
    {error && <Feedback>{error}</Feedback>}
    <QueryPanel query={query}>{data => <>
      {!data.assignments.length || !data.students.content.length ? <p className="muted">Jurnalda hələ qiymət yoxdur.</p>
        : <div className="table-wrap"><table><thead><tr><th scope="col">Tələbə</th>
          {data.assignments.map(item => <th scope="col" key={item.id}>{item.title}</th>)}</tr></thead>
          <tbody>{data.students.content.map(student => <tr key={student.id}><th scope="row">{student.alias}</th>
            {data.assignments.map(item => {
              const slot = student.grades.find(grade => grade.assignmentId === item.id);
              const detailPath = '/assignments/' + item.id + '/grades/' + student.id;
              return <td key={item.id}>{slot ? <button className="button" aria-expanded={detail?.path === detailPath}
                aria-label={student.alias + ' · ' + item.title + ' · qiymət təfərrüatı'}
                onClick={() => setDetail(detail?.path === detailPath ? null : { path: detailPath, label: student.alias + ' · ' + item.title })}>
                {(slot.percent !== null ? slot.percent + '%' : gradeLabels[slot.state]) + (slot.late ? ' · Gec' : '')}
              </button> : '—'}</td>;
            })}</tr>)}</tbody></table></div>}
      <Pages page={page} total={data.students.totalPages} onChange={next => { setDetail(null); setPage(next); }} />
      {detail && <GradeDetails key={detail.path} path={detail.path} label={detail.label} />}
    </>}</QueryPanel>
  </section>;
}

export function AssignmentDetail({ teacher = false }: { teacher?: boolean }) {
  const { call } = useAuth();
  const id = encodeURIComponent(useParams().id ?? '');
  const path = '/assignments/' + id;
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const query = useQuery(useCallback((signal: AbortSignal) => call<Assignment>(path, { signal }), [call, path]));
  async function transition(action: string) {
    setBusy(true); setError('');
    try {
      if (action === 'start') {
        const attempt = await call<Started & { code: string }>(path + '/start', { method: 'POST' });
        writeGuest(attempt.attemptId, { token: attempt.attemptToken, code: attempt.code, leaderboardEnabled: false, assignmentId: id });
        navigate('/attempt/' + attempt.attemptId);
      } else { await call(path + '/' + action, { method: 'POST' }); query.reload(); }
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack">
    <QueryPanel query={query}>{item => <><Link className="back-link" to={(teacher ? '/teacher' : '/student') + '/classrooms/' + item.classroomId}>← Sinif</Link>
      <h1>{item.title}</h1><p>{item.instructions}</p>
      <p className="muted">Son tarix {displayDate(item.dueAt)} · {item.attemptsAllowed} cəhd</p>
      {error && <Feedback>{error}</Feedback>}
      <div className="actions">
        {teacher && item.status === 'DRAFT' && <button className="button primary" disabled={busy} onClick={() => void transition('publish')}>Dərc et</button>}
        {teacher && item.status === 'PUBLISHED' && <button className="button" disabled={busy} onClick={() => void transition('close')}>Bağla</button>}
        {teacher && item.status === 'CLOSED' && <button className="button" disabled={busy} onClick={() => void transition('archive')}>Arxivlə</button>}
        {!teacher && item.status === 'PUBLISHED' && <button className="button primary" disabled={busy} onClick={() => void transition('start')}>Cəhdə başla</button>}
      </div>
      {!teacher && <GradeDetails path={path + '/my-result/details'} label="Qiymətim" personal />}
    </>}</QueryPanel>
  </main>;
}

function GradeDetails({ path, label, personal = false }: { path: string; label: string; personal?: boolean }) {
  const { call } = useAuth();
  const query = useQuery(useCallback((signal: AbortSignal) => call<GradeDetail>(path, { signal }), [call, path]));
  return <QueryPanel query={query}>{({ grade, policy, submissions }) => <section className="panel form-stack">
    <h3>{label}</h3>
    <p>{gradeLabels[grade.state]}{grade.percent !== null && ' · ' + grade.percent + '%'} · {grade.attempts} cəhd</p>
    <p>{policy === 'BEST' ? 'Ən yaxşı nəticə' : 'Son tamamlanmış nəticə'}</p>
    {submissions.length === 0 ? <p className="muted">Cəhd yoxdur.</p> : <ul className="learner-list">
      {submissions.map(submission => <li className="split" key={submission.id}>
        <span>{submission.finishedAt ? displayDate(submission.finishedAt) : 'Davam edir'}
          {submission.selected && ' · Jurnala daxil edilib'}</span>
        <span>{submission.gradingStatus === 'PENDING' ? 'Qiymət gözlənilir' : submission.percent === null
          ? '—' : submission.earnedPoints + ' / ' + submission.maxPoints + ' · ' + submission.percent + '%'}
          {personal && submission.finishedAt && <>{' · '}<Link to={'/student/history/' + submission.id}>Nəticə</Link></>}</span>
      </li>)}
    </ul>}
  </section>}</QueryPanel>;
}
