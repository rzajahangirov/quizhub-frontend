import type { Review } from '../lib/guest';

function submitted(item: Review) {
  const answer = item.answer;
  if (!answer) return item.options?.find(option => option.id === item.selectedOptionId)?.text;
  switch (answer.type) {
    case 'SHORT_ANSWER': case 'ESSAY': return answer.text;
    case 'NUMERIC': return String(answer.value);
    case 'SINGLE_CHOICE': case 'TRUE_FALSE': return item.options.find(option => option.id === answer.optionId)?.text;
    case 'MULTIPLE_CHOICE': return item.options.filter(option => answer.optionIds.includes(option.id)).map(option => option.text).join(', ');
    case 'MATCHING': return Object.values(answer.pairs).map(id => item.options.find(option => option.id === id)?.text).filter(Boolean).join(', ');
  }
}

function expected(item: Review) {
  const key = item.key;
  if (!key) return item.options?.find(option => option.id === item.correctOptionId)?.text;
  switch (key.type) {
    case 'SINGLE_CHOICE': case 'MULTIPLE_CHOICE': case 'TRUE_FALSE': return key.options.filter(option => option.correct).map(option => option.text).join(', ');
    case 'SHORT_ANSWER': return key.acceptedAnswers.join(', ');
    case 'NUMERIC': return [key.target, key.unit].filter(value => value != null).join(' ');
    case 'MATCHING': return key.pairs.map(pair => pair.left + ' → ' + pair.right).join(', ');
    case 'ESSAY': return key.exemplar ?? key.rubric;
  }
}

export function AnswerReview({ rows }: { rows: Review[] }) {
  return <section className="panel form-stack">
    <h2>Cavabların icmalı</h2>
    <ol className="answer-review">
      {rows.map(item => {
        const answer = submitted(item);
        const solution = expected(item);
        return <li key={item.questionId}>
          <h3>{item.text}</h3>
          <p>Sizin cavabınız · {answer || 'Cavabsız'}</p>
          {solution && <p>{item.key?.type === 'ESSAY' ? 'Qiymətləndirmə meyarı' : 'Düzgün cavab'} · {solution}</p>}
          {item.earnedPoints != null && item.maxPoints != null && <p>{item.earnedPoints} / {item.maxPoints} xal</p>}
          {item.feedback && <p>{item.feedback}</p>}
          {item.explanation && <p className="muted">{item.explanation}</p>}
        </li>;
      })}
    </ol>
  </section>;
}
