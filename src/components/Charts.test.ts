import { describe, expect, it } from 'vitest';
import { chartPoints, clampPercent, donutArcs, scoreTone } from './Charts';
import { headline } from '../v2/Leaderboard';
import type { RankRow } from '../v2/model';

describe('scoreTone', () => {
  it('bands scores at 50 and 80 and keeps ungraded results neutral', () => {
    expect(scoreTone(null)).toBe('none');
    expect(scoreTone(49.99)).toBe('bad');
    expect(scoreTone(50)).toBe('warn');
    expect(scoreTone(79.99)).toBe('warn');
    expect(scoreTone(80)).toBe('good');
  });
});

describe('chartPoints', () => {
  it('spreads values evenly and maps 0–100 onto the padded height', () => {
    const points = chartPoints([0, 50, 100], 120, 100, 10);
    expect(points.map(point => point.x)).toEqual([10, 60, 110]);
    expect(points.map(point => point.y)).toEqual([90, 50, 10]);
  });

  it('centres a single value and clamps out-of-range input', () => {
    expect(chartPoints([150], 120, 100, 10)).toEqual([{ x: 60, y: 10 }]);
    expect(clampPercent(-5)).toBe(0);
    expect(chartPoints([], 120, 100)).toEqual([]);
  });
});

describe('donutArcs', () => {
  it('turns counts into consecutive fractions of a full turn', () => {
    expect(donutArcs([1, 1, 2])).toEqual([{ start: 0, sweep: .25 }, { start: .25, sweep: .25 }, { start: .5, sweep: .5 }]);
  });

  it('draws nothing for an empty or negative total', () => {
    expect(donutArcs([0, 0])).toEqual([{ start: 0, sweep: 0 }, { start: 0, sweep: 0 }]);
    expect(donutArcs([-3, 1])[0].sweep).toBe(0);
  });
});

describe('leaderboard headline', () => {
  const row: RankRow = { rank: 1, alias: 'MaviUlduz', rankPoints: 280, quizzes: 3, answered: 25, correct: 23, accuracy: 92, average: 93.33 };

  it('shows the figure the chosen metric ranks by', () => {
    expect(headline(row, 'RANK_POINTS')).toBe('280 xal');
    expect(headline(row, 'BEST_ACCURACY')).toBe('92%');
    expect(headline(row, 'MOST_QUIZZES')).toBe('3 viktorina');
    expect(headline(row, 'MOST_CORRECT')).toBe('23 düzgün');
  });
});
