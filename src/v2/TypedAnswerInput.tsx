import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { PlayerQuestion } from '../lib/guest';
import type { TypedAnswer } from './model';

export function TypedAnswerInput({ question, disabled, onSave, saveOnBlur = true, onTextDirty }: {
  question: PlayerQuestion; disabled: boolean; onSave: (answer: TypedAnswer) => void; saveOnBlur?: boolean; onTextDirty?: (dirty: boolean) => void;
}) {
  const selected = question.answer;
  const [values, setValues] = useState(selected?.type === 'MULTIPLE_CHOICE' ? selected.optionIds : []);
  const [match, setMatch] = useState(selected?.type === 'MATCHING' ? selected.pairs : {});
  const savedText = selected?.type === 'SHORT_ANSWER' || selected?.type === 'ESSAY' ? selected.text : '';
  const [value, setValue] = useState(selected?.type === 'NUMERIC' ? String(selected.value) : savedText);
  const submitted = useRef('');
  const type = question.type;
  const saveRef = useRef(onSave);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);

  const text = value.trim();
  const textType = type === 'SHORT_ANSWER' || type === 'ESSAY' ? type : null;
  const dirty = Boolean(saveOnBlur && textType && text && text !== savedText);
  useEffect(() => {
    if (!dirty || disabled || !textType || submitted.current === text) return;
    const timer = window.setTimeout(() => {
      submitted.current = text;
      saveRef.current({ type: textType, text });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [dirty, disabled, text, textType]);
  useEffect(() => { onTextDirty?.(dirty); }, [dirty, onTextDirty]);
  if (!type) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    if (type === 'MULTIPLE_CHOICE' && values.length) onSave({ type, optionIds: values });
    if (type === 'MATCHING' && question.left?.length && question.left.every(item => match[item.id])
      && new Set(Object.values(match)).size === question.left.length) onSave({ type, pairs: match });
    if (type === 'NUMERIC' && value.trim() && Number.isFinite(Number(value))) onSave({ type, value: Number(value) });
    if (textType && text) { submitted.current = text; onSave({ type: textType, text }); }
  }

  return <form className="form-stack" onSubmit={submit}>
    <fieldset className="choice-list" disabled={disabled} aria-label="Cavab">
      {type === 'MULTIPLE_CHOICE' && question.options.map(option => <label key={option.id} className="toggle">
        <input type="checkbox" checked={values.includes(option.id)} onChange={event => setValues(current =>
          event.target.checked ? [...current, option.id] : current.filter(id => id !== option.id))} /> {option.text}
      </label>)}
      {type === 'MATCHING' && question.left?.map(left => <label key={left.id}>{left.text}
        <select required value={match[left.id] ?? ''} onChange={event => setMatch(current => ({ ...current, [left.id]: event.target.value }))}>
          <option value="">Variant seç</option>
          {question.right?.map(item => <option key={item.id} value={item.id} disabled={Object.entries(match).some(([id, right]) => id !== left.id && right === item.id)}>{item.text}</option>)}
        </select>
      </label>)}
      {type === 'NUMERIC' && <label>Cavab {question.unit && '(' + question.unit + ')'}<input type="number" step="any" required value={value} onChange={event => setValue(event.target.value)} /></label>}
      {(type === 'SHORT_ANSWER' || type === 'ESSAY') && <label>Cavab<textarea rows={type === 'ESSAY' ? 6 : 2}
        required maxLength={type === 'ESSAY' ? 10000 : 500} value={value} onChange={event => setValue(event.target.value)}
        onBlur={() => {
          if (!disabled && dirty && text !== submitted.current) {
            submitted.current = text;
            onSave({ type, text });
          }
        }} /></label>}
    </fieldset>
    <button className="button align-start" disabled={disabled}>Cavabı saxla</button>
  </form>;
}
