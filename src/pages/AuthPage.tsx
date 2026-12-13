import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { describeError, jsonRequest, passwordBytes, request } from '../lib/api';
import { accountHome, useAuth } from '../lib/auth';
import { Feedback, Loading } from '../components/Feedback';

export function AuthPage({ register = false, student = false }: { register?: boolean; student?: boolean }) {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const registered = Boolean((location.state as { registered?: boolean } | null)?.registered);

  if (!auth.ready) return <Loading />;
  if (auth.account) return <Navigate to={accountHome(auth.account.role)} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const size = passwordBytes(password);
    if (register && (size < 12 || size > 72)) {
      setError('Parol 12–72 UTF‑8 bayt olmalıdır.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (register) {
        await request(student ? '/auth/register/student' : '/auth/register', jsonRequest('POST', { name: name.trim(), email: email.trim(), password }));
        navigate('/login', { replace: true, state: { registered: true } });
      } else {
        await auth.login(email.trim(), password);
      }
    } catch (failure) {
      setError(describeError(failure, register ? { 409: 'Bu e-poçt artıq qeydiyyatdan keçib.' } : {}));
    } finally {
      setBusy(false);
    }
  }

  return <main className="content narrow">
    <section className="panel auth-card" aria-labelledby="auth-title">
      <p className="eyebrow">{register ? (student ? 'Tələbə hesabı' : 'Müəllim hesabı') : 'QuizHub hesabı'}</p>
      <h1 id="auth-title">{register ? 'Hesab yaradın' : 'Xoş gəlmisiniz'}</h1>
      {registered && <Feedback variant="success">Hesabınız yaradıldı. İndi daxil ola bilərsiniz.</Feedback>}
      <form className="form-stack" onSubmit={submit}>
        {register && <label>Ad<input autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>}
        <label>E-poçt<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Parol<input type="password" autoComplete={register ? 'new-password' : 'current-password'} required maxLength={72} value={password} onChange={e => setPassword(e.target.value)} /></label>
        {register && <p className="small muted">12–72 UTF‑8 bayt.</p>}
        {error && <Feedback>{error}</Feedback>}
        <button className="button primary" disabled={busy}>{busy ? 'Gözləyin…' : register ? 'Qeydiyyatdan keç' : 'Daxil ol'}</button>
      </form>
      <p className="muted auth-switch">{register ? 'Artıq hesabınız var?' : 'İlk dəfə istifadə edirsiniz?'}{' '}
        <Link to={register ? '/login' : '/register'}>{register ? 'Daxil ol' : 'Qeydiyyatdan keç'}</Link>
        {!register && <> · <Link to="/student/register">Tələbə kimi qeydiyyat</Link></>}
      </p>
    </section>
  </main>;
}
