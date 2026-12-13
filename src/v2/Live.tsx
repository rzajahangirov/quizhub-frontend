import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { AnswerChoices } from '../components/AnswerChoices';
import { Feedback, Loading } from '../components/Feedback';
import { describeError, jsonRequest, request } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatClock, secondsRemaining } from '../lib/guest';
import type { PlayerQuestion } from '../lib/guest';
import type { Page, Summary, VersionSummary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { QuestionImage } from './QuestionImage';
import type { Classroom, TypedAnswer } from './model';
import { search } from './service';
import { TypedAnswerInput } from './TypedAnswerInput';
import { Pages, QueryPanel } from './ui';

type State = 'LOBBY' | 'QUESTION_OPEN' | 'QUESTION_CLOSED' | 'ROUND_REVEALED' | 'FINISHED' | 'CANCELLED';
type Snapshot = {
  id: string; pin: string; title?: string; state: State; sequence: number; serverTime: string; deadline: string | null;
  roundId: string | null; question: PlayerQuestion | null; participantCount: number; answered?: boolean; answerCount?: number;
  roster?: { id: string; displayName: string }[];
  podium?: { displayName: string; points: number }[];
  lastRound?: boolean;
  correctOptionIds?: string[] | null;
  ownCorrect?: boolean | null;
};
type Participant = { sessionId: string; participantId: string; participantToken: string };
const states: Record<State, string> = { LOBBY: 'Gözləmə otağı', QUESTION_OPEN: 'Sual açıqdır', QUESTION_CLOSED: 'Sual bağlanıb',
  ROUND_REVEALED: 'Turun nəticəsi', FINISHED: 'Yekun nəticə', CANCELLED: 'Sessiya ləğv edilib' };
const sessions = '/live/sessions';

function useSnapshot(load: (signal: AbortSignal) => Promise<Snapshot>) {
  const [data, setData] = useState<{ snapshot: Snapshot; sampled: number } | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let failures = 0;
    async function poll() {
      let terminal = false;
      try {
        const snapshot = await load(controller.signal);
        if (controller.signal.aborted) return;
        const sampled = performance.now();
        setData(current => current && current.snapshot.id === snapshot.id && current.snapshot.sequence > snapshot.sequence
          ? current : { snapshot, sampled });
        setError(''); failures = 0;
        terminal = snapshot.state === 'CANCELLED' || snapshot.state === 'FINISHED';
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(describeError(failure)); failures++;
      }
      if (!terminal) timer = window.setTimeout(() => void poll(), Math.min(12000, 2200 * Math.pow(2, failures)));
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [load, version]);
  return { data, error, reload };
}

function LiveClock({ data }: { data: { snapshot: Snapshot; sampled: number } }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const update = () => setElapsed(performance.now() - data.sampled);
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [data.sampled]);
  const remaining = secondsRemaining(data.snapshot.deadline, data.snapshot.serverTime, elapsed);
  return remaining === null ? null : <p role="timer" aria-label="Qalan vaxt">{formatClock(remaining)}</p>;
}

