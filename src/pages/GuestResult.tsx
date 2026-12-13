import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, request } from '../lib/api';
import { formatClock, readGuest } from '../lib/guest';
import type { GuestSession, LeaderboardEntry, Result } from '../lib/guest';
import { useQuery } from '../lib/useQuery';
import { displayDate } from '../lib/teacher';
import { Feedback, Loading } from '../components/Feedback';
import { MissingAttempt } from './PlayerPage';

export function GuestResult() {
  const id = useParams().id ?? '';
  const session = readGuest(id);
  return <main className="content game-content">
    {session ? <AttemptResult key={id} id={id} session={session} /> : <MissingAttempt />}
  </main>;
}

function AttemptResult({ id, session }: { id: string; session: GuestSession }) {
  const { token } = session;
  const load = useCallback((signal: AbortSignal) => request<Result>('/attempts/' + id + '/result', { signal }, token), [id, token]);
  const { data: result, loading, error, reload } = useQuery(load);

  if (loading) return <Loading label="Nəticə hazırlanır…" />;
  if (!result) return <section className="panel form-stack">
    <Feedback>{describeError(error, { 409: 'Bu cəhdin nəticəsi hələ hazır deyil.' })}</Feedback>
    <div className="actions">
      <button className="button" onClick={reload}>Nəticəni yenidən yoxla</button>
      <Link className="button" to={'/attempt/' + id}>Cəhdə qayıt</Link>
    </div>
  </section>;

  return <div className="form-stack">
    <section className="panel form-stack">
      <p className="eyebrow">Viktorina tamamlandı</p>
      <h1>Nəticəniz</h1>
      {result.status === 'TIMED_OUT' && <Feedback variant="info">Vaxt bitdi. Saxlanılmış cavablar hesablandı.</Feedback>}
      {result.gradingStatus === 'PENDING' || result.percent === null
        ? <Feedback variant="info">Müəllimin qiymətləndirməsi gözlənilir.</Feedback>
        : <p className="result-score"><strong>{result.earnedPoints ?? result.score} / {result.maxPoints ?? result.totalQuestions}</strong>
          <span>{result.percent.toLocaleString('az-AZ', { maximumFractionDigits: 2 })}%</span></p>}
      {result.reviewReleaseAt && !result.review && <p>Cavab icmalı {displayDate(result.reviewReleaseAt)} tarixində açılır.</p>}
      <dl className="result-breakdown">
        <div><dt>Düzgün</dt><dd>{result.correctCount}</dd></div>
        <div><dt>Səhv</dt><dd>{result.incorrectCount}</dd></div>
        {Boolean(result.partialCount) && <div><dt>Qismən düzgün</dt><dd>{result.partialCount}</dd></div>}
        <div><dt>Cavabsız</dt><dd>{result.unansweredCount}</dd></div>
        {result.durationSec !== null && <div><dt>Müddət</dt><dd>{formatClock(result.durationSec)}</dd></div>}
      </dl>
      <div className="actions">
        <Link to={'/play/' + session.code} className="button primary">Yenidən oyna</Link>
        <Link to="/" className="button">Ana səhifə</Link>
      </div>
    </section>
    {result.review && <section className="panel form-stack">
      <h2>Cavabların icmalı</h2>
      <ol className="answer-review">
        {result.review.map(item => <li key={item.questionId}>
          <h3>{item.text}</h3>
          <p>Sizin cavabınız · {item.options?.find(option => option.id === item.selectedOptionId)?.text ?? 'Cavabsız'}</p>
          {item.correctOptionId && <p>Düzgün cavab · {item.options?.find(option => option.id === item.correctOptionId)?.text}</p>}
          {item.explanation && <p className="muted">{item.explanation}</p>}
        </li>)}
      </ol>
    </section>}
    {session.leaderboardEnabled && <GuestLeaderboard code={session.code} />}
  </div>;
}

function GuestLeaderboard({ code }: { code: string }) {
  const load = useCallback((signal: AbortSignal) => request<LeaderboardEntry[]>('/play/' + code + '/leaderboard', { signal }), [code]);
  const { data, loading } = useQuery(load);
  if (loading) return <Loading label="Lider cədvəli yüklənir…" />;
  if (!data?.length) return null;
  return <section className="panel form-stack">
    <h2>Lider cədvəli</h2>
    <table className="guest-leaderboard">
      <thead><tr><th scope="col">Sıra</th><th scope="col">İştirakçı</th><th scope="col">Xal</th></tr></thead>
      <tbody>{data.map(entry => <tr key={entry.rank}>
        <td>{entry.rank}</td><td>{entry.playerName}</td><td>{entry.score} / {entry.totalQuestions}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}
