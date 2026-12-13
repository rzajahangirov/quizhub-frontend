import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { describeError, jsonRequest, parseQuizCode, request } from '../lib/api';
import { parsePlayerName, writeGuest } from '../lib/guest';
import type { Preview, Started } from '../lib/guest';
import { useQuery } from '../lib/useQuery';
import { useAuth } from '../lib/auth';
import { v2 } from '../v2/service';
import { Feedback, Loading } from '../components/Feedback';

export function PlayPreview() {
  const code = parseQuizCode(useParams().code ?? '');
  return <main className="content narrow">
    <Link to="/" className="back-link">← Ana səhifə</Link>
    <section className="panel form-stack">
      {code ? <JoinQuiz key={code} code={code} /> : <Feedback>Viktorina kodu etibarsızdır.</Feedback>}
    </section>
  </main>;
}

function JoinQuiz({ code }: { code: string }) {
  const navigate = useNavigate();
  const { account, call } = useAuth();
  const student = account?.role === 'STUDENT';
  const [password, setPassword] = useState('');
  const location = useLocation();
  const initialName = location.state?.playerName;
  const [name, setName] = useState(typeof initialName === 'string' ? initialName : '');
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const load = useCallback((signal: AbortSignal) => request<Preview>('/play/' + code, { signal }), [code]);
  const preview = useQuery(load);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const playerName = parsePlayerName(name);
    if (!student && !playerName) {
      setError('Ad 2–100 simvol olmalıdır.');
      return;
    }
    setError('');
    setJoining(true);
    try {
      const attempt = student ? await v2.start(call, code, password)
        : await request<Started>('/play/' + code + '/start', jsonRequest('POST', { playerName, ...(password ? { accessPassword: password } : {}) }));
      writeGuest(attempt.attemptId, { token: attempt.attemptToken, code, leaderboardEnabled: attempt.quiz.showLeaderboard });
      navigate('/attempt/' + attempt.attemptId);
    } catch (failure) {
      setError(describeError(failure, { 404: 'Bu viktorina artıq qoşulmaq üçün açıq deyil.' }));
      setJoining(false);
    }
  }

  if (preview.loading) return <Loading />;
  if (!preview.data) return <>
    <Feedback>{describeError(preview.error, { 404: 'Bu kodla açıq viktorina tapılmadı.' })}</Feedback>
    <button className="button" onClick={preview.reload}>Yenidən yoxla</button>
  </>;
  const quiz = preview.data;
  return <>
    <p className="eyebrow">{quiz.category}</p>
    <h1>{quiz.title}</h1>
    {quiz.description && <p className="muted">{quiz.description}</p>}
    <p>{quiz.questionCount} sual · {quiz.timeLimitSec === null ? 'Vaxt limiti yoxdur' : quiz.timeLimitSec + ' saniyə'}</p>
    <form className="form-stack" onSubmit={event => void start(event)}>
      {student ? <p>Nəticə tələbə hesabına yazılacaq.</p>
        : <label>İştirakçı adı<input value={name} onChange={event => setName(event.target.value)} maxLength={100} required autoComplete="nickname" /></label>}
      {quiz.passwordRequired && <label>Viktorina parolu<input type="password" maxLength={72} value={password}
        onChange={event => setPassword(event.target.value)} required /></label>}
      {quiz.integrityEnabled && <p className="muted">Bu viktorina tabın gizlənməsi, tam ekrandan çıxış və yenidən qoşulma hadisələrini qeyd edə bilər. Bu qeydlər bala təsir etmir.</p>}
      {quiz.showLeaderboard && <p className="muted">Adınız və xalınız açıq lider cədvəlində görünə bilər.</p>}
      {error && <Feedback>{error}</Feedback>}
      <button className="button primary" disabled={joining}>{joining ? 'Başlayır…' : 'Viktorinaya başla'}</button>
    </form>
  </>;
}