export function LiveSessions() {
  const { call } = useAuth();
  const navigate = useNavigate();
  const [quizId, setQuizId] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = useQuery(useCallback((signal: AbortSignal) => call<Page<Snapshot>>(sessions + search({ page }), { signal }), [call, page]));
  const quizzes = useQuery(useCallback((signal: AbortSignal) => call<Page<Summary>>('/quizzes?status=PUBLISHED&size=100', { signal }), [call]));
  const versions = useQuery(useCallback((signal: AbortSignal) => quizId
    ? call<VersionSummary[]>('/quizzes/' + encodeURIComponent(quizId) + '/versions', { signal }) : Promise.resolve([]), [call, quizId]));
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const session = await call<Snapshot>(sessions, jsonRequest('POST', { quizVersionId: fields.get('version'),
        roundTimeSec: Number(fields.get('seconds')), maxParticipants: Number(fields.get('limit')) }));
      navigate('/teacher/live/' + session.id);
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack"><Link className="back-link" to="/teacher">← Müəllim paneli</Link><h1>Canlı viktorinalar</h1>
    <form className="panel form-stack" onSubmit={event => void create(event)}>
      <QueryPanel query={quizzes}>{data => <label>Viktorina<select required value={quizId} onChange={event => setQuizId(event.target.value)}>
        <option value="">Viktorina seç</option>{data.content.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>}</QueryPanel>
      {quizId && <QueryPanel query={versions}>{data => <label>Versiya<select name="version" required>
        <option value="">Versiya seç</option>{data.filter(item => item.status !== 'DRAFT').map(item => <option key={item.id} value={item.id}>v{item.versionNumber} · {item.title}</option>)}
      </select></label>}</QueryPanel>}
      <div className="columns-two">
        <label>Tur müddəti (saniyə)<input name="seconds" type="number" min={5} max={120} defaultValue={30} required /></label>
        <label>İştirakçı limiti<input name="limit" type="number" min={1} max={100} defaultValue={100} required /></label>
      </div>
      {error && <Feedback>{error}</Feedback>}
      <button className="button primary align-start" disabled={busy || !versions.data?.length}>Sessiya yarat</button>
    </form>
    <QueryPanel query={list}>{data => <>
      {!data.content.length && <p className="muted">Canlı sessiya yoxdur.</p>}
      {data.content.map(item => <article className="panel split" key={item.id}><Link to={'/teacher/live/' + item.id}>{item.title ?? item.pin}</Link><span>{states[item.state]}</span></article>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

function LiveShare({ pin }: { pin: string }) {
  const url = window.location.origin + '/live/' + pin;
  const [qr, setQr] = useState('');
  useEffect(() => {
    let current = true;
    void QRCode.toDataURL(url).then(image => { if (current) setQr(image); }).catch(() => undefined);
    return () => { current = false; };
  }, [url]);
  return <section className="panel actions"><div><strong>PIN <code>{pin}</code></strong><p><a href={url}>{url}</a></p></div>
    {qr && <img width={120} height={120} src={qr} alt="Canlı viktorinaya qoşulmaq üçün QR kod" />}
  </section>;
}

function Podium({ snapshot }: { snapshot: Snapshot }) {
  return snapshot.podium?.length ? <section className="panel form-stack"><h2>Sıralama</h2><ol>
    {snapshot.podium.map((row, index) => <li key={index}>{row.displayName} · {row.points} xal</li>)}
  </ol></section> : null;
}

export function LiveHost() {
  const { call } = useAuth();
  const id = encodeURIComponent(useParams().id ?? '');
  const path = sessions + '/' + id;
  const query = useSnapshot(useCallback(signal => call<Snapshot>(path + '/host', { signal }), [call, path]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const snapshot = query.data?.snapshot;
  async function command(action: string, method = 'POST') {
    if (!snapshot) return;
    setBusy(true); setError('');
    try {
      await call(path + '/' + action, method === 'POST' ? jsonRequest(method, { sequence: snapshot.sequence }) : { method });
      query.reload();
    } catch (failure) { setError(describeError(failure)); query.reload(); }
    finally { setBusy(false); }
  }
  return <main className="content form-stack"><Link className="back-link" to="/teacher/live">← Canlı viktorinalar</Link>
    <h1>{snapshot?.title ?? 'Canlı idarəetmə'}</h1>
    {(query.error || error) && <Feedback>{error || query.error}</Feedback>}
    {!snapshot || !query.data ? query.error ? <button className="button" onClick={query.reload}>Yenidən qoşul</button> : <Loading /> : <>
      <p role="status">{states[snapshot.state]} · {snapshot.participantCount} iştirakçı</p>
      <LiveClock data={query.data} />
      {snapshot.answerCount !== undefined && <p>{snapshot.answerCount} cavab qəbul edilib</p>}
      {snapshot.state === 'LOBBY' && <><LiveShare pin={snapshot.pin} /><LiveInvitations path={path} /></>}
      <ul className="learner-list">{snapshot.roster?.map(item => <li className="split" key={item.id}>
        {item.displayName}{snapshot.state === 'LOBBY' && <button className="button" disabled={busy} onClick={() => void command('participants/' + item.id, 'DELETE')}>Çıxar</button>}
      </li>)}</ul>
      {snapshot.question && <><h2>{snapshot.question.text}</h2>{snapshot.question.mediaId && <QuestionImage id={snapshot.question.mediaId} />}</>}
      <div className="actions">
        {snapshot.state === 'LOBBY' && <button className="button primary" disabled={busy || !snapshot.participantCount} onClick={() => void command('start')}>Başla</button>}
        {snapshot.state === 'QUESTION_OPEN' && <button className="button" disabled={busy} onClick={() => void command('rounds/' + snapshot.roundId + '/close')}>Turu bağla</button>}
        {snapshot.state === 'QUESTION_CLOSED' && <button className="button" disabled={busy} onClick={() => void command('rounds/' + snapshot.roundId + '/reveal')}>Nəticəni göstər</button>}
        {snapshot.state === 'ROUND_REVEALED' && <>
          {snapshot.lastRound !== true && <button className="button primary" disabled={busy} onClick={() => void command('next')}>Növbəti tur</button>}
          {snapshot.lastRound !== false && <button className="button" disabled={busy} onClick={() => void command('finish')}>Yekunlaşdır</button>}
        </>}
        {!['FINISHED', 'CANCELLED'].includes(snapshot.state) && <button className="button danger" disabled={busy} onClick={() => {
          if (window.confirm('Sessiyanı ləğv etmək istəyirsiniz?')) void command('cancel');
        }}>Sessiyanı ləğv et</button>}
      </div>
      <Podium snapshot={snapshot} />
    </>}
  </main>;
}

function LiveInvitations({ path }: { path: string }) {
  const { call } = useAuth();
  const [classroomId, setClassroom] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const rooms = useQuery(useCallback((signal: AbortSignal) => call<Page<Classroom>>('/classrooms?size=100', { signal }), [call]));

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setNotice(null); setError('');
    try {
      const result = await call<{ invited: number }>(path + '/invitations', jsonRequest('POST', { classroomId }));
      setNotice(result.invited > 0 ? result.invited + ' yeni dəvət göndərildi.' : 'Yeni dəvət göndərilmədi.');
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  return <QueryPanel query={rooms}>{data => <form className="panel form-stack" onSubmit={event => void invite(event)}>
    <label>Canlı oyuna dəvət ediləcək sinif<select value={classroomId} required onChange={event => setClassroom(event.target.value)}>
      <option value="">Sinif seç</option>
      {data.content.filter(room => room.status === 'ACTIVE').map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
    </select></label>
    <button className="button align-start" disabled={busy || !classroomId}>Dəvət göndər</button>
    {notice && <Feedback variant="success">{notice}</Feedback>}
    {error && <Feedback>{error}</Feedback>}
  </form>}</QueryPanel>;
}

export function LiveEntry() {
  const pin = useParams().pin ?? '';
  return <LiveJoin key={pin} pin={pin} />;
}
function LiveJoin({ pin }: { pin: string }) {
  const { account, call } = useAuth();
  const student = account?.role === 'STUDENT';
  const key = 'quizhub.live.' + pin;
  const [participant, setParticipant] = useState<Participant | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(key) ?? 'null') as Participant | null; } catch { return null; }
  });
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = useQuery(useCallback((signal: AbortSignal) => participant
    ? Promise.resolve({ title: '', state: 'LOBBY' as State })
    : request<{ title: string; state: State }>('/live/join/' + encodeURIComponent(pin), { signal }), [participant, pin]));
  async function join(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const path = '/live/join/' + encodeURIComponent(pin);
      const joined = student ? await call<Participant>(path, jsonRequest('POST', { displayName: 'Tələbə' }))
        : await request<Participant>(path, jsonRequest('POST', { displayName: name.trim() }));
      sessionStorage.setItem(key, JSON.stringify(joined));
      setParticipant(joined);
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  if (!/^\d{6,8}$/.test(pin)) return <main className="content"><Feedback>PIN etibarsızdır.</Feedback></main>;
  if (participant) return <LivePlayer participant={participant} />;
  return <main className="content game-content"><QueryPanel query={preview}>{data => <form className="panel form-stack" onSubmit={event => void join(event)}>
    <h1>{data.title}</h1><p>{states[data.state]}</p>
    {student ? <p>Tələbə hesabı ilə qoşulursunuz.</p> : <label>İştirakçı adı<input value={name} minLength={2} maxLength={100} required onChange={event => setName(event.target.value)} /></label>}
    {error && <Feedback>{error}</Feedback>}
    <button className="button primary" disabled={busy || data.state !== 'LOBBY'}>Qoşul</button>
  </form>}</QueryPanel></main>;
}

function LivePlayer({ participant }: { participant: Participant }) {
  const path = sessions + '/' + participant.sessionId;
  const token = participant.participantToken;
  const query = useSnapshot(useCallback(signal => request<Snapshot>(path + '/participant', { signal }, token), [path, token]));
  const [answeredRound, setAnsweredRound] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const snapshot = query.data?.snapshot;
  async function submit(answer: TypedAnswer) {
    setBusy(true); setError('');
    try {
      await request(path + '/rounds/' + snapshot?.roundId + '/answer', jsonRequest('POST', answer), token);
      setAnsweredRound(snapshot?.roundId ?? '');
      query.reload();
    } catch (failure) { setError(describeError(failure)); query.reload(); }
    finally { setBusy(false); }
  }

  return <main className="content game-content form-stack">
    {(error || query.error) && <Feedback>{error || query.error}</Feedback>}
    {!snapshot || !query.data ? query.error ? <button className="button" onClick={query.reload}>Yenidən qoşul</button> : <Loading /> : <>
      <h1>{snapshot.title ?? 'Canlı viktorina'}</h1>
      <p role="status">{states[snapshot.state]} · {snapshot.participantCount} iştirakçı</p>
      <LiveClock data={query.data} />
      {snapshot.state === 'QUESTION_OPEN' && snapshot.question && <>
        <h2 id="player-question">{snapshot.question.text}</h2>
        {snapshot.question.mediaId && <QuestionImage id={snapshot.question.mediaId} token={participant.participantToken} mediaPath={path + '/media'} />}
        {snapshot.answered || answeredRound === snapshot.roundId ? <Feedback variant="success">Cavab qəbul edildi.</Feedback>
          : !snapshot.question.type || snapshot.question.type === 'SINGLE_CHOICE' || snapshot.question.type === 'TRUE_FALSE'
            ? <AnswerChoices questionId={snapshot.question.id} options={snapshot.question.options} selected={null} disabled={busy}
              onSelect={optionId => void submit({ type: snapshot.question?.type === 'TRUE_FALSE' ? 'TRUE_FALSE' : 'SINGLE_CHOICE', optionId })} />
            : <TypedAnswerInput key={snapshot.roundId} question={snapshot.question} disabled={busy} saveOnBlur={false} onSave={value => void submit(value)} />}
      </>}
      {snapshot.state === 'ROUND_REVEALED' && snapshot.ownCorrect != null && <p>{snapshot.ownCorrect ? 'Düzgün cavab' : 'Səhv cavab'}</p>}
      {snapshot.state === 'ROUND_REVEALED' && snapshot.correctOptionIds && snapshot.question && <ul>
        {snapshot.question.options.filter(option => snapshot.correctOptionIds?.includes(option.id)).map(option => <li key={option.id}>{option.text}</li>)}
      </ul>}
      <Podium snapshot={snapshot} />
    </>}
  </main>;
}
