import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, parseQuizCode, request } from '../lib/api';
import { Feedback, Loading } from '../components/Feedback';

type Preview = { title: string; description: string | null; category: string; questionCount: number; timeLimitSec: number | null; showLeaderboard: boolean };

export function PlayPreview() {
  const code = parseQuizCode(useParams().code ?? '');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!code) return;
    const controller = new AbortController();
    setPreview(null);
    setError('');
    void request<Preview>('/play/' + code, { signal: controller.signal })
      .then(setPreview).catch(failure => {
        if (!controller.signal.aborted) setError(describeError(failure, { 404: 'Bu kodla açıq viktorina tapılmadı.' }));
      });
    return () => controller.abort();
  }, [code]);

  return <main className="content narrow">
    <Link to="/" className="back-link">← Ana səhifə</Link>
    <section className="panel form-stack">
      {!code && <Feedback>Viktorina kodu etibarsızdır.</Feedback>}
      {error && <Feedback>{error}</Feedback>}
      {code && !error && !preview && <Loading />}
      {preview && <>
        <p className="eyebrow">{preview.category}</p>
        <h1>{preview.title}</h1>
        {preview.description && <p className="muted">{preview.description}</p>}
        <p>{preview.questionCount} sual · {preview.timeLimitSec === null ? 'Vaxt limiti yoxdur' : preview.timeLimitSec + ' saniyə'}</p>
      </>}
    </section>
  </main>;
}
