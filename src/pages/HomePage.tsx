import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { parseQuizCode } from '../lib/api';
import { Feedback } from '../components/Feedback';

export function HomePage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = parseQuizCode(code);
    setInvalid(!normalized);
    if (normalized) navigate('/play/' + normalized);
  }

  return <main className="content hero">
    <section className="hero-copy">
      <p className="eyebrow"><span className="status-dot" /> Onlayn viktorina platforması</p>
      <h1>Biliklərini<br />sınağa çək.</h1>
      <p className="hero-text">Müəllimin paylaşdığı kodla viktorinaya qoşul. Bunun üçün hesab açmağa ehtiyac yoxdur.</p>
      <Link to="/teacher" className="link-arrow">Müəllim panelinə keç <span aria-hidden="true">↗</span></Link>
    </section>
    <section className="join-stage" aria-labelledby="join-title">
      <div className="stage-orbit" aria-hidden="true" />
      <div className="stage-dot" aria-hidden="true" />
      <form className="panel join-card form-stack" onSubmit={join}>
        <div className="join-icon" aria-hidden="true">↗</div>
        <h2 id="join-title">Viktorinaya qoşul</h2>
        <label htmlFor="quiz-code">Viktorina kodu</label>
        <input id="quiz-code" className="quiz-code" placeholder="AB12CD34" maxLength={8}
          value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} required
          aria-invalid={invalid} onChange={event => { setCode(event.target.value.toUpperCase()); setInvalid(false); }} />
        {invalid && <Feedback>8 simvolluq kodu daxil edin.</Feedback>}
        <button className="button primary">Davam et <span aria-hidden="true">→</span></button>
      </form>
    </section>
  </main>;
}
