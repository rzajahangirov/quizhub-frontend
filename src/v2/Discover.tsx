import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useQuery } from '../lib/useQuery';
import { Feedback } from '../components/Feedback';
import { difficulties, questionTypes } from './model';
import type { CatalogQuiz } from './model';
import { v2 } from './service';
import { Pages, QueryPanel } from './ui';

const first = { q: '', category: '', difficulty: '', language: '', tag: '', mode: '', duration: '', questionType: '', sort: 'newest' };

export function CatalogCards({ items }: { items: CatalogQuiz[] }) {
  if (!items.length) return <p className="muted">Uyğun açıq viktorina yoxdur.</p>;
  return <div className="quiz-grid">
    {items.map(item => <article className="panel quiz-card" key={item.id}>
      <h2><Link to={'/discover/' + item.id}>{item.title}</Link></h2>
      <p>{item.description}</p>
      <p className="muted">{item.category} · {difficulties[item.difficulty]} · {item.questionCount} sual</p>
      <p className="muted">{item.mode === 'PRACTICE' ? 'Məşq' : 'Qiymətləndirmə'}
        {item.rating === null ? '' : ' · ' + item.rating + '/5 (' + item.ratingCount + ')'}</p>
    </article>)}
  </div>;
}

export function Discover() {
  const [filters, setFilters] = useState(first);
  const [page, setPage] = useState(0);
  const categories = useQuery(v2.categories);
  const load = useCallback((signal: AbortSignal) => v2.catalog({ ...filters, page }, signal), [filters, page]);
  const query = useQuery(load);

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setFilters({
      q: String(fields.get('q')).trim(), category: String(fields.get('category')),
      difficulty: String(fields.get('difficulty')), language: String(fields.get('language')),
      tag: String(fields.get('tag')).trim(), mode: String(fields.get('mode')), sort: String(fields.get('sort')),
      duration: String(fields.get('duration')), questionType: String(fields.get('questionType')),
    });
    setPage(0);
  }

  return <main className="content form-stack">
    <h1>Kəşf et</h1>
    <form className="panel form-stack" onSubmit={filter}>
      <label>Axtar<input type="search" name="q" maxLength={100} /></label>
      <div className="columns-two">
        <label>Kateqoriya<select name="category">
          <option value="">Hamısı</option>
          {categories.data?.map(category => <option key={category}>{category}</option>)}
        </select></label>
        <label>Çətinlik<select name="difficulty"><option value="">Hamısı</option>
          {Object.entries(difficulties).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Dil<select name="language"><option value="">Hamısı</option><option>AZ</option><option>EN</option></select></label>
        <label>Rejim<select name="mode"><option value="">Hamısı</option><option value="ASSESSMENT">Qiymətləndirmə</option><option value="PRACTICE">Məşq</option></select></label>
        <label>Vaxt limiti<select name="duration"><option value="">Hamısı</option><option value="SHORT">5 dəqiqəyədək</option><option value="MEDIUM">5–15 dəqiqə</option><option value="LONG">15 dəqiqədən çox</option><option value="UNTIMED">Limitsiz</option></select></label>
        <label>Sual tipi<select name="questionType"><option value="">Hamısı</option>
          {Object.entries(questionTypes).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
        </select></label>
        <label>Etiket<input name="tag" maxLength={30} /></label>
        <label>Sıralama<select name="sort"><option value="newest">Ən yeni</option><option value="title">Başlıq</option><option value="popular">Ən çox oynanan</option><option value="rating">Reytinq</option></select></label>
      </div>
      <button className="button primary align-start">Axtar</button>
    </form>
    <QueryPanel query={query}>{data => <>
      <CatalogCards items={data.content} />
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function DiscoverDetail() {
  const id = useParams().id ?? '';
  const auth = useAuth();
  const load = useCallback((signal: AbortSignal) => v2.detail(id, signal), [id]);
  const query = useQuery(load);
  const [rating, setRating] = useState('5');
  const [reason, setReason] = useState('INAPPROPRIATE');
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice(null);
    try { await action(); setNotice({ ok: true, message }); }
    catch (error) { setNotice({ ok: false, message: describeError(error) }); }
    finally { setBusy(false); }
  }

  return <main className="content narrow form-stack">
    <Link to="/discover" className="back-link">← Açıq viktorinalar</Link>
    <QueryPanel query={query}>{quiz => <section className="panel form-stack">
      <p className="eyebrow">{quiz.category}</p>
      <h1>{quiz.title}</h1>
      <p>{quiz.description}</p>
      <p>{difficulties[quiz.difficulty]} · {quiz.language} · {quiz.questionCount} sual</p>
      {quiz.tags.length > 0 && <p className="muted">{quiz.tags.join(' · ')}</p>}
      <Link className="button primary" to={'/play/' + quiz.code}>{quiz.mode === 'PRACTICE' ? 'Məşqə başla' : 'Viktorinaya qoşul'}</Link>
      {auth.account?.role === 'STUDENT' && <>
        <button type="button" className="button" disabled={busy}
          onClick={() => void act(() => v2.bookmark(auth.call, quiz.id, true), 'Viktorina seçilmişlərə əlavə edildi.')}>Seçilmişlərə əlavə et</button>
        <form className="actions" onSubmit={event => {
          event.preventDefault();
          void act(async () => {
            await auth.call('/discover/quizzes/' + quiz.id + '/rating', jsonRequest('PUT', { rating: Number(rating) }));
            query.reload();
          }, 'Qiymət saxlanıldı.');
        }}>
          <label>Viktorinanı qiymətləndir<select value={rating} onChange={event => setRating(event.target.value)}>
            {[1, 2, 3, 4, 5].map(value => <option key={value}>{value}</option>)}
          </select></label>
          <button className="button" disabled={busy}>Qiymətləndir</button>
        </form>
        <form className="actions" onSubmit={event => {
          event.preventDefault();
          void act(() => auth.call('/discover/quizzes/' + quiz.id + '/reports',
            jsonRequest('POST', { reason })), 'Bildiriş göndərildi.');
        }}>
          <label>Bildiriş səbəbi<select value={reason} onChange={event => setReason(event.target.value)}>
            <option value="INAPPROPRIATE">Uyğunsuz məzmun</option><option value="MISLEADING">Yanıltıcı məlumat</option><option value="OTHER">Digər</option>
          </select></label>
          <button className="button" disabled={busy}>Məzmunu bildir</button>
        </form>
      </>}
      {notice && <Feedback variant={notice.ok ? 'success' : 'error'}>{notice.message}</Feedback>}
    </section>}</QueryPanel>
  </main>;
}
