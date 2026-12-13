import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { describeError } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Result } from '../lib/guest';
import { AnswerReview } from './AnswerReview';
import { writeGuest } from '../lib/guest';
import { displayDate } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { CatalogCards } from './Discover';
import type { AttemptSummary, Profile, Progress } from './model';
import { studentPath, v2 } from './service';
import { Pages, QueryPanel } from './ui';

export function LearnerNav() {
  return <nav className="actions" aria-label="Tələbə bölmələri">
    <Link to="/student">Panel</Link><Link to="/student/history">Tarixçə</Link><Link to="/student/progress">İrəliləyiş</Link>
    <Link to="/student/bookmarks">Seçilmişlər</Link><Link to="/student/achievements">Nailiyyətlər</Link>
    <Link to="/student/classrooms">Siniflər</Link><Link to="/student/settings">Profil</Link>
  </nav>;
}

function Metrics({ progress }: { progress: Progress }) {
  return <dl className="stats-grid learner-metrics">
    {([
      ['Tamamlanıb', progress.completed], ['Ayrı viktorinalar', progress.uniqueQuizzes],
      ['Cavablar', progress.answered], ['Düzgün', progress.correct], ['Dəqiqlik', percent(progress.accuracy)],
      ['Orta nəticə', percent(progress.average)], ['Məşq', progress.practice], ['Qiymətləndirmə', progress.assessment],
      ['Cəhd müddəti (dəq.)', Math.round(progress.seconds / 60)], ['Ardıcıl gün (UTC)', progress.streak],
      ['Keçid həddini keçib', progress.passEligible ? progress.passed + ' / ' + progress.passEligible : '—'],
    ] as const).map(([label, value]) => <div className="panel metric" key={label}><dt>{label}</dt><dd><strong>{value}</strong></dd></div>)}
  </dl>;
}

function percent(value: number | null) {
  return value === null ? '—' : new Intl.NumberFormat('az', { maximumFractionDigits: 2 }).format(value) + '%';
}

function Attempts({ items }: { items: AttemptSummary[] }) {
  const { call } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function resume(id: string) {
    setPending(id);
    setError('');
    try {
      const next = await v2.resume(call, id);
      writeGuest(next.attemptId, { token: next.attemptToken, code: next.code, leaderboardEnabled: next.showLeaderboard });
      navigate('/attempt/' + id);
    } catch (failure) { setError(describeError(failure)); }
    finally { setPending(null); }
  }
  if (!items.length) return <p className="muted">Cəhd yoxdur. <Link to="/discover">Viktorina tap</Link></p>;
  return <>
    {error && <Feedback>{error}</Feedback>}
    <ul className="learner-list">
      {items.map(item => <li key={item.id} className="split">
        <div><strong>{item.title}</strong><p className="muted">{item.category} · {item.mode === 'PRACTICE' ? 'Məşq' : 'Qiymətləndirmə'} · {displayDate(item.finishedAt)}</p></div>
        {item.status === 'IN_PROGRESS'
          ? <button className="button" disabled={pending !== null} onClick={() => void resume(item.id)}>Davam et</button>
          : item.status === 'ABANDONED' ? <span className="muted">Yarımçıq</span>
          : <Link to={'/student/history/' + item.id}>{item.percent === null ? 'Qiymət gözlənilir' : percent(item.percent)}</Link>}
      </li>)}
    </ul>
  </>;
}

export function LearnerDashboard() {
  const { call, account } = useAuth();
  const load = useCallback((signal: AbortSignal) => v2.dashboard(call, signal), [call]);
  const query = useQuery(load);
  return <main className="content form-stack">
    <h1>Tələbə paneli</h1><p>Salam, {account?.name}.</p><LearnerNav />
    <QueryPanel query={query}>{data => <>
      <section className="panel form-stack">
        <h2>Bugünkü hədəf (UTC)</h2>
        <label>{data.progress.goalProgress} / {data.profile.dailyGoalValue} {data.profile.dailyGoalType === 'QUIZZES' ? 'viktorina' : 'cavab'}
          <progress max={data.profile.dailyGoalValue} value={Math.min(data.profile.dailyGoalValue, data.progress.goalProgress)} />
        </label>
      </section>
      <section className="panel form-stack"><h2>Davam edən cəhdlər</h2><Attempts items={data.active} /></section>
      <section className="panel form-stack"><h2>Son cəhdlər</h2><Attempts items={data.recent} /></section>
      <section className="form-stack"><h2>Tövsiyə edilən viktorinalar</h2><CatalogCards items={data.recommended} /></section>
    </>}</QueryPanel>
  </main>;
}

