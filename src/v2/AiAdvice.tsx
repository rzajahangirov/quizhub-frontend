import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Feedback } from '../components/Feedback';
import { jsonRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useQuery } from '../lib/useQuery';
import { aiFailureMessage, describeAiError, useAiJob } from './ai';
import type { AiCapabilities, AiJobState } from './ai';
import { QueryPanel } from './ui';

type Target = { quizId: string; versionId: string | null } | { answerId: string };
type AdviceJob = AiJobState & { advice: string | null };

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
  const { job, setJob, pollError, setPollError, activeJobId } = useAiJob<AdviceJob>('/ai/advice/jobs');
  const text = job?.advice ?? advice;

  async function requestAdvice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const payload = grading ? { ...target, excerpt: String(fields.get('excerpt') ?? '').trim(), privacyConfirmed: fields.has('privacy') } : target;
    setBusy(true); setError(''); setAdvice(''); setJob(null); setPollError('');
    try {
      const path = '/ai/advice/' + (grading ? 'grading' : 'analytics') + '?async=true';
      const result = await call<AdviceJob | { advice: string }>(path, jsonRequest('POST', payload));
      if ('id' in result) setJob(result);
      else setAdvice(result.advice);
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
        <button className="button align-start" disabled={busy || Boolean(activeJobId)}>{busy ? 'Göndərilir…' : 'Tövsiyə hazırla'}</button>
        {activeJobId && <p role="status">Tövsiyə hazırlanır…</p>}
        {error && <Feedback>{error}</Feedback>}
        {pollError && <Feedback>{pollError}</Feedback>}
        {job?.status === 'FAILED' && <Feedback>{aiFailureMessage(job.errorCode) ?? 'AI tövsiyəsi hazırlana bilmədi.'}</Feedback>}
        {text && <p role="status" className="ai-advice">{text}</p>}
      </form> : <Feedback variant="info">Bu funksiya üçün süni intellekt provayderi qurulmayıb.</Feedback>}</QueryPanel>}
  </details>;
}
