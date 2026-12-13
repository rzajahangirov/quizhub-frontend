import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Feedback, Loading } from '../components/Feedback';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { displayDate, statusLabel } from '../lib/teacher';
import type { Page, Quiz, Status, Summary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';

const statusOptions: Status[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export function TeacherDashboard() {
  const { teacher, call } = useAuth();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [newQuiz, setNewQuiz] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback((signal: AbortSignal) => {
    const query = new URLSearchParams({ q: search, page: String(page), size: '12' });
    if (status) query.set('status', status);
    return call<Page<Summary>>('/quizzes?' + query, { signal });
  }, [call, search, status, page]);
  const quizzes = useQuery(load);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await call<Quiz>('/quizzes', jsonRequest('POST', {
        title: String(fields.get('title')).trim(),
        category: String(fields.get('category')).trim(),
        description: String(fields.get('description')).trim() || null,
      }));
      navigate('/teacher/quizzes/' + result.id + '/edit');
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setBusy(false);
    }
  }

  return <main className="content form-stack">
    <nav className="actions" aria-label="Müəllim bölmələri"><Link to="/teacher/question-bank">Sual bankı</Link><Link to="/teacher/classrooms">Siniflər</Link><Link to="/teacher/grading">Qiymətləndirmə</Link><Link to="/teacher/live">Canlı viktorinalar</Link></nav>
    <header className="section-heading">
      <div><p className="eyebrow">Müəllim paneli</p><h1>Viktorinalarım</h1><p className="muted">Salam, {teacher?.name}.</p></div>
      <button className="button primary" onClick={() => { setNewQuiz(value => !value); setError(''); }}>
        {newQuiz ? 'Formanı bağla' : '+ Yeni viktorina'}
      </button>
    </header>
    {newQuiz && <section className="panel form-stack">
      <h2>Yeni viktorina</h2>
      <form className="form-stack" onSubmit={create}>
        <div className="columns-two">
          <label>Başlıq<input name="title" required maxLength={100} /></label>
          <label>Kateqoriya<input name="category" required maxLength={100} /></label>
        </div>
        <label>Təsvir<textarea name="description" maxLength={2000} rows={3} /></label>
        {error && <Feedback>{error}</Feedback>}
        <button className="button primary align-start" disabled={busy}>{busy ? 'Yaradılır…' : 'Viktorina yarat'}</button>
      </form>
    </section>}
    <form className="filters" onSubmit={event => { event.preventDefault(); setSearch(input.trim()); setPage(0); }}>
      <label>Axtar<input type="search" value={input} maxLength={100} placeholder="Başlıq və ya kateqoriya" onChange={event => setInput(event.target.value)} /></label>
      <button className="button">Axtar</button>
      <label>Status<select value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}>
        <option value="">Hamısı</option>{statusOptions.map(item => <option key={item} value={item}>{statusLabel[item]}</option>)}
      </select></label>
    </form>
    {quizzes.loading && <Loading />}
    {Boolean(quizzes.error) && <div className="form-stack"><Feedback>{describeError(quizzes.error)}</Feedback><button className="button align-start" onClick={quizzes.reload}>Yenidən yüklə</button></div>}
    {quizzes.data && <>
      <p className="muted small">{quizzes.data.totalElements} viktorina</p>
      {quizzes.data.content.length === 0 && <section className="panel"><p className="muted">Bu axtarışa uyğun viktorina yoxdur.</p></section>}
      <div className="quiz-grid">
        {quizzes.data.content.map(item => <article className="panel quiz-card" key={item.id}>
          <span className={'badge ' + item.status.toLowerCase()}>{statusLabel[item.status]}</span>
          <h2><Link to={'/teacher/quizzes/' + item.id + '/edit'}>{item.title}</Link></h2>
          <p className="muted">{item.category} · {displayDate(item.updatedAt)}</p>
          <div className="actions">
            <Link className="button" to={'/teacher/quizzes/' + item.id + '/edit'}>Aç</Link>
            {item.code && <Link className="button" to={'/teacher/quizzes/' + item.id + '/results'}>Nəticələr</Link>}
          </div>
        </article>)}
      </div>
      {quizzes.data.totalPages > 1 && <nav className="actions" aria-label="Viktorina səhifələri">
        <button type="button" className="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Əvvəlki</button>
        <span>{page + 1} / {quizzes.data.totalPages}</span>
        <button type="button" className="button" disabled={quizzes.data.last} onClick={() => setPage(page + 1)}>Növbəti</button>
      </nav>}
    </>}
  </main>;
}
