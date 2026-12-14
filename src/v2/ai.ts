import { ApiError, describeError } from '../lib/api';

type AiPurpose = 'TOPIC' | 'DOCUMENT' | 'ANALYTICS_ADVICE' | 'GRADING_ADVICE';
export type AiCapabilities = { configured: boolean; purposes: AiPurpose[] };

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
