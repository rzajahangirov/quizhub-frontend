import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ApiError, describeError, jsonRequest, request } from '../lib/api';
import { firstUnanswered, forgetGuest, formatClock, hasAnswer, readGuest, secondsRemaining } from '../lib/guest';
import type { GuestSession, Progress, Saved } from '../lib/guest';
import { useQuery } from '../lib/useQuery';
import { AnswerChoices } from '../components/AnswerChoices';
import { Feedback, Loading } from '../components/Feedback';
import { QuestionImage } from '../v2/QuestionImage';
import { TypedAnswerInput } from '../v2/TypedAnswerInput';
import type { TypedAnswer } from '../v2/model';

type SavedAnswer = { optionId: string } | TypedAnswer;

const attemptErrors = { 401: 'Cəhd sessiyasının vaxtı bitib.', 404: 'Bu cəhd tapılmadı.' };

export function PlayerPage() {
  const id = useParams().id ?? '';
  const session = readGuest(id);
  return <main className="content game-content">
    {session ? <PlayerLoader key={id} id={id} session={session} /> : <MissingAttempt />}
  </main>;
}

export function MissingAttempt() {
  return <section className="panel form-stack">
    <h1>Cəhd sessiyası tapılmadı</h1>
    <p className="muted">Cəhdi başladığınız brauzer tabında açın və ya kodla yenidən qoşulun.</p>
    <Link className="button primary" to="/">Ana səhifə</Link>
  </section>;
}

function PlayerLoader({ id, session }: { id: string; session: GuestSession }) {
  const path = '/attempts/' + id;
  const { token } = session;
  const load = useCallback(async (signal: AbortSignal) => {
    const progress = await request<Progress>(path, { signal }, token);
    return { progress, sampledAt: performance.now() };
  }, [path, token]);
  const { data, loading, error, reload } = useQuery(load);

  if (loading) return <Loading />;
  if (!data) return <section className="panel form-stack">
    <Feedback>{describeError(error, attemptErrors)}</Feedback>
    <div className="actions">
      <button className="button" onClick={reload}>Yenidən yoxla</button>
      <Link to="/" className="button">Ana səhifə</Link>
    </div>
  </section>;
  const { progress, sampledAt } = data;
  if (progress.status === 'ABANDONED') return <section className="panel form-stack">
    <h1>Cəhd bağlanıb</h1>
    <Link to={'/play/' + session.code} className="button primary">Yenidən başla</Link>
  </section>;
  if (progress.status !== 'IN_PROGRESS') return <Navigate replace to={'/result/' + id} />;
  return <Player id={id} token={token} progress={progress} sampledAt={sampledAt} reload={reload} />;
}

