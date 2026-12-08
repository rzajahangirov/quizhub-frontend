import { useState } from 'react';
import type { FormEvent } from 'react';
import { makeOptions } from '../lib/teacher';
import type { Question, QuestionInput } from '../lib/teacher';
import { Feedback } from './Feedback';

export function QuestionForm({ question, revision, busy, onSave, onCancel }: {
  question?: Question; revision: number; busy: boolean;
  onSave(value: QuestionInput): Promise<void>; onCancel(): void;
}) {
  const [text, setText] = useState(question?.text ?? '');
  const [explanation, setExplanation] = useState(question?.explanation ?? '');
  const [options, setOptions] = useState(() => Array.from({ length: 4 }, (_, index) => question?.options[index]?.text ?? ''));
  const [correct, setCorrect] = useState(question?.options.findIndex(option => option.correct) ?? 0);
  const [invalid, setInvalid] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const choices = makeOptions(options, correct);
    if (!choices || !text.trim()) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await onSave({ text: text.trim(), explanation: explanation.trim() || null, options: choices, revision });
  }

  return <form className="panel form-stack nested-panel" onSubmit={submit}>
    <h3>{question ? 'Sualı redaktə et' : 'Sual əlavə et'}</h3>
    <label>Sual<textarea autoFocus rows={2} maxLength={2000} required value={text} onChange={e => setText(e.target.value)} /></label>
    <label>İzah<textarea rows={2} maxLength={2000} value={explanation} onChange={e => setExplanation(e.target.value)} /></label>
    <fieldset className="form-stack">
      <legend>Variantlar və düzgün cavab</legend>
      {options.map((value, index) => <div className="option-editor" key={index}>
        <label className="inline-choice"><input type="radio" name="correct-option" checked={correct === index} onChange={() => setCorrect(index)} />
          Düzgün {String.fromCharCode(65 + index)}</label>
        <input value={value} required maxLength={500} aria-label={'Variant ' + String.fromCharCode(65 + index)}
          onChange={event => setOptions(current => current.map((option, i) => i === index ? event.target.value : option))} />
      </div>)}
    </fieldset>
    {invalid && <Feedback>Sualı və dörd fərqli variantı yazın, düzgün variantı seçin.</Feedback>}
    <div className="actions">
      <button className="button primary" disabled={busy}>Sualı saxla</button>
      <button type="button" className="button" disabled={busy} onClick={onCancel}>Ləğv et</button>
    </div>
  </form>;
}
