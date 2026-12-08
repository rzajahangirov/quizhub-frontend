import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Feedback } from './Feedback';

export function ShareQuiz({ code }: { code: string }) {
  const url = window.location.origin + '/play/' + code;
  const [qr, setQr] = useState('');
  const [message, setMessage] = useState(false);

  useEffect(() => {
    let mounted = true;
    void QRCode.toDataURL(url, { width: 180, margin: 2 })
      .then(data => { if (mounted) setQr(data); })
      .catch(() => { if (mounted) setQr(''); });
    return () => { mounted = false; };
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(true);
    } catch {
      setMessage(false);
    }
  }

  return <section className="panel share-panel" aria-label="Viktorinanı paylaş">
    <div className="form-stack">
      <h2>Viktorinanı paylaş</h2>
      <code className="share-code">{code}</code>
      <label>Qoşulma linki<input value={url} readOnly onFocus={event => event.currentTarget.select()} /></label>
      <button className="button align-start" onClick={() => void copy()}>Linki kopyala</button>
      {message && <Feedback variant="success">Link kopyalandı.</Feedback>}
    </div>
    {qr && <img className="share-qr" src={qr} alt="Viktorinaya qoşulma QR kodu" width={150} height={150} />}
  </section>;
}
