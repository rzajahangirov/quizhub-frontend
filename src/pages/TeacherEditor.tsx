import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DraftSettings } from '../components/DraftSettings';
import { Feedback, Loading } from '../components/Feedback';
import { QuestionForm } from '../components/QuestionForm';
import { AuthoringAssistant, CsvImport } from '../v2/Operations';
import { ShareQuiz } from '../components/ShareQuiz';
import { describeError, jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { displayDate, quizPath, reposition, statusLabel } from '../lib/teacher';
import type { Question, Quiz, QuestionInput, VersionSummary } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';
import { BankPicker } from '../v2/QuestionBank';
import { ExpansionSettingsForm } from '../v2/ExpansionSettingsForm';
import { TypedQuestionForm } from '../v2/TypedQuestionForm';
import { questionTypes } from '../v2/model';
import type { TypedQuestion } from '../v2/model';

type EditState = { id?: string; typed?: boolean };

export function TeacherEditor() {
  const id = useParams().id ?? '';
  return <Editor key={id} id={id} />;
}

function Editor({ id }: { id: string }) {
  const path = quizPath(id);
  const { call } = useAuth();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<EditState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadQuiz = useCallback((signal: AbortSignal) => call<Quiz>(path, { signal }), [call, path]);
  const loadVersions = useCallback((signal: AbortSignal) => call<VersionSummary[]>(path + '/versions', { signal }), [call, path]);
  const quizQuery = useQuery(loadQuiz);
  const versionQuery = useQuery(loadVersions);
  const quiz = quizQuery.data;
  const draft = quiz?.draft;
  const editable = Boolean(draft && quiz?.status !== 'ARCHIVED');

  async function perform(action: () => Promise<void>, message: string, refresh = true) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      if (refresh) {
        quizQuery.reload();
        versionQuery.reload();
      }
    } catch (failure) {
      setError(describeError(failure, { 422: 'Viktorinanın və sualların qaydalara uyğunluğunu yoxlayın.' }));
    } finally {
      setBusy(false);
    }
  }

  async function saveQuestion(input: QuestionInput | (TypedQuestion & { revision: number })) {
    const questionId = editing?.id;
    await perform(async () => {
      await call(path + '/draft/questions' + (questionId ? '/' + questionId : ''),
        jsonRequest(questionId ? 'PUT' : 'POST', input));
      setEditing(null);
    }, 'Sual saxlanıldı.');
  }

  async function addSuggestedQuestion(question: TypedQuestion) {
    if (!draft) return;
    setBusy(true);
    try {
      const saved = await call<{ revision: number; question: Question }>(path + '/draft/questions',
        jsonRequest('POST', { ...question, revision: draft.revision }));
      quizQuery.updateData(current => {
        if (current.draft?.id !== draft.id || current.draft.revision !== draft.revision) return current;
        return { ...current, draft: { ...current.draft, revision: saved.revision,
          questions: [...current.draft.questions, saved.question] } };
      });
    } finally {
      setBusy(false);
    }
  }

  function reorder(index: number, direction: -1 | 1) {
    if (!draft) return;
    return perform(async () => {
      await call(path + '/draft/question-order', jsonRequest('PUT', {
        revision: draft.revision, questionIds: reposition(draft.questions.map(q => q.id), index, direction),
      }));
    }, 'Sıra yeniləndi.');
  }

  function copy(versionId?: string) {
    return perform(async () => {
      const copied = await call<Quiz>(path + '/copy', jsonRequest('POST', versionId ? { versionId } : {}));
      navigate('/teacher/quizzes/' + copied.id + '/edit');
    }, '', false);
  }

  if (quizQuery.loading && !quiz) return <main className="content"><Loading /></main>;
  if (!quiz) return <main className="content form-stack">
    <Link to="/teacher" className="back-link">← Viktorinalar</Link>
    <Feedback>{describeError(quizQuery.error)}</Feedback><button className="button align-start" onClick={quizQuery.reload}>Yeniləyin</button>
  </main>;

  return <main className="content form-stack">
    <Link to="/teacher" className="back-link">← Viktorinalar</Link>
    <header className="section-heading">
      <div>
        <h1>{draft?.title ?? quiz.published?.title ?? 'Viktorina'}</h1>
        <span className={'badge ' + quiz.status.toLowerCase()}>{statusLabel[quiz.status]}</span>
        {draft && <span className="muted small"> · v{draft.versionNumber} · revision {draft.revision}</span>}
      </div>
      <div className="actions">
        {draft && draft.questions.length > 0 && <Link className="button" to={'/teacher/quizzes/' + id + '/preview'}>Qaralamaya önbaxış</Link>}
        {quiz.published && <Link className="button" to={'/teacher/quizzes/' + id + '/results'}>Nəticələr</Link>}
        <button className="button" disabled={busy} onClick={() => void copy()}>Kopyala</button>
        {quiz.status === 'PUBLISHED' && <button className="button danger" disabled={busy} onClick={() => {
          if (window.confirm('Viktorina arxivlənsin? Yeni iştirakçılar qoşula bilməyəcək.'))
            void perform(async () => { await call(path + '/archive', { method: 'POST' }); }, 'Viktorina arxivləndi.');
        }}>Arxivlə</button>}
        {quiz.status === 'DRAFT' && <button className="button danger" disabled={busy} onClick={() => {
          if (window.confirm('Dərc edilməmiş viktorina silinsin?'))
            void perform(async () => { await call(path, { method: 'DELETE' }); navigate('/teacher'); }, '', false);
        }}>Sil</button>}
        {quiz.status === 'PUBLISHED' && !draft && <button className="button primary" disabled={busy}
          onClick={() => void perform(async () => { await call(path + '/draft', { method: 'POST' }); }, 'Yeni qaralama açıldı.')}>Yeni qaralama aç</button>}
        {editable && draft && <button className="button primary" disabled={busy || draft.questions.length === 0}
          onClick={() => void perform(async () => { await call(path + '/publish', jsonRequest('POST', { revision: draft.revision })); }, 'Viktorina dərc olundu.')}>Dərc et</button>}
      </div>
    </header>
    {error && <div className="actions"><Feedback>{error}</Feedback><button className="button" onClick={quizQuery.reload}>Məlumatı yenilə</button></div>}
    {notice && <Feedback variant="success">{notice}</Feedback>}
    {editable && draft && <>
      <ol className="steps" aria-label="Viktorina hazırlama addımları">
        <li><a href="#step-questions">Suallar</a></li><li><a href="#step-settings">Parametrlər</a></li>
        <li><a href="#step-sources">Hazır suallar</a></li><li><a href="#step-publish">Dərc və paylaş</a></li>
      </ol>
      <section className="panel form-stack" id="step-questions">
        <div className="section-heading"><h2>Suallar ({draft.questions.length})</h2>
          <div className="actions">
            <button className="button" disabled={busy || draft.questions.length >= 100} onClick={() => setEditing({})}>+ Sual əlavə et</button>
            <button className="button" disabled={busy || draft.questions.length >= 100} onClick={() => setEditing({ typed: true })}>Yeni tipli sual</button>
          </div></div>
        {draft.questions.length === 0 && <p className="muted">Dərc etmək üçün ən azı bir sual əlavə edin.</p>}
        {editing && !editing.id && (editing.typed
          ? <TypedQuestionForm key="new-typed" busy={busy} onSave={value => saveQuestion({ ...value, revision: draft.revision })} onCancel={() => setEditing(null)} />
          : <QuestionForm key="new" revision={draft.revision} busy={busy} onSave={saveQuestion} onCancel={() => setEditing(null)} />)}
        <ol className="questions-list">
          {draft.questions.map((question, index) => <li key={question.id} className="question-row">
            <div className="section-heading">
              <h3>{question.position}. {question.text}</h3>
              <div className="actions">
                <button className="button" aria-label={'Sual ' + (index + 1) + ' yuxarı'} disabled={busy || index === 0} onClick={() => void reorder(index, -1)}>↑</button>
                <button className="button" aria-label={'Sual ' + (index + 1) + ' aşağı'} disabled={busy || index === draft.questions.length - 1} onClick={() => void reorder(index, 1)}>↓</button>
                <button className="button" disabled={busy} onClick={() => setEditing({ id: question.id })}>Redaktə et</button>
                <button className="button danger" disabled={busy} onClick={() => {
                  if (window.confirm('Bu sual silinsin?')) void perform(async () => {
                    await call(path + '/draft/questions/' + question.id, { method: 'DELETE', headers: { 'If-Match': String(draft.revision) } });
                    setEditing(null);
                  }, 'Sual silindi.');
                }}>Sil</button>
              </div>
            </div>
            {editing?.id === question.id
              ? question.typed
                ? <TypedQuestionForm key={question.id} initial={question.typed} busy={busy} onSave={value => saveQuestion({ ...value, revision: draft.revision })} onCancel={() => setEditing(null)} />
                : <QuestionForm key={question.id} question={question} revision={draft.revision} busy={busy} onSave={saveQuestion} onCancel={() => setEditing(null)} />
              : question.typed ? <p className="muted">{questionTypes[question.typed.type]} · {question.typed.points} xal</p> : <ul className="draft-choices">{question.options.map(option => <li key={option.id}>
                  {option.text}{option.correct && <span className="badge published">Düzgün</span>}
                </li>)}</ul>}
          </li>)}
        </ol>
      </section>
      <section className="form-stack" id="step-settings" aria-label="Parametrlər">
        <DraftSettings key={draft.revision} draft={draft} busy={busy} onSave={input => perform(async () => {
          await call(path + '/draft', jsonRequest('PATCH', input));
        }, 'Parametrlər saxlanıldı.')} />
        <ExpansionSettingsForm key={'expansion-' + draft.revision} draft={draft} busy={busy} onSave={settings => perform(async () => {
          await call(path + '/draft', jsonRequest('PATCH', settings));
        }, 'Giriş ayarları saxlanıldı.')} />
      </section>
      <section className="form-stack" id="step-sources" aria-labelledby="sources-title">
        <h2 id="sources-title">Hazır suallar əlavə et</h2>
        <details className="panel"><summary>Bankdan əlavə et</summary><BankPicker busy={busy} onCopy={ids => perform(async () => {
          await call(path + '/draft/questions/from-bank', jsonRequest('POST', { revision: draft.revision, questionIds: ids }));
        }, 'Suallar bankdan köçürüldü.')} /></details>
        <details className="panel"><summary>CSV idxalı</summary><CsvImport key={draft.revision} path={path} revision={draft.revision} refresh={quizQuery.reload} /></details>
        <details className="panel"><summary>AI ilə sual hazırla</summary><AuthoringAssistant key={draft.id} onApply={addSuggestedQuestion} /></details>
      </section>
    </>}
    <div className="form-stack" id="step-publish">
      {quiz.code && quiz.status === 'PUBLISHED' && <ShareQuiz code={quiz.code} />}
    <section className="panel form-stack">
      <h2>Versiyalar</h2>
      {versionQuery.loading && <Loading />}
      {Boolean(versionQuery.error) && <Feedback>{describeError(versionQuery.error)}</Feedback>}
      {versionQuery.data?.map(version => <div className="version-row" key={version.id}>
        <div><strong>v{version.versionNumber} · {version.title}</strong>
          <p className="small muted">{statusLabel[version.status]} · {displayDate(version.publishedAt)}</p></div>
        <button className="button" disabled={busy} onClick={() => void copy(version.id)}>Bu versiyanı kopyala</button>
      </div>)}
    </section>
    </div>
  </main>;
}