export function LearnerHistory() {
  const { call } = useAuth();
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('');
  const [classroomId, setClassroom] = useState('');
  const [assignmentId, setAssignment] = useState('');
  const [page, setPage] = useState(0);
  const filterOptions = useQuery(useCallback((signal: AbortSignal) => v2.historyFilters(call, signal), [call]));
  const load = useCallback((signal: AbortSignal) => v2.history(call, { mode, status, classroomId, assignmentId, page }, signal), [call, mode, status, classroomId, assignmentId, page]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>Cəhd tarixçəsi</h1><LearnerNav />
    <div className="columns-two">
      <label>Rejim<select value={mode} onChange={event => { setMode(event.target.value); setPage(0); }}>
        <option value="">Hamısı</option><option value="ASSESSMENT">Qiymətləndirmə</option><option value="PRACTICE">Məşq</option>
      </select></label>
      <label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
        <option value="">Hamısı</option><option value="IN_PROGRESS">Davam edir</option><option value="SUBMITTED">Təhvil verilib</option><option value="TIMED_OUT">Vaxt bitib</option><option value="ABANDONED">Yarımçıq</option>
      </select></label>
      <label>Sinif<select value={classroomId} disabled={filterOptions.loading} onChange={event => { setClassroom(event.target.value); setAssignment(''); setPage(0); }}>
        <option value="">Hamısı</option>{filterOptions.data?.classrooms.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label>Tapşırıq<select value={assignmentId} disabled={filterOptions.loading} onChange={event => { setAssignment(event.target.value); setPage(0); }}>
        <option value="">Hamısı</option>{filterOptions.data?.assignments.filter(item => !classroomId || item.classroomId === classroomId)
          .map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
    </div>
    {Boolean(filterOptions.error) && <button className="button align-start" onClick={filterOptions.reload}>Filtrləri yenilə</button>}
    <QueryPanel query={query}>{data => <><Attempts items={data.content} /><Pages page={page} total={data.totalPages} onChange={setPage} /></>}</QueryPanel>
  </main>;
}

export function LearnerResult() {
  const { id } = useParams();
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<Result>(studentPath + '/attempts/' + encodeURIComponent(id ?? '') + '/result', { signal }), [call, id]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>Cəhdin nəticəsi</h1><LearnerNav />
    <QueryPanel query={query}>{data => <section className="panel form-stack">
      {data.gradingStatus === 'PENDING' ? <p>Müəllimin qiymətləndirməsi gözlənilir.</p>
        : <p className="result-score">{data.earnedPoints ?? data.score} / {data.maxPoints ?? data.totalQuestions} · {percent(data.percent)}</p>}
      <p>{data.correctCount} düzgün · {data.incorrectCount} səhv · {data.unansweredCount} boş</p>
      {data.reviewReleaseAt && !data.review && <p>Cavab icmalı {displayDate(data.reviewReleaseAt)} tarixində açılır.</p>}
      {data.review && <AnswerReview rows={data.review} />}
    </section>}</QueryPanel>
  </main>;
}

function PersonalRecords() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const records = useQuery(useCallback((signal: AbortSignal) => v2.records(call, page, signal), [call, page]));
  return <section className="panel form-stack"><h2>Şəxsi rekordlar</h2>
    <QueryPanel query={records}>{data => <>
      {!data.content.length && <p className="muted">Hələ yekun qiymət yoxdur.</p>}
      <ul className="learner-list">{data.content.map(item => <li className="split" key={item.quizId}>
        <Link to={'/student/history/' + item.attemptId}>{item.title}</Link>
        <span>{percent(item.percent)} · v{item.versionNumber} · {displayDate(item.finishedAt)}</span>
      </li>)}</ul>
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </section>;
}

export function LearnerProgress() {
  const { call } = useAuth();
  const [days, setDays] = useState(30);
  const load = useCallback((signal: AbortSignal) => v2.progress(call, days, signal), [call, days]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>İrəliləyiş</h1><LearnerNav />
    <label>Dövr (UTC)<select value={days} onChange={event => setDays(Number(event.target.value))}>
      <option value={7}>Son 7 gün</option><option value={30}>Son 30 gün</option><option value={90}>Son 90 gün</option><option value={0}>Bütün dövr</option>
    </select></label>
    <QueryPanel query={query}>{data => <>
      <Metrics progress={data} />
      <PersonalRecords />
      <section className="panel form-stack"><h2>Kateqoriyalar</h2>
        {data.categories.length === 0 ? <p className="muted">Bu dövr üçün nəticə yoxdur.</p>
          : data.categories.map(item => <div className="split" key={item.category}><span>{item.category}</span><span>{percent(item.average)} · {item.completed} cəhd</span></div>)}
      </section>
      <section className="panel form-stack"><h2>Gündəlik fəaliyyət</h2>
        {data.activity.length === 0 ? <p className="muted">Bu dövrdə tamamlanmış cəhd yoxdur.</p>
          : data.activity.map(item => <label key={item.day}>{item.day} · {item.completed} cəhd
            <progress value={item.completed} max={Math.max(...data.activity.map(day => day.completed))} />
          </label>)}
      </section>
    </>}</QueryPanel>
  </main>;
}

export function Bookmarks() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback((signal: AbortSignal) => v2.bookmarks(call, page, signal), [call, page]);
  const query = useQuery(load);
  async function remove(id: string) {
    setBusy(true);
    setError('');
    try { await v2.bookmark(call, id, false); if (query.data?.content.length === 1 && page > 0) setPage(page - 1); else query.reload(); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack"><h1>Seçilmiş viktorinalar</h1><LearnerNav />
    {error && <Feedback>{error}</Feedback>}
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Saxlanmış viktorina yoxdur.</p>}
      {data.content.map(item => <article className="panel split" key={item.id}>
        <Link to={'/discover/' + item.id}>{item.title}</Link>
        <button className="button" disabled={busy} onClick={() => void remove(item.id)}>Siyahıdan çıxar</button>
      </article>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function LearnerSettings() {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => v2.profile(call, signal), [call]);
  const query = useQuery(load);
  return <main className="content narrow form-stack"><h1>Profil və seçimlər</h1><LearnerNav />
    <QueryPanel query={query}>{profile => <ProfileForm profile={profile} />}</QueryPanel>
  </main>;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { call } = useAuth();
  const [value, setValue] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      setValue(await v2.updateProfile(call, { ...value, alias: value.alias.trim() }));
      setOk(true); setMessage('Profil saxlanıldı.');
    } catch (error) { setOk(false); setMessage(describeError(error)); }
    finally { setBusy(false); }
  }
  const questions = value.dailyGoalType === 'QUESTIONS';
  return <form className="panel form-stack" onSubmit={event => void submit(event)}>
    <label>Açıq ləqəb<input value={value.alias} minLength={2} maxLength={30} required onChange={event => setValue({ ...value, alias: event.target.value })} /></label>
    <label><input type="checkbox" checked={value.leaderboardOptIn} onChange={event => setValue({ ...value, leaderboardOptIn: event.target.checked })} /> Nəticələrimin qlobal sıralamaya daxil edilməsinə razıyam</label>
    <label>Gündəlik hədəf növü<select value={value.dailyGoalType} onChange={event => {
      const type = event.target.value as Profile['dailyGoalType'];
      setValue({ ...value, dailyGoalType: type, dailyGoalValue: type === 'QUESTIONS' ? 10 : 1 });
    }}><option value="QUIZZES">Viktorina</option><option value="QUESTIONS">Cavab</option></select></label>
    <label>Hədəf<input type="number" min={questions ? 5 : 1} max={questions ? 100 : 20} required value={value.dailyGoalValue}
      onChange={event => setValue({ ...value, dailyGoalValue: Number(event.target.value) })} /></label>
    {message && <Feedback variant={ok ? 'success' : 'error'}>{message}</Feedback>}
    <button className="button primary" disabled={busy}>Saxla</button>
  </form>;
}

const badgeNames: Record<string, string> = {
  FIRST_QUIZ: 'İlk viktorina', TEN_QUIZZES: 'On viktorina', HUNDRED_CORRECT: 'Yüz düzgün cavab',
  PERFECT_SCORE: 'Tam xal', THREE_DAY_STREAK: 'Üç ardıcıl gün', SEVEN_DAY_STREAK: 'Yeddi ardıcıl gün',
  CLASSROOM_COMPLETION: 'Sinif tapşırığı', LIVE_PARTICIPATION: 'Canlı iştirak',
};

export function Achievements() {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<{ code: string; earnedAt: string | null }[]>(studentPath + '/achievements', { signal }), [call]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>Nailiyyətlər</h1><LearnerNav />
    <QueryPanel query={query}>{data => <div className="quiz-grid">
      {data.length === 0 && <p className="muted">Hələ nailiyyət yoxdur.</p>}
      {data.map(item => <article className="panel" key={item.code}><h2>{badgeNames[item.code] ?? item.code}</h2>
        <p>{item.earnedAt ? displayDate(item.earnedAt) : 'Qazanılmayıb'}</p>
      </article>)}
    </div>}</QueryPanel>
  </main>;
}
