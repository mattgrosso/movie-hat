import { describe, expect, it } from 'vitest';
import { afterDraw, afterPutBack, hatWithAdded, putBackEntry, slimHatMovie } from '../assets/javascript/hatEntry.js';

const choice = {
  id: 949,
  title: 'Heat',
  poster_path: '/heat.jpg',
  backdrop_path: '/b.jpg',
  overview: 'A heist.',
  release_date: '1995-12-15',
  original_language: 'en',
  vote_average: 7.9,
  vote_count: 7000,
  popularity: 80,
  streamers: { flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg' }] }
};

describe('slimHatMovie', () => {
  it('drops what only the search screen uses, keeps what the apps show', () => {
    const slim = slimHatMovie({ ...choice, dbKey: '-k', addedBy: 'Matt', note: 'yes' });
    expect(slim).toEqual({
      id: 949,
      title: 'Heat',
      poster_path: '/heat.jpg',
      release_date: '1995-12-15',
      original_language: 'en',
      vote_average: 7.9,
      addedBy: 'Matt',
      note: 'yes'
    });
  });

  it('leaves the original alone', () => {
    slimHatMovie(choice);
    expect(choice.streamers).toBeDefined();
  });
});

describe('local hat updates', () => {
  it('adds the saved entry under its new key', () => {
    expect(hatWithAdded([{ dbKey: 'a' }], { id: 1 }, 'b')).toEqual([{ dbKey: 'a' }, { id: 1, dbKey: 'b' }]);
    expect(hatWithAdded(null, { id: 1 }, 'b')).toEqual([{ id: 1, dbKey: 'b' }]);
  });

  it('moves the drawn movie from the hat to history', () => {
    const next = afterDraw(
      { movies: [{ id: 1, dbKey: 'a' }, { id: 2, dbKey: 'b' }], history: [{ id: 0, dbKey: 'drawn-1' }] },
      { id: 1, dbKey: 'a' },
      'drawn-2',
      { id: 1, dateDrawn: 2 }
    );
    expect(next.movies).toEqual([{ id: 2, dbKey: 'b' }]);
    expect(next.history).toEqual([{ id: 0, dbKey: 'drawn-1' }, { id: 1, dateDrawn: 2, dbKey: 'drawn-2' }]);
  });
});

describe('putting a drawn movie back', () => {
  const record = { id: 949, title: 'Heat', poster_path: '/heat.jpg', addedBy: 'Matt', note: 'yes', timeStamp: 100, dateDrawn: 999, dbKey: 'drawn-999' };

  it('gives back the hat entry: adder, note and when it went in, but no draw', () => {
    const entry = putBackEntry(record);
    expect(entry).toEqual({ id: 949, title: 'Heat', poster_path: '/heat.jpg', addedBy: 'Matt', note: 'yes', timeStamp: 100 });
    expect(record.dateDrawn).toBe(999);
  });

  it('moves it from history into the hat', () => {
    const next = afterPutBack(
      { movies: [{ id: 1, dbKey: 'a' }], history: [record, { id: 2, dbKey: 'drawn-5' }] },
      'drawn-999', 'back-1', putBackEntry(record)
    );
    expect(next.history.map((m) => m.dbKey)).toEqual(['drawn-5']);
    expect(next.movies.map((m) => m.dbKey)).toEqual(['a', 'back-1']);
    expect(next.movies[1].dateDrawn).toBeUndefined();
  });
});
