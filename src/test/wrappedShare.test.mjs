// The Wrapped picture is what leaves the app: a wrong number or a line off
// the edge of it goes to the group chat. The layout is pure, so it is
// checked here with a fake ruler (every character 30px wide at 50px type,
// scaled to the font size).
import { describe, it, expect } from 'vitest';
import {
  layoutWrappedShare, wrapLines, topPickerLine, waitLine, canShareWrapped,
  shareFileName, SHARE_WIDTH, SHARE_HEIGHT
} from '../assets/javascript/wrappedShare.js';

const sizeOf = (spec) => Number(/(\d+)px/.exec(spec)[1]);
const measure = (text, spec) => String(text).length * sizeOf(spec) * 0.6;

const stats = (overrides = {}) => ({
  year: 2026,
  drawnCount: 42,
  pickers: [{ name: 'Carrie', count: 12 }, { name: 'Matt', count: 9 }],
  longestWait: { movie: { title: 'Heat', poster_path: '/heat.jpg' }, days: 1189 },
  ...overrides
});

const texts = (layout) => layout.ops.filter((op) => op.type === 'text').map((op) => op.text);

describe('topPickerLine', () => {
  it('names the person whose picks were drawn most', () => {
    expect(topPickerLine([{ name: 'Carrie', count: 12 }, { name: 'Matt', count: 9 }]))
      .toBe("Carrie's picks got drawn most: 12.");
  });

  it('names everyone tied at the top', () => {
    expect(topPickerLine([{ name: 'Carrie', count: 5 }, { name: 'Matt', count: 5 }, { name: 'Seth', count: 2 }]))
      .toBe("Carrie and Matt's picks got drawn most: 5.");
  });

  it('never crowns "No name" or "Everyone else"', () => {
    expect(topPickerLine([{ name: 'No name', count: 8 }, { name: 'Matt', count: 3 }]))
      .toBe("Matt's picks got drawn most: 3.");
    expect(topPickerLine([{ name: 'No name', count: 8 }])).toBeNull();
    expect(topPickerLine([])).toBeNull();
  });
});

describe('waitLine', () => {
  it('says the days with a thousands comma, and one day as a day', () => {
    expect(waitLine({ movie: { title: 'Heat' }, days: 1189 })).toBe('Heat waited 1,189 days to come out.');
    expect(waitLine({ movie: { title: 'Up' }, days: 1 })).toBe('Up waited 1 day to come out.');
    expect(waitLine(null)).toBeNull();
  });
});

describe('canShareWrapped', () => {
  it('only offers a picture for a year with a draw in it', () => {
    expect(canShareWrapped(stats())).toBe(true);
    expect(canShareWrapped(stats({ drawnCount: 0 }))).toBe(false);
    expect(canShareWrapped(null)).toBe(false);
  });
});

describe('wrapLines', () => {
  it('wraps on words and breaks a word too long for any line', () => {
    const spec = '700 50px Figtree';
    expect(wrapLines('one two three', 240, measure, spec)).toEqual(['one two', 'three']);
    const broken = wrapLines('x'.repeat(20), 300, measure, spec);
    expect(broken.length).toBeGreaterThan(1);
    broken.forEach((line) => expect(measure(line, spec)).toBeLessThanOrEqual(300));
  });
});

describe('layoutWrappedShare', () => {
  it('carries the hat, the year, the count, the top picker and the wait', () => {
    const layout = layoutWrappedShare(stats(), { hatName: 'Grosso Family', measure });
    const words = texts(layout).join(' ');
    expect(layout.width).toBe(SHARE_WIDTH);
    expect(layout.height).toBe(SHARE_HEIGHT);
    expect(words).toContain('Grosso Family');
    expect(words).toContain('Wrapped');
    expect(words).toContain('2026');
    expect(texts(layout)).toContain('42');
    expect(words).toContain('movies drawn from the hat');
    expect(words).toContain("Carrie's picks got drawn most: 12.");
    expect(words).toContain('1,189 days');
    expect(words).toContain('Movie Hat');
    const poster = layout.ops.find((op) => op.type === 'poster');
    expect(poster).toMatchObject({ path: '/heat.jpg', title: 'Heat' });
  });

  it('says "movie" for a single draw', () => {
    const layout = layoutWrappedShare(stats({ drawnCount: 1 }), { measure });
    expect(texts(layout)).toContain('movie drawn from the hat');
  });

  it('leaves out the picker and the poster when there is nothing to say', () => {
    const layout = layoutWrappedShare(stats({ pickers: [], longestWait: null }), { hatName: 'Hat', measure });
    expect(layout.ops.some((op) => op.type === 'poster')).toBe(false);
    expect(texts(layout).join(' ')).not.toContain('got drawn most');
  });

  it('keeps everything on the picture, even with a long hat name and title', () => {
    const layout = layoutWrappedShare(stats({
      longestWait: { movie: { title: 'Everything Everywhere All at Once: The Extended Cut', poster_path: '/e.jpg' }, days: 2400 },
      pickers: [{ name: 'Somebody With A Very Long Name Indeed', count: 30 }]
    }), { hatName: 'The Saturday Night Movie Club and Assorted Cousins', measure });

    layout.ops.forEach((op) => {
      if (op.type === 'text') {
        const width = measure(op.text, op.font);
        expect(op.x - width / 2).toBeGreaterThanOrEqual(0);
        expect(op.x + width / 2).toBeLessThanOrEqual(SHARE_WIDTH);
        expect(op.y).toBeGreaterThanOrEqual(0);
        expect(op.y + op.size).toBeLessThanOrEqual(SHARE_HEIGHT);
      } else {
        // The frame and mat sit 34px outside the picture.
        expect(op.x - 34).toBeGreaterThanOrEqual(0);
        expect(op.y - 34).toBeGreaterThanOrEqual(0);
        expect(op.y + op.height + 34).toBeLessThanOrEqual(SHARE_HEIGHT - 160);
      }
    });
  });

  it('keeps the content clear of the footer line', () => {
    const layout = layoutWrappedShare(stats(), { hatName: 'Hat', measure });
    const footer = layout.ops[layout.ops.length - 1];
    const rest = layout.ops.slice(0, -1);
    const bottom = Math.max(...rest.map((op) => op.y + (op.type === 'poster' ? op.height : op.size)));
    expect(bottom).toBeLessThan(footer.y);
  });
});

describe('shareFileName', () => {
  it('names the file after the hat and the year', () => {
    expect(shareFileName('Grosso Family!', 2026)).toBe('grosso-family-2026-wrapped.png');
    expect(shareFileName('', 2026)).toBe('movie-hat-2026-wrapped.png');
  });
});

