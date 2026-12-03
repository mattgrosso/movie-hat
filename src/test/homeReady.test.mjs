// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  freshlyReady, awaitingAny, routeFromPushUrl, dismissReadyCard, HOME_READY_WINDOW_MS
} from '../utils/requestMovie.js';
import HomeReady from '../components/HomeReady.vue';

// Report of 2026-12-03: the "ready" notification opened the home screen,
// which said nothing about which movie had arrived.

const NOW = 1_800_000_000_000;
const ME = 'me@example.com';
const rows = {
  438631: { tmdbId: 438631, title: 'Dune', requestedBy: ME, status: 'added', importedAt: NOW - 60_000 },
  105: { tmdbId: 105, title: 'Back to the Future', requestedBy: ME, status: 'added', importedAt: NOW - HOME_READY_WINDOW_MS - 1 },
  603: { tmdbId: 603, title: 'The Matrix', requestedBy: 'someone@example.com', status: 'added', importedAt: NOW - 60_000 },
  680: { tmdbId: 680, title: 'Pulp Fiction', requestedBy: ME, status: 'added' },
  550: { tmdbId: 550, title: 'Fight Club', requestedBy: ME, status: 'exists' }
};

describe('freshlyReady', () => {
  beforeEach(() => localStorage.clear());

  it('is your own movies that landed in the last day', () => {
    expect(freshlyReady(rows, ME, { now: NOW }).map((r) => r.title)).toEqual(['Dune']);
  });

  it('drops one closed on this device, here or on the request screen', () => {
    dismissReadyCard(438631);
    expect(freshlyReady(rows, ME, { now: NOW })).toEqual([]);
  });

  it('is nothing without rows or an email', () => {
    expect(freshlyReady(null, ME)).toEqual([]);
    expect(freshlyReady(rows, null)).toEqual([]);
  });
});

describe('awaitingAny', () => {
  it('is true while one of yours is still on its way', () => {
    expect(awaitingAny(rows, ME)).toBe(true);
    expect(awaitingAny({ 438631: rows[438631] }, ME)).toBe(false);
  });
});

describe('routeFromPushUrl', () => {
  const origin = 'https://movie-hat.com';
  it('turns a notification URL into an app route', () => {
    expect(routeFromPushUrl('https://movie-hat.com/#/request?ready=438631', origin)).toBe('/request?ready=438631');
  });
  it('refuses another origin or a non-route', () => {
    expect(routeFromPushUrl('https://request.movie-hat.com/#/?ready=1', origin)).toBe(null);
    expect(routeFromPushUrl('https://movie-hat.com/', origin)).toBe(null);
    expect(routeFromPushUrl('not a url', 'nope')).toBe(null);
  });
});

describe('HomeReady card', () => {
  beforeEach(() => localStorage.clear());

  const mountCard = (requests) => mount(HomeReady, {
    props: { requests },
    global: { mocks: { $store: { state: { email: ME } } } }
  });

  it('says which movie is ready, and ✕ closes it for good', async () => {
    const fresh = { 438631: { ...rows[438631], importedAt: Date.now() - 60_000 } };
    const wrapper = mountCard(fresh);
    expect(wrapper.text()).toContain('Dune is ready to watch');
    expect(wrapper.find('.home-ready__plex').exists()).toBe(true);
    await wrapper.find('.home-ready__close').trigger('click');
    expect(wrapper.find('.home-ready').exists()).toBe(false);
    wrapper.unmount();
    expect(mountCard(fresh).find('.home-ready').exists()).toBe(false);
  });

  it('shows nothing before the requests are in', () => {
    expect(mountCard(null).find('.home-ready').exists()).toBe(false);
  });
});
