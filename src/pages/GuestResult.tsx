import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { describeError, request } from '../lib/api';
import { formatClock, readGuest } from '../lib/guest';
import type { GuestSession, LeaderboardEntry, Result } from '../lib/guest';
import { useQuery } from '../lib/useQuery';
import { displayDate } from '../lib/teacher';
import { Feedback, Loading } from '../components/Feedback';
import { AnswerReview } from '../v2/AnswerReview';
import { Confetti } from '../components/Confetti';
import { ResultSummary } from '../v2/Learner';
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

  const celebrate = result.gradingStatus !== 'PENDING' && result.percent !== null && result.percent >= 50;
  return <div className="form-stack">
    <ResultSummary result={result}>
      {celebrate && <Confetti />}
      <p className="eyebrow">Viktorina tamamlandı</p>
      <h1>Nəticəniz</h1>
      {result.status === 'TIMED_OUT' && <Feedback variant="info">Vaxt bitdi. Saxlanılmış cavablar hesablandı.</Feedback>}
    </ResultSummary>
    <div className="split">
      <div className="actions">
        {session.assignmentId ? <Link to={'/student/assignments/' + session.assignmentId} className="button primary">Tapşırığa qayıt</Link>
          : <Link to={'/play/' + session.code} className="button primary">Yenidən oyna</Link>}
        <Link to="/" className="button">Ana səhifə</Link>
      </div>
      {result.durationSec !== null && <p className="muted">Müddət: {formatClock(result.durationSec)}</p>}
    </div>
    {result.reviewReleaseAt && !result.review && <Feedback variant="info">Cavab icmalı {displayDate(result.reviewReleaseAt)} tarixində açılır.</Feedback>}
    {result.review && <AnswerReview rows={result.review} />}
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
    <div className="table-wrap"><table className="guest-leaderboard">
      <thead><tr><th scope="col">Sıra</th><th scope="col">İştirakçı</th><th scope="col">Xal</th></tr></thead>
      <tbody>{data.map(entry => <tr key={entry.rank}>
        <td>{entry.rank}</td><td>{entry.playerName}</td><td>{entry.earnedPoints ?? entry.score} / {entry.maxPoints ?? entry.totalQuestions}</td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}