function Player({ id, token, progress, sampledAt, reload }: {
  id: string; token: string; progress: Progress; sampledAt: number; reload: () => void;
}) {
  const navigate = useNavigate();
  const path = '/attempts/' + id;
  const [questions, setQuestions] = useState(progress.questions);
  const [index, setIndex] = useState(() => firstUnanswered(progress.questions));
  const [answered, setAnswered] = useState(progress.answeredCount);
  const [pending, setPending] = useState<'save' | 'submit' | 'abandon' | null>(null);
  const [pendingOption, setPendingOption] = useState<string | null>(null);
  const [rejectedOption, setRejectedOption] = useState<SavedAnswer | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [textDirty, setTextDirty] = useState(false);
  const saving = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const remaining = secondsRemaining(progress.expiresAt, progress.serverTime, elapsed);
  const question = questions[index];
  // The snapshot carries no time limit, so the bar measures against the time first seen for this attempt in this tab.
  const [timerTotal] = useState(() => {
    const initial = secondsRemaining(progress.expiresAt, progress.serverTime, 0);
    if (initial === null) return null;
    const key = 'quizhub.timerTotal.' + id;
    const stored = Number(sessionStorage.getItem(key));
    if (stored > 0) return stored;
    sessionStorage.setItem(key, String(initial));
    return initial;
  });
  const allowsBlank = Boolean(progress.quiz.flagsEnabled) || questions.some(item => Boolean(item.type));

  useEffect(() => {
    if (progress.expiresAt === null) return;
    const update = () => setElapsed(performance.now() - sampledAt);
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [progress.expiresAt, sampledAt]);

  useEffect(() => {
    if (remaining === 0 && !pending) navigate('/result/' + id, { replace: true });
  }, [id, navigate, pending, remaining]);

  useEffect(() => heading.current?.focus({ preventScroll: true }), [index]);

  async function save(input: SavedAnswer) {
    const optionId = 'optionId' in input ? input.optionId : null;
    if (question.feedback || saving.current || pending || remaining === 0 || (optionId && optionId === question.selectedOptionId)) return;
    saving.current = true;
    setPending('save');
    setPendingOption(optionId);
    setError('');
    setSaved(false);
    setRejectedOption(null);
    try {
      const answer = await request<Saved>(path + '/answers/' + question.id, jsonRequest('PUT', input), token);
      if (!answer.saved) throw new ApiError(409);
      setAnswered(answer.answeredCount);
      setQuestions(current => current.map(item => item.id === question.id ? { ...item, selectedOptionId: optionId, answer: 'type' in input ? input : undefined, feedback: answer.feedback } : item));
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        reload();
      } else {
        setError(describeError(failure, attemptErrors));
        setRejectedOption(input);
      }
    } finally {
      saving.current = false;
      setPendingOption(null);
      setPending(null);
    }
  }

  async function finish(action: 'submit' | 'abandon') {
    if (saving.current || pending || remaining === 0 || (action === 'submit' && textDirty)) return;
    setError('');
    setPending(action);
    try {
      await request(path + '/' + action, { method: 'POST' }, token);
      if (action === 'abandon') {
        forgetGuest(id);
        navigate('/', { replace: true });
      } else {
        navigate('/result/' + id, { replace: true });
      }
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 409 || failure.status === 422)) {
        reload();
      } else {
        setError(describeError(failure, attemptErrors));
      }
    } finally {
      setPending(null);
    }
  }

  function move(next: number) {
    if (saving.current || textDirty) return;
    setError('');
    setSaved(false);
    setRejectedOption(null);
    setIndex(next);
  }

  useEffect(() => {
    if (!progress.quiz.integrityEnabled) return;
    const report = (type: 'VISIBILITY_HIDDEN' | 'FULLSCREEN_EXIT' | 'RECONNECT') => {
      void request(path + '/events', jsonRequest('POST', { type }), token).catch(() => undefined);
    };
    const connectionId = crypto.randomUUID();
    const heartbeat = () => {
      void request(path + '/presence', jsonRequest('POST', { connectionId }), token).catch(() => undefined);
    };
    heartbeat();
    const interval = window.setInterval(heartbeat, 20_000);
    let fullscreen = Boolean(document.fullscreenElement);
    const observe = () => { if (document.visibilityState === 'hidden') report('VISIBILITY_HIDDEN'); };
    const changedFullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      if (fullscreen && !active) report('FULLSCREEN_EXIT');
      fullscreen = active;
    };
    const reconnect = () => report('RECONNECT');
    document.addEventListener('visibilitychange', observe);
    document.addEventListener('fullscreenchange', changedFullscreen);
    window.addEventListener('online', reconnect);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', observe);
      document.removeEventListener('fullscreenchange', changedFullscreen);
      window.removeEventListener('online', reconnect);
    };
  }, [path, progress.quiz.integrityEnabled, token]);

  async function toggleFlag() {
    setPending('save');
    setError('');
    try {
      await request(path + '/flags/' + question.id, jsonRequest('PUT', { flagged: !question.flagged }), token);
      setQuestions(rows => rows.map(item => item.id === question.id ? { ...item, flagged: !item.flagged } : item));
    } catch (failure) { setError(describeError(failure, attemptErrors)); }
    finally { setPending(null); }
  }

  if (!question) return <Feedback>Bu cəhdin sualları tapılmadı.</Feedback>;
  const typed = question.type && question.type !== 'SINGLE_CHOICE' && question.type !== 'TRUE_FALSE';
  const disabled = pending !== null || confirmAbandon || remaining === 0;

  const timeRatio = remaining === null || !timerTotal ? null : Math.max(0, Math.min(1, remaining / timerTotal));

  return <section className="player-panel">
    <div className="player-top">
      <div className="section-heading">
        <div><p className="eyebrow">{progress.quiz.category}</p><h1>{progress.quiz.title}</h1></div>
        {remaining !== null && <span className="game-timer" role="timer" aria-label="Qalan vaxt">{formatClock(remaining)}</span>}
      </div>
      {timeRatio !== null && <div className={'timer-bar' + (timeRatio <= .2 ? ' low' : '')} aria-hidden="true"><span style={{ width: timeRatio * 100 + '%' }} /></div>}
      <div className="player-progress"><span>Sual {index + 1} / {questions.length}</span><span>{answered} / {progress.totalQuestions} cavab saxlanılıb</span></div>
      <progress aria-label="Saxlanılmış cavablar" value={answered} max={progress.totalQuestions} />
    </div>
    <div className="question-card"><h2 id="player-question" ref={heading} tabIndex={-1}>{question.text}</h2></div>
    {question.mediaId && <QuestionImage id={question.mediaId} token={token} />}
    {typed ? <TypedAnswerInput key={question.id} question={question} disabled={disabled || Boolean(question.feedback)} onSave={value => void save(value)} onTextDirty={setTextDirty} />
      : <AnswerChoices questionId={question.id} options={question.options} selected={pendingOption ?? (question.answer && 'optionId' in question.answer ? question.answer.optionId : question.selectedOptionId)}
        disabled={disabled || Boolean(question.feedback)} onSelect={optionId => void save(question.type ? { type: question.type as 'SINGLE_CHOICE' | 'TRUE_FALSE', optionId } : { optionId })} />}
    {question.feedback && <Feedback variant={question.feedback.correct ? 'success' : 'info'}>
      {question.feedback.correct ? 'Düzgün cavab.' : 'Səhv cavab.'}{question.feedback.explanation && ' ' + question.feedback.explanation}
    </Feedback>}
    {progress.quiz.flagsEnabled && <div className="actions">
      <button className="button" disabled={disabled} aria-pressed={Boolean(question.flagged)} onClick={() => void toggleFlag()}>Yoxlama üçün işarələ</button>
      <nav className="actions" aria-label="Suallar">
        {questions.map((item, i) => <button className="button" type="button" key={item.id} disabled={disabled || textDirty}
          aria-current={i === index ? 'step' : undefined}
          aria-label={'Sual ' + (i + 1) + (item.flagged ? ', işarələnib' : hasAnswer(item) ? ', cavablanıb' : ', boş')}
          onClick={() => move(i)}>{i + 1}{item.flagged ? ' ⚑' : hasAnswer(item) ? ' ✓' : ''}</button>)}
      </nav>
    </div>}
    <div className="save-state" aria-live="polite">
      {pending === 'save' ? 'Cavab saxlanılır…' : textDirty && !error ? 'Saxlanma gözlənilir…' : saved && 'Cavab saxlanıldı.'}
    </div>
    {error && <Feedback>{error}</Feedback>}
    {rejectedOption && <button className="button" disabled={pending !== null || confirmAbandon} onClick={() => void save(rejectedOption)}>Cavabı yenidən saxla</button>}
    {confirmAbandon ? <div className="form-stack">
      <p>Bu cəhdi bağlamaq istəyirsiniz?</p>
      <div className="actions">
        <button className="button danger" disabled={pending !== null} onClick={() => void finish('abandon')}>Cəhdi bağla</button>
        <button className="button" disabled={pending !== null} onClick={() => setConfirmAbandon(false)}>Viktorinaya qayıt</button>
      </div>
    </div> : <>
      <div className="actions player-actions">
        <button className="button" disabled={index === 0 || pending !== null || remaining === 0 || textDirty} onClick={() => move(index - 1)}>Əvvəlki sual</button>
        {index < questions.length - 1
          ? <button className="button primary" disabled={(!allowsBlank && !hasAnswer(question)) || disabled || textDirty} onClick={() => move(index + 1)}>Növbəti sual</button>
          : <button className="button primary" disabled={(!allowsBlank && answered !== progress.totalQuestions) || pending !== null || remaining === 0 || textDirty}
              onClick={() => void finish('submit')}>{pending === 'submit' ? 'Göndərilir…' : 'Nəticəni göstər'}</button>}
      </div>
      <button className="text-button quit-attempt" disabled={pending !== null || remaining === 0} onClick={() => setConfirmAbandon(true)}>Cəhddən çıx</button>
    </>}
  </section>;
}
