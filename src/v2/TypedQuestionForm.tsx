import { useState } from 'react';
import type { FormEvent } from 'react';
import { Feedback } from '../components/Feedback';
import { MediaPicker } from './Operations';
import { difficulties, questionTypes } from './model';
import type { Difficulty, QuestionType, TypedQuestion } from './model';

const blankOptions = Array.from({ length: 4 }, () => ({ text: '', correct: false }));

export function TypedQuestionForm({ initial, busy, onSave, onCancel }: {
  initial?: TypedQuestion; busy: boolean; onSave: (value: TypedQuestion) => Promise<void>; onCancel: () => void;
}) {
  const [type, setType] = useState<QuestionType>(initial?.type ?? 'MULTIPLE_CHOICE');
  const [options, setOptions] = useState(() => initial && 'options' in initial ? initial.options : blankOptions);
  const [truth, setTruth] = useState(initial?.type !== 'TRUE_FALSE' || Boolean(initial.options[0]?.correct));
  const [error, setError] = useState('');
  const [mediaId, setMediaId] = useState(initial?.mediaId);
  const choice = type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const base = { text: text('text'), explanation: text('explanation') || null, mediaId,
      points: Number(text('points')), difficulty: text('difficulty') as Difficulty };
    if (!base.text) { setError('Sualın mətnini yazın.'); return; }
    setError('');
    let question: TypedQuestion;
    if (type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE') {
      const clean = options.map(option => ({ ...option, text: option.text.trim() }));
      const count = clean.filter(option => option.correct).length;
      if (clean.some(option => !option.text) || new Set(clean.map(option => option.text.toLowerCase())).size !== clean.length
            || (type === 'SINGLE_CHOICE' ? clean.length !== 4 || count !== 1 : count < 1 || count >= clean.length)) {
        setError('Təkrarsız variantları və düzgün seçimləri yoxlayın.'); return;
      }
      question = { ...base, type, options: clean };
    } else if (type === 'TRUE_FALSE') {
      question = { ...base, type, options: [{ text: 'Doğru', correct: truth }, { text: 'Yanlış', correct: !truth }] };
    } else if (type === 'SHORT_ANSWER') {
      const acceptedAnswers = text('accepted').split('\n').map(value => value.trim()).filter(Boolean);
      if (acceptedAnswers.length < 1 || acceptedAnswers.length > 10 || acceptedAnswers.some(value => value.length > 500)) {
        setError('Ayrı sətirlərdə 1–10 düzgün cavab yazın.'); return;
      }
      question = { ...base, type, acceptedAnswers, caseSensitive: fields.has('caseSensitive') };
    } else if (type === 'NUMERIC') {
      question = { ...base, type, target: Number(text('target')), tolerance: Number(text('tolerance')), unit: text('unit') || undefined };
    } else if (type === 'MATCHING') {
      const pairs = text('pairs').split('\n').map(line => {
        const [left, ...right] = line.split('|');
        return { left: left.trim(), right: right.join('|').trim() };
      });
      if (pairs.length < 2 || pairs.length > 8 || pairs.some(pair => !pair.left || !pair.right)
        || new Set(pairs.map(pair => pair.left)).size !== pairs.length || new Set(pairs.map(pair => pair.right)).size !== pairs.length) {
        setError('Hər sətirdə bir uyğunluğu · sol | sağ · formatında yazın. 2–8 fərqli cüt olmalıdır.'); return;
      }
      question = { ...base, type, pairs };
    } else if (type === 'ESSAY') {
      if (!text('rubric')) { setError('Qiymətləndirmə meyarlarını yazın.'); return; }
      question = { ...base, type, rubric: text('rubric'), exemplar: text('exemplar') || undefined };
    } else return;
    await onSave(question);
  }

  return <form className="panel form-stack nested-panel" onSubmit={event => void submit(event)}>
    <label>Sual tipi<select value={type} onChange={event => {
      const next = event.target.value as QuestionType;
      setType(next); setError('');
      if (next === 'SINGLE_CHOICE') setOptions(blankOptions);
    }}>{Object.entries(questionTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Sual<textarea name="text" required maxLength={2000} defaultValue={initial?.text} /></label>
    <label>İzah<textarea name="explanation" maxLength={2000} defaultValue={initial?.explanation ?? ''} /></label>
    <div className="columns-two">
      <label>Xal<input name="points" type="number" required min={1} max={100} defaultValue={initial?.points ?? 1} /></label>
      <label>Çətinlik<select name="difficulty" defaultValue={initial?.difficulty ?? 'MEDIUM'}>
        {Object.entries(difficulties).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <MediaPicker value={mediaId} onChange={setMediaId} />
    {choice && <fieldset className="form-stack"><legend>Variantlar</legend>
      {options.map((option, index) => <div className="actions" key={index}>
        <label>Variant {index + 1}<input required maxLength={500} value={option.text}
          onChange={event => setOptions(current => current.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} /></label>
        <label><input type={type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'} name="correct"
          checked={option.correct}
          onChange={event => setOptions(current => current.map((item, i) => ({ ...item, correct: i === index ? event.target.checked : type === 'MULTIPLE_CHOICE' && item.correct })))} /> Düzgün {index + 1}</label>
        {type === 'MULTIPLE_CHOICE' && options.length > 2 && <button type="button" className="button" onClick={() => setOptions(current => current.filter((_, i) => i !== index))}>Sil</button>}
      </div>)}
      {type === 'MULTIPLE_CHOICE' && options.length < 8 && <button type="button" className="button"
        onClick={() => setOptions(current => [...current, { text: '', correct: false }])}>Variant artır</button>}
    </fieldset>}
    {type === 'TRUE_FALSE' && <label>Düzgün cavab<select value={truth ? 'true' : 'false'} onChange={event => setTruth(event.target.value === 'true')}><option value="true">Doğru</option><option value="false">Yanlış</option></select></label>}
    {type === 'SHORT_ANSWER' && <>
      <label>Qəbul olunan cavablar (hər sətirdə bir)<textarea name="accepted" rows={3} required defaultValue={initial?.type === type ? initial.acceptedAnswers.join('\n') : ''} /></label>
      <label><input name="caseSensitive" type="checkbox" defaultChecked={initial?.type === type && initial.caseSensitive} /> Böyük və kiçik hərfləri fərqləndir</label>
    </>}
    {type === 'NUMERIC' && <div className="columns-two">
      <label>Düzgün dəyər<input name="target" type="number" step="any" required defaultValue={initial?.type === type ? initial.target : ''} /></label>
      <label>Xəta payı<input name="tolerance" type="number" step="any" min={0} required defaultValue={initial?.type === type ? initial.tolerance : 0} /></label>
      <label>Ölçü vahidi<input name="unit" maxLength={30} defaultValue={initial?.type === type ? initial.unit : ''} /></label>
    </div>}
    {type === 'MATCHING' && <label>Uyğunluqlar (sol | sağ)<textarea name="pairs" rows={4} required defaultValue={initial?.type === type ? initial.pairs.map(pair => pair.left + ' | ' + pair.right).join('\n') : ''} /></label>}
    {type === 'ESSAY' && <>
      <label>Qiymətləndirmə meyarları<textarea name="rubric" required maxLength={4000} defaultValue={initial?.type === type ? initial.rubric : ''} /></label>
      <label>Nümunə cavab<textarea name="exemplar" maxLength={10000} defaultValue={initial?.type === type ? initial.exemplar : ''} /></label>
    </>}
    {error && <Feedback>{error}</Feedback>}
    <div className="actions"><button className="button primary" disabled={busy}>Sualı saxla</button>
      <button type="button" className="button" onClick={onCancel} disabled={busy}>Ləğv et</button></div>
  </form>;
}
