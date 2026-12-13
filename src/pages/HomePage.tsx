import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { parseQuizCode } from '../lib/api';
import { useAuth } from '../lib/auth';
import { parsePlayerName } from '../lib/guest';
import { Feedback } from '../components/Feedback';

export function HomePage() {
  const { account } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = parseQuizCode(code);
    if (!normalized) {
      setError('8 simvolluq kodu daxil edin.');
      return;
    }
    const playerName = parsePlayerName(name);
    if (!playerName) {
      setError('Ad 2–100 simvol olmalıdır.');
      return;
    }
    navigate('/play/' + normalized, { state: { playerName } });
  }

  return <main className="content landing">
    <section className="landing-copy" aria-labelledby="landing-title">
      <h1 id="landing-title">Kodu yaz, oyuna qoşul.</h1>
      <p className="landing-lead">Müəllimin verdiyi kodla dərhal başla. Hesab yaratsan, hər nəticən, seriyan və reytinqin yadda qalır.</p>
    </section>
    <section className="role-tiles" aria-label="Hesabla davam et">
      <article className="role-tile">
        <span className="tile-letter b" aria-hidden="true">S</span>
        <h2>Mən tələbəyəm</h2>
        <p className="muted">Nəticələrini izlə, açıq viktorinalarda yarış.</p>
        {account?.role === 'STUDENT'
          ? <Link className="button primary" to="/student">Panelə keç</Link>
          : <div className="actions">
            <Link className="button primary" to="/student/register">Hesab yarat</Link>
            <Link className="button" to="/login">Daxil ol</Link>
          </div>}
      </article>
      <article className="role-tile">
        <span className="tile-letter d" aria-hidden="true">M</span>
        <h2>Mən müəlliməm</h2>
        <p className="muted">Viktorina hazırla, sinfini idarə et, canlı oyun keçir.</p>
        <div className="actions">
          <Link className="button" to="/login">Daxil ol</Link>
          <Link className="button" to="/register">Hesab yarat</Link>
        </div>
      </article>
    </section>
    <form className="ticket" onSubmit={join} aria-labelledby="join-title">
      <h2 id="join-title">Kodla qoşul</h2>
      <p className="muted">Qonaq kimi oyna, qeydiyyat lazım deyil.</p>
      <label htmlFor="quiz-code">Viktorina kodu</label>
      <input id="quiz-code" className="quiz-code" placeholder="AB12CD34" maxLength={8}
        value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} required
        onChange={event => { setCode(event.target.value.toUpperCase()); setError(''); }} />
      <div className="ticket-perforation" aria-hidden="true" />
      <label>İştirakçı adı<input maxLength={100} required autoComplete="nickname" value={name}
        onChange={event => { setName(event.target.value); setError(''); }} /></label>
      {error && <Feedback>{error}</Feedback>}
      <button className="button primary large">Davam et</button>
    </form>
  </main>;
}
