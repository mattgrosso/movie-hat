// @vitest-environment jsdom
// Wrapped's last screen: Share hands the picture to the share sheet, and a
// phone that can't share a file gets the picture to save instead.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

vi.mock('../utils/drawWrappedShare.js', () => ({
  drawWrappedShare: vi.fn(async () => new Blob(['png'], { type: 'image/png' }))
}));
vi.mock('@/utils/usage.js', () => ({ trackEvent: vi.fn() }));

const { default: Wrapped } = await import('../components/Wrapped.vue');
const { drawWrappedShare } = await import('../utils/drawWrappedShare.js');

const drawnIn2026 = { title: 'Heat', dateDrawn: Date.parse('2026-06-01T12:00:00Z'), timeStamp: Date.parse('2024-01-01T12:00:00Z'), addedBy: 'Carrie' };

const mountWrapped = (history = [drawnIn2026]) => mount(Wrapped, {
  global: {
    mocks: {
      $store: { state: { movieHatTitle: 'Family Hat', history, movieHat: [] }, dispatch: vi.fn() },
      $route: { query: { year: '2026' } },
      $router: { push: vi.fn() }
    }
  }
});

const shareButton = (wrapper) => wrapper.findAll('.wrapped__end-actions button').find((b) => b.text() === 'Share');

describe('Wrapped share', () => {
  const realShare = navigator.share;
  const realCanShare = navigator.canShare;

  beforeEach(() => {
    drawWrappedShare.mockClear();
    URL.createObjectURL = vi.fn(() => 'blob:picture');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    navigator.share = realShare;
    navigator.canShare = realCanShare;
  });

  it('hands the picture to the share sheet, named after the hat', async () => {
    navigator.share = vi.fn(async () => {});
    navigator.canShare = vi.fn(() => true);
    const wrapper = mountWrapped();
    await shareButton(wrapper).trigger('click');
    await flushPromises();

    expect(drawWrappedShare).toHaveBeenCalledWith(expect.objectContaining({ year: 2026, drawnCount: 1 }), { hatName: 'Family Hat' });
    const shared = navigator.share.mock.calls[0][0];
    expect(shared.files[0].name).toBe('family-hat-2026-wrapped.png');
    expect(shared.files[0].type).toBe('image/png');
    expect(wrapper.find('.wrapped__preview').exists()).toBe(false);
  });

  it('shows the picture to save when the phone cannot share a file', async () => {
    navigator.share = undefined;
    const wrapper = mountWrapped();
    await shareButton(wrapper).trigger('click');
    await flushPromises();

    const preview = wrapper.find('.wrapped__preview');
    expect(preview.exists()).toBe(true);
    expect(preview.find('img').attributes('src')).toBe('blob:picture');
    expect(preview.text()).toContain('Press and hold the picture to save it.');
  });

  it('offers no Share for a year with nothing drawn', () => {
    const wrapper = mountWrapped([]);
    expect(shareButton(wrapper)).toBeUndefined();
    expect(wrapper.text()).toContain('Back to the hat');
  });

  it('says so when the picture could not be made', async () => {
    navigator.share = vi.fn(async () => {});
    drawWrappedShare.mockRejectedValueOnce(new Error('no canvas'));
    const wrapper = mountWrapped();
    await shareButton(wrapper).trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain("Couldn't make the picture");
    expect(navigator.share).not.toHaveBeenCalled();
  });
});
