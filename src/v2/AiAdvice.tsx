import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Feedback } from '../components/Feedback';
import { jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useQuery } from '../lib/useQuery';
import { describeAiError } from './ai';
import type { AiCapabilities } from './ai';
import { QueryPanel } from './ui';

type Target = { quizId: string; versionId: string | null } | { answerId: string };

export function AiAdvice({ target }: { target: Target }) {
  const { call } = useAuth();
  const grading = 'answerId' in target;
  const purpose = grading ? 'GRADING_ADVICE' : 'ANALYTICS_ADVICE';
  const [open, setOpen] = useState(false);
  const capabilities = useQuery(useCallback((signal: AbortSignal) =>
    open ? call<AiCapabilities>('/ai/capabilities', { signal })
      : Promise.resolve({ configured: false, purposes: [] }), [call, open]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [advice, setAdvice] = useState('');

  async function requestAdvice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const payload = grading ? { ...target, excerpt: String(fields.get('excerpt') ?? '').trim(), privacyConfirmed: fields.has('privacy') } : target;
    setBusy(true); setError(''); setAdvice('');
    try {
      const result = await call<{ advice: string }>('/ai/advice/' + (grading ? 'grading' : 'analytics'), jsonRequest('POST', payload));
      setAdvice(result.advice);
    } catch (failure) { setError(describeAiError(failure)); }
    finally { setBusy(false); }
  }

  return <details className="form-stack" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{grading ? 'Süni intellektlə qiymət üzrə tövsiyə' : 'Süni intellektlə analitika tövsiyəsi'}</summary>
    {open && <QueryPanel query={capabilities} describeFailure={describeAiError}>{data => data.configured && data.purposes.includes(purpose)
      ? <form className="form-stack" onSubmit={event => void requestAdvice(event)}>
        {grading ? <>
          <label>Şəxsi məlumatlardan təmizlənmiş cavab hissəsi<textarea name="excerpt" required maxLength={2000} /></label>
          <label><input name="privacy" type="checkbox" required /> Hissədə iştirakçını tanıda biləcək məlumat yoxdur.</label>
        </> : <p>Tövsiyə yalnız ümumiləşdirilmiş nəticələr əsasında hazırlanır.</p>}
        <button className="button align-start" disabled={busy}>{busy ? 'Hazırlanır…' : 'Tövsiyə hazırla'}</button>
        {error && <Feedback>{error}</Feedback>}
        {advice && <p role="status" className="ai-advice">{advice}</p>}
      </form> : <Feedback variant="info">Bu funksiya üçün süni intellekt provayderi qurulmayıb.</Feedback>}</QueryPanel>}
  </details>;
}
