import { describe, expect, it } from 'vitest';
import { firstUnanswered, formatClock, parsePlayerName, secondsRemaining } from './guest';

describe('guest attempt progress', () => {
  it('trims and validates the guest display name before starting', () => {
    expect(parsePlayerName('  Leyla  ')).toBe('Leyla');
    expect(parsePlayerName(' a ')).toBeNull();
    expect(parsePlayerName('a'.repeat(101))).toBeNull();
  });

  it('keeps untimed quizzes untimed and calculates remaining time using the server clock', () => {
    const now = '2026-01-01T09:00:00Z';
    const deadline = '2026-01-01T09:01:13Z';
    expect(secondsRemaining(null, now, 800)).toBeNull();
    expect(secondsRemaining(deadline, now, 1200)).toBe(72);
    expect(secondsRemaining(deadline, now, 74000)).toBe(0);
    expect(formatClock(72)).toBe('01:12');
  });

  it('resumes at the first unanswered question or lets a completed attempt reach submit', () => {
    const answered = { selectedOptionId: 'choice' };
    const unanswered = { selectedOptionId: null };
    expect(firstUnanswered([answered, unanswered, answered])).toBe(1);
    expect(firstUnanswered([answered, answered])).toBe(1);
    expect(firstUnanswered([])).toBe(0);
  });
});
