import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ApiError, describeError, jsonRequest, request } from '../lib/api';
import { firstUnanswered, forgetGuest, formatClock, readGuest, secondsRemaining } from '../lib/guest';
import type { GuestSession, Progress, Saved } from '../lib/guest';
import { useQuery } from '../lib/useQuery';
import { Feedback, Loading } from '../components/Feedback';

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
  const [rejectedOption, setRejectedOption] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const remaining = secondsRemaining(progress.expiresAt, progress.serverTime, elapsed);
  const question = questions[index];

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

  async function save(optionId: string) {
    if (pending || remaining === 0 || optionId === question.selectedOptionId) return;
    setPending('save');
    setPendingOption(optionId);
    setError('');
    setSaved(false);
    setRejectedOption(null);
    try {
      const answer = await request<Saved>(path + '/answers/' + question.id, jsonRequest('PUT', { optionId }), token);
      if (!answer.saved) throw new ApiError(409);
      setAnswered(answer.answeredCount);
      setQuestions(current => current.map(item => item.id === question.id ? { ...item, selectedOptionId: optionId } : item));
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        reload();
      } else {
        setError(describeError(failure, attemptErrors));
        setRejectedOption(optionId);
      }
    } finally {
      setPendingOption(null);
      setPending(null);
    }
  }

  async function finish(action: 'submit' | 'abandon') {
    if (pending || remaining === 0) return;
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
    setError('');
    setSaved(false);
    setRejectedOption(null);
    setIndex(next);
  }

  if (!question) return <Feedback>Bu cəhdin sualları tapılmadı.</Feedback>;

  return <section className="panel form-stack player-panel">
    <div className="section-heading">
      <div><p className="eyebrow">{progress.quiz.category}</p><h1>{progress.quiz.title}</h1></div>
      {remaining !== null && <span className="game-timer" role="timer" aria-label="Qalan vaxt">{formatClock(remaining)}</span>}
    </div>
    <p className="muted">{answered} / {progress.totalQuestions} cavab saxlanılıb</p>
    <progress aria-label="Saxlanılmış cavablar" value={answered} max={progress.totalQuestions} />
    <p className="eyebrow">Sual {index + 1} / {questions.length}</p>
    <h2 id="player-question" ref={heading} tabIndex={-1}>{question.text}</h2>
    <fieldset className="choice-list" aria-labelledby="player-question" disabled={pending !== null || confirmAbandon || remaining === 0}>
      {question.options.map((option, position) =>
        <label className="answer-choice" key={option.id}>
          <input type="radio" name={question.id} checked={(pendingOption ?? question.selectedOptionId) === option.id} onChange={() => void save(option.id)} />
          <span className="choice-letter" aria-hidden="true">{String.fromCharCode(65 + position)}</span>
          <span>{option.text}</span>
        </label>
      )}
    </fieldset>
    <div className="save-state" aria-live="polite">
      {pending === 'save' ? 'Cavab saxlanılır…' : saved && 'Cavab saxlanıldı.'}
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
        <button className="button" disabled={index === 0 || pending !== null || remaining === 0} onClick={() => move(index - 1)}>Əvvəlki sual</button>
        {index < questions.length - 1
          ? <button className="button primary" disabled={!question.selectedOptionId || pending !== null || remaining === 0} onClick={() => move(index + 1)}>Növbəti sual</button>
          : <button className="button primary" disabled={answered !== progress.totalQuestions || pending !== null || remaining === 0}
              onClick={() => void finish('submit')}>{pending === 'submit' ? 'Göndərilir…' : 'Nəticəni göstər'}</button>}
      </div>
      <button className="text-button quit-attempt" disabled={pending !== null || remaining === 0} onClick={() => setConfirmAbandon(true)}>Cəhddən çıx</button>
    </>}
  </section>;
}
