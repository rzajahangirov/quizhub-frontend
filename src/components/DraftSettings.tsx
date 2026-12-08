import type { FormEvent } from 'react';
import type { Draft } from '../lib/teacher';

export type DraftSettingsBody = Pick<Draft, 'title' | 'description' | 'category' | 'timeLimitSec'
  | 'shuffleQuestions' | 'shuffleOptions' | 'showLeaderboard' | 'showAnswerReview' | 'revision'>;

export function DraftSettings({ draft, busy, onSave }: {
  draft: Draft; busy: boolean; onSave(body: DraftSettingsBody): Promise<void>;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (field: string) => String(fields.get(field) ?? '').trim();
    const time = text('timeLimitSec');
    void onSave({
      title: text('title'), category: text('category'), description: text('description') || null,
      timeLimitSec: time ? Number(time) : null, revision: draft.revision,
      shuffleQuestions: fields.has('shuffleQuestions'), shuffleOptions: fields.has('shuffleOptions'),
      showLeaderboard: fields.has('showLeaderboard'), showAnswerReview: fields.has('showAnswerReview'),
    });
  }

  return <form className="panel form-stack" onSubmit={submit}>
    <h2>Qaralama parametrləri</h2>
    <div className="columns-two">
      <label>Başlıq<input name="title" maxLength={100} required defaultValue={draft.title} /></label>
      <label>Kateqoriya<input name="category" maxLength={100} required defaultValue={draft.category} /></label>
    </div>
    <label>Təsvir<textarea name="description" rows={3} maxLength={2000} defaultValue={draft.description ?? ''} /></label>
    <label>Vaxt limiti (saniyə)<input type="number" name="timeLimitSec" min={30} max={7200} step={1}
      placeholder="Limitsiz" defaultValue={draft.timeLimitSec ?? ''} /></label>
    <div className="columns-two toggles">
      <label><input type="checkbox" name="shuffleQuestions" defaultChecked={draft.shuffleQuestions} /> Sualları qarışdır</label>
      <label><input type="checkbox" name="shuffleOptions" defaultChecked={draft.shuffleOptions} /> Variantları qarışdır</label>
      <label><input type="checkbox" name="showLeaderboard" defaultChecked={draft.showLeaderboard} /> Lider cədvəlini göstər</label>
      <label><input type="checkbox" name="showAnswerReview" defaultChecked={draft.showAnswerReview} /> Cavab icmalını göstər</label>
    </div>
    <button className="button primary align-start" disabled={busy}>Parametrləri saxla</button>
  </form>;
}
