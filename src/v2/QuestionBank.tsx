import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Feedback } from '../components/Feedback';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Page } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import type { Bank, BankQuestion, TypedQuestion } from './model';
import { questionTypes } from './model';
import { search } from './service';
import { TypedQuestionForm } from './TypedQuestionForm';
import { Pages, QueryPanel } from './ui';
import { CsvImport } from './Operations';

const banks = '/question-banks';

export function QuestionBanks() {
  const { call } = useAuth();
  const [page, setPage] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback((signal: AbortSignal) => call<Page<Bank>>(banks + search({ page }), { signal }), [call, page]);
  const query = useQuery(load);

  async function create() {
    setBusy(true); setError('');
    try {
      await call<Bank>(banks, jsonRequest('POST', { name: name.trim(), description: description.trim() }));
      setName(''); setDescription(''); setPage(0); query.reload();
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  return <main className="content form-stack"><Link to="/teacher" className="back-link">← Müəllim paneli</Link><h1>Sual bankları</h1>
    <form className="panel form-stack" onSubmit={event => { event.preventDefault(); void create(); }}>
      <label>Bank adı<input value={name} onChange={event => setName(event.target.value)} required maxLength={100} /></label>
      <label>Təsvir<textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} /></label>
      {error && <Feedback>{error}</Feedback>}
      <button className="button primary align-start" disabled={busy}>Bank yarat</button>
    </form>
    <QueryPanel query={query}>{data => <>
      {data.content.length === 0 && <p className="muted">Sual bankı yoxdur.</p>}
      <div className="quiz-grid">{data.content.map(bank => <article key={bank.id} className="panel quiz-card">
        <h2><Link to={'/teacher/question-bank/' + bank.id}>{bank.name}</Link></h2><p>{bank.description}</p>
      </article>)}</div>
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function BankDetail() {
  const id = encodeURIComponent(useParams().id ?? '');
  const { call } = useAuth();
  const path = banks + '/' + id;
  const loadBank = useCallback((signal: AbortSignal) => call<Bank>(path, { signal }), [call, path]);
  const bank = useQuery(loadBank);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [targetBankId, setTarget] = useState('');
  const targets = useQuery(useCallback((signal: AbortSignal) => call<Page<Bank>>(banks + '?size=100', { signal }), [call]));
  const [type, setType] = useState('');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<BankQuestion | 'NEW' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadQuestions = useCallback((signal: AbortSignal) => call<Page<BankQuestion>>(path + '/questions' + search({ q, type, page }), { signal }), [call, path, q, type, page]);
  const questions = useQuery(loadQuestions);

  async function act(callback: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await callback(); setEditing(null); questions.reload(); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }

  function save(question: TypedQuestion) {
    const prior = editing && editing !== 'NEW' ? editing : null;
    return act(() => call(path + '/questions' + (prior ? '/' + prior.id : ''),
      jsonRequest(prior ? 'PUT' : 'POST', prior ? { revision: prior.revision, question } : question)));
  }

  return <main className="content form-stack"><Link to="/teacher/question-bank" className="back-link">← Sual bankları</Link>
    <QueryPanel query={bank}>{data => <header className="section-heading"><div><h1>{data.name}</h1><p>{data.description}</p></div>
      <button className="button primary" onClick={() => setEditing('NEW')} disabled={busy || data.archived}>Yeni sual</button>
    </header>}</QueryPanel>
    {bank.data && !bank.data.archived && <details><summary>Banka CSV idxalı</summary><CsvImport path={path} refresh={questions.reload} /></details>}
    {bank.data && !bank.data.archived && <form className="actions" onSubmit={event => {
      event.preventDefault();
      void act(async () => {
        await call(path + '/questions/bulk-copy', jsonRequest('POST', { targetBankId, questionIds: selected }));
        setSelected([]);
      });
    }}>
      <label>Hədəf bank<select value={targetBankId} onChange={event => setTarget(event.target.value)} required>
        <option value="">Bank seçin</option>{targets.data?.content.filter(item => !item.archived).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <button className="button" disabled={busy || !targetBankId || !selected.length}>Seçilənləri banka köçür ({selected.length})</button>
    </form>}
    <form className="actions" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget);
      setQ(String(data.get('q')).trim()); setType(String(data.get('type'))); setPage(0);
    }}>
      <label>Axtar<input name="q" type="search" maxLength={100} /></label>
      <label>Tip<select name="type"><option value="">Hamısı</option>{Object.entries(questionTypes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <button className="button">Axtar</button>
    </form>
    {error && <Feedback>{error}</Feedback>}
    {editing && <TypedQuestionForm key={editing === 'NEW' ? 'new' : editing.id} initial={editing === 'NEW' ? undefined : editing.question}
      busy={busy} onSave={save} onCancel={() => setEditing(null)} />}
    <QueryPanel query={questions}>{data => <>
      {data.content.length === 0 && <p className="muted">Uyğun sual yoxdur.</p>}
      {data.content.map(item => <article className="panel split" key={item.id}>
        <div>{!bank.data?.archived && <label><input type="checkbox" checked={selected.includes(item.id)}
          disabled={busy || (!selected.includes(item.id) && selected.length >= 100)}
          onChange={event => setSelected(current => event.target.checked ? [...current, item.id] : current.filter(value => value !== item.id))} /> {item.question.text} seç</label>}
          <h2>{item.question.text}</h2><p>{questionTypes[item.question.type]} · {item.question.points} xal</p></div>
        <div className="actions">
          <button className="button" disabled={busy} onClick={() => setEditing(item)}>Redaktə et</button>
          <button className="button danger" disabled={busy} onClick={() => {
            if (window.confirm('Sual bankından silinsin?')) void act(() => call(path + '/questions/' + item.id + search({ revision: item.revision }), { method: 'DELETE' }));
          }}>Sil</button>
        </div>
      </article>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
    </>}</QueryPanel>
  </main>;
}

export function BankPicker({ onCopy, busy }: { onCopy: (ids: string[]) => Promise<void>; busy: boolean }) {
  const { call } = useAuth();
  const [choice, setChoice] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const load = useCallback((signal: AbortSignal) => call<Page<Bank>>(banks + '?size=100', { signal }), [call]);
  const query = useQuery(load);
  const getQuestions = useCallback((signal: AbortSignal) => choice
    ? call<Page<BankQuestion>>(banks + '/' + encodeURIComponent(choice) + '/questions' + search({ page }), { signal })
    : Promise.resolve({ content: [], pageNumber: 0, pageSize: 20, totalElements: 0, totalPages: 0, last: true }), [call, choice, page]);
  const questions = useQuery(getQuestions);

  return <section className="panel form-stack"><h2>Bankdan sual əlavə et</h2>
    <QueryPanel query={query}>{data => <label>Sual bankı<select value={choice} onChange={event => {
      setChoice(event.target.value); setSelected([]); setPage(0);
    }}>
      <option value="">Bank seçin</option>{data.content.filter(bank => !bank.archived).map(bank => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
    </select></label>}</QueryPanel>
    {choice && <QueryPanel query={questions}>{data => <>
      {data.content.length === 0 && <p className="muted">Bu bankda sual yoxdur.</p>}
      {data.content.map(item => <label key={item.id}><input type="checkbox" checked={selected.includes(item.id)}
        onChange={event => setSelected(current => event.target.checked ? [...current, item.id] : current.filter(value => value !== item.id))} /> {item.question.text}</label>)}
      <Pages page={page} total={data.totalPages} onChange={setPage} />
      <button className="button primary align-start" disabled={busy || !selected.length} onClick={() => void onCopy(selected)}>Seçilənləri qaralamaya köçür</button>
    </>}</QueryPanel>}
  </section>;
}
