import { useCallback, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { BarList, Donut, Meter, ProgressRing, ScoreTrend, scoreTone } from '../components/Charts';
import { Icon } from '../components/Icons';
import type { IconName } from '../components/Icons';
import { describeError } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Result } from '../lib/guest';
import { AnswerReview } from './AnswerReview';
import { writeGuest } from '../lib/guest';
import { displayDate } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { CatalogCards } from './Discover';
import type { AttemptSummary, OwnRank, Profile, Progress } from './model';
import { studentPath, v2 } from './service';
import { Pages, QueryPanel } from './ui';

const decimal = new Intl.NumberFormat('az', { maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('az-AZ', { day: '2-digit', month: '2-digit' });

function percent(value: number | null) {
  return value === null ? '—' : decimal.format(value) + '%';
}

export function LearnerNav() {
  return <nav className="tabs" aria-label="Tələbə bölmələri">
    <NavLink to="/student" end>Panel</NavLink><NavLink to="/student/history">Tarixçə</NavLink>
    <NavLink to="/student/progress">İrəliləyiş</NavLink><NavLink to="/student/achievements">Nailiyyətlər</NavLink>
    <NavLink to="/student/bookmarks">Seçilmişlər</NavLink>
  </nav>;
}

const statusLabels: Record<AttemptSummary['status'], string> = {
  IN_PROGRESS: 'Davam edir', SUBMITTED: 'Tamamlandı', TIMED_OUT: 'Vaxt bitdi', ABANDONED: 'Yarımçıq',
};

function statusChip(item: AttemptSummary) {
  if (item.status === 'SUBMITTED' && item.percent === null) return <span className="chip info">Qiymət gözlənilir</span>;
  const tone = item.status === 'IN_PROGRESS' ? 'info' : item.status === 'ABANDONED' ? '' : item.status === 'TIMED_OUT' ? 'warn' : 'good';
  return <span className={'chip ' + tone}>{statusLabels[item.status]}</span>;
}

/** Resumes an account attempt by rotating its capability, then opens the player. */
function useResume() {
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
  return { resume, pending, error };
}

function HistoryCards({ items, empty }: { items: AttemptSummary[]; empty?: string }) {
  const { resume, pending, error } = useResume();
  if (!items.length) return <div className="empty-state">
    <p>{empty ?? 'Hələ viktorina tamamlamamısan.'}</p>
    <div className="actions"><Link className="button primary" to="/">Kodla qoşul</Link><Link className="button" to="/discover">Açıq viktorinalar</Link></div>
  </div>;
  return <>
    {error && <Feedback>{error}</Feedback>}
    <ul className="history-list">
      {items.map(item => <li key={item.id} className="history-card">
        <div>
          <h3>{item.title}</h3>
          <p className="history-meta"><span>{item.category}</span><span>{item.mode === 'PRACTICE' ? 'Məşq' : 'Qiymətləndirmə'}</span>
            {item.finishedAt && <span>{displayDate(item.finishedAt)}</span>}</p>
        </div>
        {statusChip(item)}
        {item.status !== 'IN_PROGRESS' && item.status !== 'ABANDONED' && <div className="history-score">
          <Meter value={item.percent} label={'Nəticə: ' + percent(item.percent)} />
          <strong>{percent(item.percent)}</strong>
        </div>}
        <div className="actions">
          {item.status === 'IN_PROGRESS'
            ? <button className="button primary" disabled={pending !== null} onClick={() => void resume(item.id)}>Davam et</button>
            : item.status !== 'ABANDONED' && <Link className="button" to={'/student/history/' + item.id}>Nəticə və cavablar</Link>}
        </div>
      </li>)}
    </ul>
  </>;
}

function StatTile({ icon, label, value, hint, kind }: { icon: IconName; label: string; value: string; hint: ReactNode; kind?: string }) {
  return <div className={'stat-tile' + (kind ? ' ' + kind : '')}>
    <dt><Icon name={icon} />{label}</dt><dd>{value}</dd><p className="hint">{hint}</p>
  </div>;
}

function rankHint(rank: OwnRank | null) {
  if (!rank) return 'Yüklənir…';
  if (rank.row) return 'Bütün dövr, reytinq xalı';
  if (rank.reason === 'OPTED_OUT') return <Link to="/student/settings">Sıralamaya qoşul</Link>;
  return 'Reytinqli viktorina tamamla';
}

function trendPoints(items: AttemptSummary[]) {
  return items.filter(item => item.percent !== null && item.finishedAt)
    .sort((a, b) => a.finishedAt!.localeCompare(b.finishedAt!))
    .slice(-12)
    .map(item => ({ label: shortDate.format(new Date(item.finishedAt!)), value: item.percent! }));
}

function AccuracyDonut({ progress }: { progress: Progress }) {
  const wrong = Math.max(0, progress.answered - progress.correct);
  return <Donut label={'Dəqiqlik ' + percent(progress.accuracy)} center={percent(progress.accuracy)} caption="dəqiqlik"
    segments={[{ label: 'Düzgün', value: progress.correct, color: 'var(--tile-d)' }, { label: 'Səhv və ya qismən', value: wrong, color: 'var(--tile-a)' }]} />;
}

function CategoryBars({ progress }: { progress: Progress }) {
  if (!progress.categories.length) return <p className="muted">Kateqoriya üzrə nəticə hələ yoxdur.</p>;
  return <BarList items={progress.categories.slice(0, 6).map(item => ({
    label: item.category, value: item.average, detail: percent(item.average) + ', ' + item.completed + ' cəhd',
  }))} />;
}

export function LearnerDashboard() {
  const { call, account } = useAuth();
  const dashboard = useQuery(useCallback((signal: AbortSignal) => v2.dashboard(call, signal), [call]));
  const rank = useQuery(useCallback((signal: AbortSignal) => v2.ownRank(call, 'RANK_POINTS', 'ALL_TIME', signal), [call]));
  const history = useQuery(useCallback((signal: AbortSignal) => v2.history(call, { page: 0 }, signal), [call]));
  const { resume, pending, error } = useResume();
  const own = rank.data;
  return <main className="content form-stack">
    <div className="hub-head">
      <div className="form-stack"><h1>Tələbə paneli</h1><p className="muted">Salam, {account?.name}. Bu gün nə öyrənirik?</p></div>
      <Link className="button primary" to="/">Kodla qoşul</Link>
    </div>
    <LearnerNav />
    <QueryPanel query={dashboard}>{data => {
      const progress = data.progress;
      const points = trendPoints(history.data?.content ?? data.recent);
      const resumeItem = data.active[0];
      return <>
        <dl className="scoreboard">
          <StatTile kind="streak" icon="flame" label="Ardıcıl gün" value={String(progress.streak)} hint={progress.streak ? 'Seriyanı bu gün də qoru' : 'Bu gün bir viktorina ilə başla'} />
          <StatTile icon="star" label="Reytinq xalı" value={own?.row ? decimal.format(own.row.rankPoints) : '—'} hint={rankHint(own)} />
          <StatTile kind="rank" icon="trophy" label="Qlobal yer" value={own?.row ? '#' + own.row.rank : '—'} hint={own?.row ? own.row.quizzes + ' reytinqli viktorina' : rankHint(own)} />
          <StatTile icon="check" label="Tamamlanıb" value={String(progress.completed)} hint="Son 30 gün" />
        </dl>
        {resumeItem && <section className="resume-card" aria-labelledby="resume-title">
          <div><h2 id="resume-title">{resumeItem.title}</h2><p>Yarımçıq qalıb. Qaldığın yerdən davam et.</p></div>
          <button className="button large" disabled={pending !== null} onClick={() => void resume(resumeItem.id)}>Davam et</button>
        </section>}
        {error && <Feedback>{error}</Feedback>}
        <div className="hub-grid">
          <div className="hub-column">
            <section className="panel form-stack" aria-labelledby="trend-title">
              <div className="section-title"><h2 id="trend-title">Nəticə dinamikası</h2><span className="small muted">Son {points.length} yekun nəticə</span></div>
              {points.length > 1 ? <ScoreTrend points={points} label={'Son nəticələr: ' + points.map(point => point.value + '%').join(', ')} />
                : <p className="muted">Qrafik üçün ən azı iki yekun nəticə lazımdır.</p>}
            </section>
            <section className="form-stack" aria-labelledby="history-title">
              <div className="section-title"><h2 id="history-title">Viktorina tarixçəm</h2><Link to="/student/history">Hamısına bax</Link></div>
              <HistoryCards items={data.recent.slice(0, 5)} />
            </section>
          </div>
          <div className="hub-column">
            <section className="panel form-stack" aria-labelledby="goal-title">
              <h2 id="goal-title">Bugünkü hədəf</h2>
              <div className="ring-wrap">
                <ProgressRing value={progress.goalProgress} max={data.profile.dailyGoalValue} tone={progress.goalProgress >= data.profile.dailyGoalValue ? 'good' : undefined}
                  label={'Bugünkü hədəf: ' + progress.goalProgress + ' / ' + data.profile.dailyGoalValue}>{Math.min(progress.goalProgress, data.profile.dailyGoalValue)}/{data.profile.dailyGoalValue}</ProgressRing>
                <p className="muted">{progress.goalProgress >= data.profile.dailyGoalValue ? 'Bugünkü hədəf tamamlandı.'
                  : 'Hədəf: ' + data.profile.dailyGoalValue + ' ' + (data.profile.dailyGoalType === 'QUIZZES' ? 'viktorina' : 'cavab') + ' (UTC günü).'}</p>
              </div>
            </section>
            <section className="panel form-stack" aria-labelledby="accuracy-title">
              <h2 id="accuracy-title">Dəqiqlik</h2>
              {progress.answered ? <AccuracyDonut progress={progress} /> : <p className="muted">Son 30 gündə cavab yoxdur.</p>}
            </section>
            <section className="panel form-stack" aria-labelledby="category-title">
              <h2 id="category-title">Kateqoriyalar</h2><CategoryBars progress={progress} />
            </section>
          </div>
        </div>
        {data.recommended.length > 0 && <section className="form-stack"><h2>Sənin üçün viktorinalar</h2><CatalogCards items={data.recommended} /></section>}
      </>;
    }}</QueryPanel>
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
    <div className="filters panel">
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
    <QueryPanel query={query}>{data => <><HistoryCards items={data.content} empty="Bu filtrlərə uyğun cəhd yoxdur." /><Pages page={page} total={data.totalPages} onChange={setPage} /></>}</QueryPanel>
  </main>;
}

export function LearnerResult() {
  const { id } = useParams();
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<Result>(studentPath + '/attempts/' + encodeURIComponent(id ?? '') + '/result', { signal }), [call, id]);
  const query = useQuery(load);
  return <main className="content form-stack">
    <Link to="/student/history" className="back-link">← Tarixçə</Link>
    <h1>Cəhdin nəticəsi</h1>
    <QueryPanel query={query}>{data => <>
      <ResultSummary result={data} />
      {data.reviewReleaseAt && !data.review && <Feedback variant="info">Cavab icmalı {displayDate(data.reviewReleaseAt)} tarixində açılır.</Feedback>}
      {data.review && <AnswerReview rows={data.review} />}
    </>}</QueryPanel>
  </main>;
}

/** Score ring, points, pass state and answer breakdown shared by account and guest result screens. */
export function ResultSummary({ result, children }: { result: Result; children?: ReactNode }) {
  const pending = result.gradingStatus === 'PENDING' || result.percent === null;
  const value = result.percent;
  return <>
    <section className="result-hero" aria-label="Yekun nəticə">
      {children}
      {pending ? <>
        <ProgressRing value={0} max={100} size={150} label="Qiymət gözlənilir">…</ProgressRing>
        <p>Müəllimin qiymətləndirməsi gözlənilir.</p>
      </> : <>
        <ProgressRing value={value ?? 0} max={100} size={150} tone={scoreTone(value)} label={'Nəticə ' + percent(value)}>{percent(value)}</ProgressRing>
        <p className="result-score"><strong>{decimal.format(result.earnedPoints ?? result.score)} / {result.maxPoints ?? result.totalQuestions}</strong> xal</p>
        {result.passed !== null && result.passed !== undefined && <span className={'chip ' + (result.passed ? 'good' : 'bad')}>{result.passed ? 'Keçid həddini keçdin' : 'Keçid həddinə çatmadı'}</span>}
      </>}
    </section>
    <section className="panel form-stack" aria-labelledby="breakdown-title">
      <h2 id="breakdown-title">Cavabların bölgüsü</h2>
      <Donut label="Cavabların bölgüsü" center={String(result.correctCount)} caption={'/ ' + result.totalQuestions + ' düzgün'} segments={[
        { label: 'Düzgün', value: result.correctCount, color: 'var(--tile-d)' },
        ...(result.partialCount ? [{ label: 'Qismən', value: result.partialCount, color: 'var(--tile-c)' }] : []),
        { label: 'Səhv', value: result.incorrectCount, color: 'var(--tile-a)' },
        { label: 'Boş', value: result.unansweredCount, color: 'var(--silver)' },
        ...(result.pendingManualCount ? [{ label: 'Yoxlanılır', value: result.pendingManualCount, color: 'var(--tile-b)' }] : []),
      ]} />
    </section>
  </>;
}

function PersonalRecords() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const records = useQuery(useCallback((signal: AbortSignal) => v2.records(call, page, signal), [call, page]));
  return <section className="panel form-stack"><h2>Şəxsi rekordlar</h2>
    <QueryPanel query={records}>{data => <>
      {!data.content.length && <p className="muted">Hələ yekun qiymət yoxdur.</p>}
      <ul className="bar-list">{data.content.map(item => <li key={item.quizId}>
        <div className="split"><Link to={'/student/history/' + item.attemptId}>{item.title}</Link><span className="muted">{percent(item.percent)}, v{item.versionNumber}</span></div>
        <Meter value={item.percent} label={item.title + ': ' + percent(item.percent)} />
      </li>)}</ul>
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </section>;
}

const periods = [[7, 'Son 7 gün'], [30, 'Son 30 gün'], [90, 'Son 90 gün'], [0, 'Bütün dövr']] as const;

export function LearnerProgress() {
  const { call } = useAuth();
  const [days, setDays] = useState(30);
  const load = useCallback((signal: AbortSignal) => v2.progress(call, days, signal), [call, days]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>İrəliləyiş</h1><LearnerNav />
    <div className="pill-row" role="radiogroup" aria-label="Dövr (UTC)">
      {periods.map(([value, label]) => <button key={value} type="button" role="radio" className="pill" aria-checked={days === value} onClick={() => setDays(value)}>{label}</button>)}
    </div>
    <QueryPanel query={query}>{data => <>
      <dl className="scoreboard">
        <StatTile icon="check" label="Tamamlanıb" value={String(data.completed)} hint={data.uniqueQuizzes + ' ayrı viktorina'} />
        <StatTile icon="target" label="Orta nəticə" value={percent(data.average)} hint={data.passEligible ? data.passed + ' / ' + data.passEligible + ' keçid' : 'Keçid həddi olmayan cəhdlər'} />
        <StatTile kind="streak" icon="flame" label="Ardıcıl gün" value={String(data.streak)} hint="UTC təqvimi" />
        <StatTile icon="bolt" label="Cəhd müddəti" value={Math.round(data.seconds / 60) + ' dəq'} hint={data.practice + ' məşq, ' + data.assessment + ' qiymətləndirmə'} />
      </dl>
      <div className="hub-grid">
        <div className="hub-column">
          <section className="panel form-stack"><h2>Gündəlik fəaliyyət</h2>
            {data.activity.length === 0 ? <p className="muted">Bu dövrdə tamamlanmış cəhd yoxdur.</p>
              : <BarList items={data.activity.map(item => ({
                label: item.day, value: 100 * item.completed / Math.max(...data.activity.map(day => day.completed)), detail: item.completed + ' cəhd',
              }))} />}
          </section>
          <PersonalRecords />
        </div>
        <div className="hub-column">
          <section className="panel form-stack"><h2>Dəqiqlik</h2>{data.answered ? <AccuracyDonut progress={data} /> : <p className="muted">Bu dövrdə cavab yoxdur.</p>}</section>
          <section className="panel form-stack"><h2>Kateqoriyalar</h2><CategoryBars progress={data} /></section>
        </div>
      </div>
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
      {data.content.length === 0 && <div className="empty-state"><p>Saxlanmış viktorina yoxdur.</p><Link className="button" to="/discover">Açıq viktorinalar</Link></div>}
      <ul className="history-list">{data.content.map(item => <li className="history-card" key={item.id}>
        <div><h3><Link to={'/discover/' + item.id}>{item.title}</Link></h3><p className="history-meta"><span>{item.category}</span><span>{item.questionCount} sual</span></p></div>
        <button className="button" disabled={busy} onClick={() => void remove(item.id)}>Siyahıdan çıxar</button>
      </li>)}</ul>
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function LearnerSettings() {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => v2.profile(call, signal), [call]);
  const query = useQuery(load);
  return <main className="content narrow form-stack"><h1>Profil və seçimlər</h1>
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
    <label className="toggle"><input type="checkbox" checked={value.leaderboardOptIn} onChange={event => setValue({ ...value, leaderboardOptIn: event.target.checked })} /> Nəticələrimin qlobal sıralamaya daxil edilməsinə razıyam</label>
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

const badges: Record<string, { name: string; hint: string; icon: IconName }> = {
  FIRST_QUIZ: { name: 'İlk viktorina', hint: 'Bir viktorina tamamla', icon: 'star' },
  TEN_QUIZZES: { name: 'On viktorina', hint: '10 viktorina tamamla', icon: 'check' },
  HUNDRED_CORRECT: { name: 'Yüz düzgün cavab', hint: '100 düzgün cavab ver', icon: 'target' },
  PERFECT_SCORE: { name: 'Tam xal', hint: 'Bir viktorinada 100% topla', icon: 'trophy' },
  THREE_DAY_STREAK: { name: 'Üç ardıcıl gün', hint: '3 gün ardıcıl oyna', icon: 'flame' },
  SEVEN_DAY_STREAK: { name: 'Yeddi ardıcıl gün', hint: '7 gün ardıcıl oyna', icon: 'flame' },
  CLASSROOM_COMPLETION: { name: 'Sinif tapşırığı', hint: 'Sinif tapşırığını bitir', icon: 'users' },
  LIVE_PARTICIPATION: { name: 'Canlı iştirak', hint: 'Canlı oyunda iştirak et', icon: 'bolt' },
};

export function Achievements() {
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<{ code: string; earnedAt: string | null }[]>(studentPath + '/achievements', { signal }), [call]);
  const query = useQuery(load);
  return <main className="content form-stack"><h1>Nailiyyətlər</h1><LearnerNav />
    <QueryPanel query={query}>{data => {
      const earned = data.filter(item => item.earnedAt).length;
      return <>
        <p className="muted">{earned} / {data.length} nişan qazanılıb.</p>
        <div className="badge-grid">
          {data.map(item => {
            const badge = badges[item.code] ?? { name: item.code, hint: '', icon: 'star' as IconName };
            return <article className={'badge-card' + (item.earnedAt ? ' earned' : '')} key={item.code}>
              <span className="badge-icon"><Icon name={badge.icon} className="badge-svg" /></span>
              <h2>{badge.name}</h2>
              <p className="small muted">{item.earnedAt ? displayDate(item.earnedAt) : badge.hint}</p>
            </article>;
          })}
        </div>
      </>;
    }}</QueryPanel>
  </main>;
}
