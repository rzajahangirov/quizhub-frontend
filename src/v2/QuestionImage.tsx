import { useEffect, useState } from 'react';
import { rawRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Feedback } from '../components/Feedback';

export function QuestionImage({ id, token }: { id: string; token?: string }) {
  return <Image key={id} id={id} token={token} />;
}

function Image({ id, token }: { id: string; token?: string }) {
  const { download } = useAuth();
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    const path = '/media/' + encodeURIComponent(id);
    const load = token ? rawRequest(path, { signal: controller.signal }, token).then(response => response.blob()) : download(path);
    void load.then(blob => {
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, token, download]);

  return error ? <Feedback variant="info">Sualın şəkli yüklənmədi.</Feedback> : url
    ? <img src={url} alt="Suala əlavə olunmuş şəkil" style={{ maxWidth: '100%', maxHeight: '24rem', objectFit: 'contain', justifySelf: 'start' }} /> : null;
}
