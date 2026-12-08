import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnswerChoices } from '../components/AnswerChoices';
import { Feedback, Loading } from '../components/Feedback';
import { describeError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { quizPath } from '../lib/teacher';
import type { Draft, Quiz } from '../lib/teacher';
import { useQuery } from '../lib/useQuery';

export function TeacherPreview() {
  const id = useParams().id ?? '';
  const { call } = useAuth();
  const load = useCallback((signal: AbortSignal) => call<Quiz>(quizPath(id), { signal }), [call, id]);
  const { data, loading, error, reload } = useQuery(load);
  const draft = data?.draft;
  return <main className="content game-content">
    <Link className="back-link" to={'/teacher/quizzes/' + encodeURIComponent(id) + '/edit'}>← Redaktor</Link>
    {loading ? <Loading /> : !data ? <section className="panel form-stack">
      <Feedback>{describeError(error)}</Feedback>
      <button className="button" onClick={reload}>Yenidən yoxla</button>
    </section> : draft && draft.questions.length > 0 ?
      <DraftPreview key={draft.id + ':' + draft.revision} draft={draft} /> : <section className="panel">
        <p>Önbaxış üçün qaralamaya ən azı bir sual əlavə edin.</p>
      </section>}
  </main>;
}

function DraftPreview({ draft }: { draft: Draft }) {
  const [index, setIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const question = draft.questions[index];
  const lastIndex = draft.questions.length - 1;
  useEffect(() => heading.current?.focus({ preventScroll: true }), [index]);

  return <section className="panel form-stack player-panel">
    <p className="eyebrow">Qaralama önbaxışı</p>
    <h1>{draft.title}</h1>
    {draft.description && <p className="muted">{draft.description}</p>}
    <p className="muted small">{draft.category} · {draft.timeLimitSec === null ? 'Vaxt limiti yoxdur' : draft.timeLimitSec + ' saniyə'}</p>
    <p className="eyebrow">Sual {index + 1} / {draft.questions.length}</p>
    <h2 id="player-question" ref={heading} tabIndex={-1}>{question.text}</h2>
    <AnswerChoices questionId={question.id} options={question.options} selected={selections[question.id] ?? null}
      onSelect={optionId => setSelections(current => ({ ...current, [question.id]: optionId }))} />
    <div className="actions player-actions">
      <button className="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Əvvəlki sual</button>
      <button className="button primary" disabled={index === lastIndex} onClick={() => setIndex(index + 1)}>Növbəti sual</button>
    </div>
  </section>;
}
