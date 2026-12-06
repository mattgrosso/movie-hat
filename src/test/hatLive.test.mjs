// @vitest-environment jsdom
//
// Report of 2026-12-05: Natalie drew a movie, and Matt's open Movie Hat still
// showed it in the hat. The current hat is now followed live; these pin that
// a change from someone else shows up, that the listener moves with the hat,
// and that it stops on sign-out.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';

// One fake socket per subscribed path; `push` plays a change from the server.
const sockets = [];
vi.mock('../store/hatLiveDb.js', () => ({
  subscribeToHat: (path, onData) => {
    const socket = { path, onData, open: true, push: (data) => socket.open && onData(data) };
    sockets.push(socket);
    return () => { socket.open = false; };
  }
}));
vi.mock('../store/db.js', () => ({
  dbGet: vi.fn(async () => null),
  dbPut: vi.fn(),
  dbPatch: vi.fn(),
  hatPath: (title, ...rest) => ['hats', title, ...rest].join('/'),
  resolveHatKey: vi.fn()
}));

const { default: store } = await import('../store/index.js');
const { createHatLive, liveHatPath } = await import('../assets/javascript/hatLive.js');

const openSockets = () => sockets.filter((s) => s.open);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  store.state.mirrorFeedKey = 'x'.repeat(16);
  store.commit('setAuthUser', null);
  store.commit('setHatLoaded', null);
  store.commit('setCurrentHat', { title: 'Natalie and Matt', hatKey: 'hat1' });
  await flush();
  sockets.length = 0;
});

describe('the current hat stays in sync live', () => {
  it("shows Natalie's draw the moment it lands, with Draw ready", async () => {
    store.commit('setAuthUser', { uid: 'u1', email: 'matt@example.com' });
    await flush();
    expect(openSockets().map((s) => s.path)).toEqual(['hats/Natalie and Matt/hat1']);

    openSockets()[0].push({ movies: { m1: { title: 'Heat' }, m2: { title: 'Alien' } } });
    expect(store.state.movieHat.map((m) => m.title)).toEqual(['Heat', 'Alien']);
    expect(store.getters.hatIsFresh).toBe(true);

    // Natalie draws Alien on her phone.
    openSockets()[0].push({
      movies: { m1: { title: 'Heat' } },
      history: { 'drawn-1': { title: 'Alien' } }
    });
    expect(store.state.movieHat.map((m) => m.title)).toEqual(['Heat']);
    expect(store.state.history.map((m) => m.title)).toEqual(['Alien']);
  });

  it('moves to the new hat on a switch, and ignores the old one', async () => {
    store.commit('setAuthUser', { uid: 'u1', email: 'matt@example.com' });
    await flush();
    const first = openSockets()[0];

    store.commit('setCurrentHat', { title: 'Family', hatKey: 'hat2' });
    await flush();
    expect(first.open).toBe(false);
    expect(openSockets().map((s) => s.path)).toEqual(['hats/Family/hat2']);

    // Draw waits for the new hat's first copy.
    expect(store.getters.hatIsFresh).toBe(false);
    openSockets()[0].push({ movies: { a: { title: 'Up' } } });
    expect(store.state.movieHat.map((m) => m.title)).toEqual(['Up']);
    expect(store.getters.hatIsFresh).toBe(true);
  });

  it('stops listening on sign-out', async () => {
    store.commit('setAuthUser', { uid: 'u1', email: 'matt@example.com' });
    await flush();
    store.commit('setAuthUser', null);
    await flush();
    expect(openSockets()).toEqual([]);
  });

  it('does not listen with no one signed in, or no hat', async () => {
    expect(openSockets()).toEqual([]);
    store.commit('setAuthUser', { uid: 'u1', email: 'matt@example.com' });
    store.commit('setCurrentHat', null);
    await flush();
    expect(openSockets()).toEqual([]);
  });

  it('a copy for a hat that is no longer current is dropped', async () => {
    store.commit('setAuthUser', { uid: 'u1', email: 'matt@example.com' });
    await flush();
    store.commit('setMovieHat', [{ title: 'Kept' }]);
    await store.dispatch('applyLiveHat', { target: { title: 'Old', hatKey: 'other' }, data: { movies: { z: { title: 'Wrong' } } } });
    await store.dispatch('applyLiveHat', { target: { title: 'Natalie and Matt', hatKey: 'hat1' }, data: null });
    expect(store.state.movieHat.map((m) => m.title)).toEqual(['Kept']);
  });
});

describe('createHatLive', () => {
  it('does not re-subscribe to the same hat, and survives a refused path', () => {
    const subscribe = vi.fn(() => () => {});
    const onError = vi.fn();
    const live = createHatLive({ subscribe, onHat: () => {}, onError });
    live.follow({ title: 'A', hatKey: 'k' });
    live.follow({ title: 'A', hatKey: 'k' });
    expect(subscribe).toHaveBeenCalledTimes(1);

    subscribe.mockImplementationOnce(() => { throw new Error('bad path'); });
    live.follow({ title: 'B.c', hatKey: 'k2' });
    expect(onError).toHaveBeenCalled();
    expect(liveHatPath({ title: 'A & B', hatKey: 'k' })).toBe('hats/A & B/k');
  });

  it('the home screen re-reads the hat when the app comes back', () => {
    const source = readFileSync('src/components/Hat.vue', 'utf8');
    expect(source).toMatch(/listenForForeground\(\(\) => \{\s*this\.\$store\.dispatch\('getHat', \{ reuseFresh: true \}\)/);
  });
});
