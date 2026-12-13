import { describe, expect, it } from 'vitest';
import { displayDate, makeOptions, reposition } from './teacher';

describe('draft input', () => {
  it('keeps exactly one correct answer and trims provided text', () => {
    expect(makeOptions([' A ', 'B', 'C', 'D'], 2)).toEqual([
      { text: 'A', correct: false }, { text: 'B', correct: false },
      { text: 'C', correct: true }, { text: 'D', correct: false },
    ]);
  });

  it('rejects missing and duplicate options', () => {
    expect(makeOptions(['A', 'B', 'C'], 0)).toBeNull();
    expect(makeOptions(['A', ' a ', 'C', 'D'], 0)).toBeNull();
    expect(makeOptions(['A', 'B', ' ', 'D'], 0)).toBeNull();
  });

  it('always sends a complete permutation without mutating the original order', () => {
    const original = ['a', 'b', 'c'];
    expect(reposition(original, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(reposition(original, 2, 1)).toEqual(original);
    expect(original).toEqual(['a', 'b', 'c']);
  });
});

describe('displayDate', () => {
  it('uses numeric day, month and year instead of month abbreviations browsers lack for Azerbaijani', () => {
    expect(displayDate('2026-12-14T10:40:00Z')).toMatch(/^\d{2}\.\d{2}\.2026,? \d{2}:\d{2}$/);
    expect(displayDate('2026-12-14T10:40:00Z')).not.toMatch(/M\d/);
    expect(displayDate(null)).toBe('—');
  });
});
