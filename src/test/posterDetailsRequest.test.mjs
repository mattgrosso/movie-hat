// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createStore } from 'vuex';

// Matt, 2026-12-05: "What's was a little request link underneath each poster
// on the homepage? Let's move that into the details panel... add a link in
// there that says request from Cineplex."

vi.mock('../store/db.js', () => ({
  dbGet: vi.fn(async () => null),
  dbPut: vi.fn(async () => {})
}));

const { default: History } = await import('../components/History.vue');
const { default: RequestMovieButton } = await import('../components/RequestMovieButton.vue');

const movie = { dbKey: 'k1', id: 603, title: 'The Matrix', dateDrawn: 1, poster_path: null };

const storeWith = (mayRequest) => createStore({
  state: { email: 'me@example.com', history: [movie] },
  getters: { mayRequestMovies: () => mayRequest }
});

const mountWall = (requests) => {
  globalThis.fetch = vi.fn(async () => ({ json: async () => ({}) }));
  return mount(History, {
    props: { requests },
    global: {
      plugins: [storeWith(Boolean(requests))],
      directives: { lazy: {} },
      stubs: { WhereToWatch: true, RequestMovieButton: { template: '<button class="stub-request">Request</button>' } }
    }
  });
};

describe('the home page wall', () => {
  it('has no request link under the frames any more', () => {
    const wrapper = mountWall({});
    expect(wrapper.find('.stub-request').exists()).toBe(false);
  });

  it('puts the request in the details card, and a tap there keeps the card open', async () => {
    const wrapper = mountWall({});
    await wrapper.find('.poster').trigger('click');
    expect(wrapper.find('.poster-details-request .stub-request').exists()).toBe(true);

    await wrapper.find('.stub-request').trigger('click');
    expect(wrapper.find('.poster-details').exists()).toBe(true);

    // Anywhere else on the card still closes it.
    await wrapper.find('.poster-details-title').trigger('click');
    expect(wrapper.find('.poster-details').exists()).toBe(false);
  });

  it('shows no request section to someone who may not request', async () => {
    const wrapper = mountWall(null);
    await wrapper.find('.poster').trigger('click');
    expect(wrapper.find('.poster-details-request').exists()).toBe(false);
  });
});

describe('the request button in the card', () => {
  const mountButton = (initialRow) => mount(RequestMovieButton, {
    props: { movie, initialRow, idleLabel: 'Request from Cineplex', noVersions: true },
    global: { plugins: [storeWith(true)] }
  });

  it('says "Request from Cineplex" before anything is asked for, with no version picker', async () => {
    const wrapper = mountButton(null);
    await flushPromises();
    expect(wrapper.find('button').text()).toBe('Request from Cineplex');
    expect(wrapper.find('.request-movie__versions-link').exists()).toBe(false);
  });

  it('keeps the usual wording once there is a request', async () => {
    const wrapper = mountButton({ tmdbId: 603, status: 'pending', requestedBy: 'me@example.com', createdAt: 1 });
    await flushPromises();
    expect(wrapper.find('button').text()).not.toBe('Request from Cineplex');
    expect(wrapper.text()).toContain('Requested');
  });
});

// Matt's report, 2026-12-16: on the open Duo the card was a quarter of the
// screen wide and scrolled both ways. On a wide wall it now opens centred
// over a dimmed backdrop (the CSS shows the backdrop only from 576px), and a
// tap on the backdrop closes it.
describe('the details backdrop', () => {
  it('comes with the card and closes it when tapped', async () => {
    const wrapper = mountWall(null);
    expect(wrapper.find('.poster-details-backdrop').exists()).toBe(false);
    await wrapper.find('.poster').trigger('click');
    expect(wrapper.find('.poster-details').exists()).toBe(true);
    await wrapper.find('.poster-details-backdrop').trigger('click');
    expect(wrapper.find('.poster-details').exists()).toBe(false);
    expect(wrapper.find('.poster-details-backdrop').exists()).toBe(false);
  });
});
