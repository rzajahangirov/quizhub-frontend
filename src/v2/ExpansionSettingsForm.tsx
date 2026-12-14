import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Draft } from '../lib/teacher';
import { Feedback } from '../components/Feedback';
import { defaultSettings, difficulties } from './model';
import type { ExpansionSettings } from './model';

export type SettingsInput = ExpansionSettings & { revision: number; accessPassword?: string | null };
function localDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function ExpansionSettingsForm({ draft, busy, onSave }: {
  draft: Draft; busy: boolean; onSave: (settings: SettingsInput) => Promise<void>;
}) {
  const settings = draft.settings ?? { ...defaultSettings, reviewPolicy: draft.showAnswerReview ? 'IMMEDIATE' : 'NEVER' };
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const date = (name: string) => text(name) ? new Date(text(name)).toISOString() : null;
    const number = (name: string) => text(name) ? Number(text(name)) : null;
    const availableFrom = date('from'), availableUntil = date('until');
    const reviewPolicy = text('reviewPolicy') as ExpansionSettings['reviewPolicy'];
    const tags = [...new Set(text('tags').split(',').map(value => value.trim().toLowerCase()).filter(Boolean))];
    if ((availableFrom && availableUntil && availableFrom >= availableUntil) || (reviewPolicy === 'AFTER_CLOSE' && !availableUntil)
       || tags.length > 10 || tags.some(value => value.length < 2 || value.length > 30)) {
      setError('Tarix aralığını, icmal qaydasını və etiketləri yoxlayın.'); return;
    }
    setError('');
    void onSave({
      revision: draft.revision,
      visibility: text('visibility') as ExpansionSettings['visibility'], mode: text('mode') as ExpansionSettings['mode'],
      difficulty: text('difficulty') as ExpansionSettings['difficulty'], language: text('language'),
      availableFrom, availableUntil, reviewPolicy, closePolicy: text('closePolicy') as ExpansionSettings['closePolicy'],
      passingPercent: number('passingPercent'), attemptLimit: number('attemptLimit'), poolSize: number('poolSize'),
      rankedEnabled: fields.has('rankedEnabled'), practiceFeedback: fields.get('mode') === 'PRACTICE' && fields.has('practiceFeedback'), integrityEnabled: fields.has('integrityEnabled'), ratingsEnabled: fields.has('ratingsEnabled'), tags,
      ...(fields.has('clearPassword') ? { accessPassword: null } : text('accessPassword') ? { accessPassword: text('accessPassword') } : {}),
    });
  }
  return <form className="panel form-stack" onSubmit={submit}>
    <h2>Giriş və qiymətləndirmə</h2>
    <div className="columns-two">
      <label>Görünüş<select name="visibility" defaultValue={settings.visibility}>
        <option value="UNLISTED">Yalnız kodla</option><option value="PUBLIC">Açıq kataloq</option><option value="CLASSROOM">Sinif</option>
      </select></label>
      <label>Rejim<select name="mode" defaultValue={settings.mode}><option value="ASSESSMENT">Qiymətləndirmə</option><option value="PRACTICE">Məşq</option></select></label>
      <label>Çətinlik<select name="difficulty" defaultValue={settings.difficulty}>{Object.entries(difficulties).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Dil<select name="language" defaultValue={settings.language}><option>AZ</option><option>EN</option></select></label>
      <label>Açılış<input name="from" type="datetime-local" defaultValue={localDate(settings.availableFrom)} /></label>
      <label>Bağlanış<input name="until" type="datetime-local" defaultValue={localDate(settings.availableUntil)} /></label>
      <label>Bağlanış qaydası<select name="closePolicy" defaultValue={settings.closePolicy}><option value="SOFT">Davam edən cəhd bitsin</option><option value="HARD">Bütün cəhdlər bağlansın</option></select></label>
      <label>Cavab icmalı<select name="reviewPolicy" defaultValue={settings.reviewPolicy}><option value="IMMEDIATE">Cəhddən sonra</option><option value="AFTER_CLOSE">Bağlanışdan sonra</option><option value="NEVER">Bağlı</option></select></label>
      <label>Keçid faizi<input name="passingPercent" type="number" min={0} max={100} step=".01" defaultValue={settings.passingPercent ?? ''} /></label>
      <label>Cəhd limiti<input name="attemptLimit" type="number" min={1} max={100} defaultValue={settings.attemptLimit ?? ''} /></label>
      <label>Sual hovuzundan say<input name="poolSize" type="number" min={1} max={Math.max(1, draft.questions.length)} defaultValue={settings.poolSize ?? ''} /></label>
      <label>Yeni giriş parolu<input name="accessPassword" type="password" autoComplete="new-password" maxLength={72} /></label>
    </div>
    <label>Etiketlər (vergüllə ayırın)<input name="tags" maxLength={310} defaultValue={settings.tags.join(', ')} /></label>
    {settings.passwordRequired && <label><input type="checkbox" name="clearPassword" /> Giriş parolunu sil</label>}
    <label><input type="checkbox" name="rankedEnabled" defaultChecked={settings.rankedEnabled} /> Qlobal sıralamaya namizəd et</label>
    <label><input type="checkbox" name="practiceFeedback" defaultChecked={settings.practiceFeedback} /> Dərhal icmal aktiv olan məşqdə cavabdan sonra rəy göstər və cavabı kilidlə</label>
    <label><input type="checkbox" name="ratingsEnabled" defaultChecked={settings.ratingsEnabled} /> Tamamlanmış cəhddən sonra qiymətləndirməyə icazə ver</label>
    <label><input type="checkbox" name="integrityEnabled" defaultChecked={settings.integrityEnabled} /> Oyun zamanı məlumatlandırıcı hadisələri qeyd et</label>
    {error && <Feedback>{error}</Feedback>}
    <button className="button primary align-start" disabled={busy}>Giriş ayarlarını saxla</button>
  </form>;
}
