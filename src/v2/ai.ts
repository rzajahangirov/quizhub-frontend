import { useEffect, useState } from 'react';
import { ApiError, describeError } from '../lib/api';
import { useAuth } from '../lib/auth';

type AiPurpose = 'TOPIC' | 'DOCUMENT' | 'ANALYTICS_ADVICE' | 'GRADING_ADVICE';
export type AiCapabilities = { configured: boolean; purposes: AiPurpose[] };
export type AiJobState = {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  errorCode: string | null;
};

const failureMessages: Record<string, string> = {
  AI_NOT_CONFIGURED: 'AI provayderi konfiqurasiya edilməyib.',
  AI_PROVIDER_FAILED: 'AI provayderi hazırda cavab verə bilmir. Bir az sonra yenidən cəhd edin.',
  AI_INVALID_OUTPUT: 'AI cavabı sual qaydalarına uyğun gəlmədi. Yenidən cəhd edin.',
  AI_QUEUE_FULL: 'AI hazırda başqa sorğuları emal edir. Bir az sonra yenidən cəhd edin.',
  AI_JOB_EXPIRED: 'AI sorğusunun vaxtı bitdi. Yeni sorğu göndərin.',
  STAGING_RELAY_DISABLED: 'Saytın API bağlantısı söndürülüb.',
  STAGING_RELAY_NOT_CONFIGURED: 'Saytın API bağlantısı konfiqurasiya edilməyib.',
  STAGING_UPSTREAM_UNAVAILABLE: 'Sayt QuizHub API-yə qoşula bilmir. Bir az sonra yenidən cəhd edin.',
  STAGING_UPSTREAM_TIMEOUT: 'QuizHub API vaxtında cavab vermədi. Bir az sonra yenidən cəhd edin.',
  RELAY_PAYLOAD_TOO_LARGE: 'Fayl bu saytda yükləmə limitini aşır. Daha kiçik fayl seçin.',
};

export function aiFailureMessage(code: string | null | undefined) {
  return code && Object.hasOwn(failureMessages, code) ? failureMessages[code] : undefined;
}

export function describeAiError(error: unknown): string {
  const message = error instanceof ApiError ? aiFailureMessage(error.details.code) : undefined;
  return message ?? describeError(error);
}

function isActive(job: AiJobState | null) {
  return job?.status === 'PENDING' || job?.status === 'RUNNING';
}

export function useAiJob<T extends AiJobState>(path: string) {
  const { call } = useAuth();
  const [job, setJob] = useState<T | null>(null);
  const [pollError, setPollError] = useState('');
  const activeJobId = isActive(job) && job ? job.id : null;
  useEffect(() => {
    if (!activeJobId) return;
    const controller = new AbortController();
    let timer = window.setTimeout(() => void poll(), 1800);
    async function poll() {
      try {
        const next = await call<T>(path + '/' + activeJobId, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setPollError('');
        setJob(current => isActive(current) && current?.id === activeJobId ? next : current);
        if (isActive(next)) timer = window.setTimeout(() => void poll(), 1800);
      } catch (failure) {
        if (controller.signal.aborted) return;
        setPollError(describeAiError(failure));
        if (failure instanceof ApiError && [401, 403, 404].includes(failure.status)) {
          setJob(current => isActive(current) && current?.id === activeJobId ? null : current);
          return;
        }
        timer = window.setTimeout(() => void poll(), 5000);
      }
    }
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [call, path, activeJobId]);
  return { job, setJob, pollError, setPollError, activeJobId };
}
