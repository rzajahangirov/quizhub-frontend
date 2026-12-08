import { describe, expect, it } from 'vitest';
import { makeOptions, reposition } from './teacher';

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
