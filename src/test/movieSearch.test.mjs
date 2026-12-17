import { describe, it, expect } from 'vitest';
import { addStreamers, hasMore, newSearch, nextBatch } from '../utils/movieSearch.js';

// Report of 2026-12-17: "Mouse" (2026) was past the first 12 results, and the
// search threw everything past 12 away, so it could not be added.

const movie = (id, votes) => ({ id, title: `Film ${id}`, vote_count: votes, release_date: '2026-01-01' });

function pages (...lists) {
  const calls = [];
  const fetchPage = async (query, page) => {
    calls.push(page);
    return { results: lists[page - 1] || [], totalPages: lists.length };
  };
  return { fetchPage, calls };
}

describe('the add search, a batch at a time', () => {
  it('shows 12 by votes but keeps the rest, then fetches the next page', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => movie(i + 1, 100 - i));
    page1[19] = movie(20, 0); // the brand-new film nobody has voted on
    const page2 = Array.from({ length: 5 }, (_, i) => movie(100 + i, 500));
    const { fetchPage, calls } = pages(page1, page2);

    const first = await nextBatch(newSearch('mouse'), { fetchPage });
    expect(first.batch).toHaveLength(12);
    expect(first.batch[0].id).toBe(1);
    expect(first.batch.map((m) => m.id)).not.toContain(20);
    expect(calls).toEqual([1]);
    expect(hasMore(first.search)).toBe(true);

    const shownIds = first.batch.map((m) => m.id);
    const second = await nextBatch(first.search, { fetchPage, shownIds });
    // The 8 left from page one come first (still in vote order), then page
    // two, sorted on its own; the new film is no longer lost.
    expect(second.batch.slice(0, 8).map((m) => m.id)).toEqual([13, 14, 15, 16, 17, 18, 19, 20]);
    expect(second.batch.slice(8).map((m) => m.id)).toEqual([100, 101, 102, 103]);
    expect(calls).toEqual([1, 2]);

    const third = await nextBatch(second.search, { fetchPage, shownIds: [...shownIds, ...second.batch.map((m) => m.id)] });
    expect(third.batch.map((m) => m.id)).toEqual([104]);
    expect(hasMore(third.search)).toBe(false);
  });

  it('skips a film TMDb repeats on a later page', async () => {
    const { fetchPage } = pages([movie(1, 5)], [movie(1, 5), movie(2, 3)]);
    const first = await nextBatch(newSearch('x'), { fetchPage, size: 1 });
    const second = await nextBatch(first.search, { fetchPage, size: 1, shownIds: [1] });
    expect(second.batch.map((m) => m.id)).toEqual([2]);
  });

  it('returns an empty batch when nothing matches', async () => {
    const { fetchPage } = pages([]);
    const first = await nextBatch(newSearch('zzz'), { fetchPage });
    expect(first.batch).toEqual([]);
    expect(hasMore(first.search)).toBe(false);
  });

  it('adds streaming icons only to the batch it is given', async () => {
    const asked = [];
    const batch = [movie(1, 1), movie(2, 1)];
    await addStreamers(batch, async (id) => {
      asked.push(id);
      return id === 1 ? { flatrate: [{ provider_name: 'Netflix', logo_path: '/n.png' }] } : null;
    });
    expect(asked.sort()).toEqual([1, 2]);
    expect(batch[0].streamers.flatrate).toHaveLength(1);
    expect(batch[1].streamers).toBeNull();
  });
});
