import { describe, it, expect } from 'vitest';
import { historyDetailCard, formatDay, formatRuntime, formatWait } from '../assets/javascript/historyDetails.js';

const ADDED = Date.UTC(2026, 7, 1, 18, 30);   // Aug 1
const DRAWN = Date.UTC(2026, 7, 15, 20, 0);   // Aug 15

describe('historyDetailCard (report -P1St_2nnAa1mVCCx1lE: details behind each poster)', () => {
  it('sorts the film\'s facts, the note, and its time in the hat', () => {
    const card = historyDetailCard(
      { title: 'Heat', addedBy: 'Matt', timeStamp: ADDED, dateDrawn: DRAWN, release_date: '1995-12-15', vote_average: 8.3, note: 'a classic' },
      { rank: '3rd', runtime: 170 }
    );
    expect(card.facts).toEqual(['1995', '2h 50m', 'TMDB 8.3']);
    expect(card.note).toBe('a classic');
    expect(card.hat).toEqual([
      { label: 'Added', value: `${formatDay(ADDED)} by Matt` },
      { label: 'Drawn', value: `${formatDay(DRAWN)} · 3rd draw` },
      { label: 'Waited', value: '14 days' }
    ]);
  });

  it('gives the day and not the minute', () => {
    expect(formatDay(ADDED)).not.toMatch(/:\d\d/);
  });

  it('copes with the older records that never stored a timestamp or an adder', () => {
    expect(historyDetailCard({ title: 'Old', dateDrawn: DRAWN }, { rank: '1st' }).hat)
      .toEqual([{ label: 'Drawn', value: `${formatDay(DRAWN)} · 1st draw` }]);
    expect(historyDetailCard({ title: 'Older', addedBy: 'Seth' }).hat).toEqual([{ label: 'Added', value: 'by Seth' }]);
    expect(historyDetailCard({ title: 'Bare' })).toEqual({ facts: [], note: null, hat: [] });
    expect(historyDetailCard(null)).toEqual({ facts: [], note: null, hat: [] });
  });

  it('reads a timestamp stored as a numeric string', () => {
    const card = historyDetailCard({ timeStamp: String(ADDED), dateDrawn: DRAWN });
    expect(card.hat[0]).toEqual({ label: 'Added', value: formatDay(ADDED) });
  });

  it('leaves out a zero or missing TMDB rating', () => {
    expect(historyDetailCard({ vote_average: 0 }).facts).toEqual([]);
    expect(historyDetailCard({ vote_average: 'nope' }).facts).toEqual([]);
  });

  // Runtime is the one fact that is NOT on the stored record (TMDB's search
  // response omits it), so it is fetched and passed in, and may not be there.
  it('adds the runtime when one was looked up, and nothing when it was not', () => {
    const movie = { title: 'Mars Express', release_date: '2023-11-22', vote_average: 7.5 };
    expect(historyDetailCard(movie, { runtime: 86 }).facts).toEqual(['2023', '1h 26m', 'TMDB 7.5']);
    expect(historyDetailCard(movie, { runtime: null }).facts).toEqual(['2023', 'TMDB 7.5']);
    expect(historyDetailCard(movie).facts).toEqual(['2023', 'TMDB 7.5']);
  });
});

describe('how long it waited in the hat', () => {
  it('says it the way a person would', () => {
    expect(formatWait(0)).toBe('Drawn the same day');
    expect(formatWait(1)).toBe('1 day');
    expect(formatWait(14)).toBe('14 days');
    expect(formatWait(59)).toBe('59 days');
    expect(formatWait(61)).toBe('2 months');
    expect(formatWait(200)).toBe('7 months');
    expect(formatWait(365)).toBe('1 year');
    expect(formatWait(1189)).toBe('3 years, 3 months');
  });

  it('has nothing to say about a wait it cannot work out', () => {
    expect(formatWait(NaN)).toBe(null);
    expect(formatWait(-3)).toBe(null);
  });
});

describe('runtime', () => {
  it('reads like a listings page', () => {
    expect(formatRuntime(86)).toBe('1h 26m');
    expect(formatRuntime(47)).toBe('47m');
    expect(formatRuntime(120)).toBe('2h');
    expect(formatRuntime(60)).toBe('1h');
  });

  it('has nothing to say about a runtime TMDB does not have', () => {
    expect(formatRuntime(0)).toBe(null);
    expect(formatRuntime(null)).toBe(null);
    expect(formatRuntime(undefined)).toBe(null);
    expect(formatRuntime('not a number')).toBe(null);
  });
});
