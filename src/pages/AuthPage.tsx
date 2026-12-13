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

  if (!auth.ready) return <main className="content narrow"><Loading /></main>;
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

  const title = !register ? 'Xoş gəldin' : student ? 'Tələbə hesabı yarat' : 'Müəllim hesabı yarat';
  const intro = !register ? 'Tələbə və müəllimlər eyni formadan daxil olur.'
    : student ? 'Nəticələrin, seriyan və sıralamadakı yerin bu hesabda saxlanır.'
    : 'Viktorinalarını, siniflərini və nəticələrini bir yerdən idarə et.';

  return <main className="content narrow">
    <section className="panel auth-card" aria-labelledby="auth-title">
      <nav className="segmented" aria-label="Giriş və ya qeydiyyat">
        <Link to="/login" className={register ? '' : 'active'} aria-current={register ? undefined : 'page'}>Giriş</Link>
        <Link to={student || !register ? '/student/register' : '/register'} className={register ? 'active' : ''} aria-current={register ? 'page' : undefined}>Qeydiyyat</Link>
      </nav>
      <div className="form-stack">
        <h1 id="auth-title">{title}</h1>
        <p className="muted">{intro}</p>
      </div>
      {register && <nav className="segmented" aria-label="Hesab növü">
        <Link to="/student/register" className={student ? 'active' : ''} aria-current={student ? 'page' : undefined}>Tələbə</Link>
        <Link to="/register" className={student ? '' : 'active'} aria-current={student ? undefined : 'page'}>Müəllim</Link>
      </nav>}
      {registered && <Feedback variant="success">Hesabın yaradıldı. İndi daxil ola bilərsən.</Feedback>}
      <form className="form-stack" onSubmit={submit}>
        {register && <label>Ad<input autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>}
        <label>E-poçt<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Parol<input type="password" autoComplete={register ? 'new-password' : 'current-password'} required maxLength={72} value={password} onChange={e => setPassword(e.target.value)} /></label>
        {register && <p className="small muted">Ən azı 12 simvol.</p>}
        {error && <Feedback>{error}</Feedback>}
        <button className="button primary large" disabled={busy}>{busy ? 'Gözləyin…' : register ? 'Qeydiyyatdan keç' : 'Daxil ol'}</button>
      </form>
      <p className="small muted">Kodun var? <Link to="/">Hesabsız qoşul</Link></p>
    </section>
  </main>;
}
