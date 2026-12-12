// Share the hat's Wrapped as a picture (2026-12-12, a Workbench idea Matt
// took). A hat belongs to a family or a group of friends, so the natural last
// step of Wrapped is one picture for the group chat: the hat's name, the year,
// how many movies came out, whose picks won, and the longest wait with its
// poster, on Wrapped's own dark ground.
//
// Adapted from Cinema Roll's wrappedShare.js. Everything here is pure: wrapping
// and placement take a `measure(text, font)` so tests run without a canvas.
// utils/drawWrappedShare.js does the drawing; Wrapped.vue does the sharing.

// The size of a phone story: 9:16.
export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1920;

const PAD_X = 96;
const TEXT_WIDTH = SHARE_WIDTH - PAD_X * 2;
const FOOTER_BAND = 200;
const TOP_MIN = 110;

// Wrapped.vue's --w-* colours, so the picture is the screen you were on.
export const COLORS = {
  ground: '#131314',
  ink: '#f4f1ea',
  soft: '#a8a59d',
  neon: '#7fb4ec'
};

const TEXT_FAMILY = 'Figtree, -apple-system, system-ui, sans-serif';
const SIGN_FAMILY = 'Monoton, Figtree, system-ui, sans-serif';
export const font = (weight, size) => `${weight} ${size}px ${TEXT_FAMILY}`;
export const signFont = (size) => `400 ${size}px ${SIGN_FAMILY}`;

// Rows that are not a person: they never "win".
const NOT_A_PERSON = new Set(['No name', 'Everyone else']);

/**
 * Greedy word wrap to `maxWidth`. A single word wider than the line is broken
 * by characters rather than overflowing.
 */
export function wrapLines (text, maxWidth, measure, fontSpec) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  const pushLongWord = (word) => {
    let piece = '';
    for (const char of word) {
      if (piece && measure(piece + char, fontSpec) > maxWidth) {
        lines.push(piece);
        piece = char;
      } else {
        piece += char;
      }
    }
    return piece;
  };
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate, fontSpec) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = measure(word, fontSpec) > maxWidth ? pushLongWord(word) : word;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * "Carrie's picks got drawn most: 12." Ties name everyone tied (up to three).
 * Null when nobody named has a pick drawn.
 */
export function topPickerLine (pickers = []) {
  const people = pickers.filter((row) => row?.name && !NOT_A_PERSON.has(row.name));
  if (!people.length) return null;
  const top = people[0].count;
  const tied = people.filter((row) => row.count === top).slice(0, 3).map((row) => row.name);
  const names = tied.length === 1
    ? `${tied[0]}'s picks`
    : `${tied.slice(0, -1).join(', ')} and ${tied[tied.length - 1]}'s picks`;
  return `${names} got drawn most: ${top}.`;
}

export function waitLine (longestWait) {
  if (!longestWait?.movie) return null;
  const days = Number(longestWait.days) || 0;
  const title = longestWait.movie.title || 'One movie';
  return `${title} waited ${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'} to come out.`;
}

/** Only a year something was drawn in is worth a picture. */
export const canShareWrapped = (stats) => Boolean(stats?.drawnCount > 0);

export const shareFooter = () => 'Movie Hat · movie-hat.com';

/**
 * Where everything on the picture goes. Returns { width, height, colors, ops }
 * where each op is one of
 *   { type: 'text', text, x, y, font, color, size, glow? }  (y = top of line)
 *   { type: 'poster', path, title, x, y, width, height }     (the framed picture area)
 * The content block is centred in the space above the footer.
 */
export function layoutWrappedShare (stats, { hatName, measure } = {}) {
  const ops = [];
  let y = 0;
  const center = SHARE_WIDTH / 2;

  const addText = (text, spec, size, color, lineHeight, { maxWidth = TEXT_WIDTH, glow = false } = {}) => {
    const lines = wrapLines(text, maxWidth, measure, spec);
    const step = Math.round(size * lineHeight);
    lines.forEach((line, i) => {
      ops.push({ type: 'text', text: line, x: center, y: y + i * step, font: spec, color, size, ...(glow ? { glow: true } : {}) });
    });
    y += lines.length ? (lines.length - 1) * step + size : 0;
  };

  if (hatName) {
    addText(hatName, font(700, 48), 48, COLORS.soft, 1.25);
    y += 40;
  }
  addText('Wrapped', signFont(132), 132, COLORS.neon, 1.1, { glow: true });
  y += 24;
  addText(String(stats?.year ?? ''), font(800, 64), 64, COLORS.ink, 1.2);

  y += 90;
  const count = String(stats?.drawnCount ?? 0);
  addText(count, signFont(count.length > 3 ? 200 : 260), count.length > 3 ? 200 : 260, COLORS.neon, 1, { glow: true });
  y += 36;
  addText(stats?.drawnCount === 1 ? 'movie drawn from the hat' : 'movies drawn from the hat', font(700, 56), 56, COLORS.ink, 1.25);

  const picker = topPickerLine(stats?.pickers);
  if (picker) {
    y += 36;
    addText(picker, font(500, 42), 42, COLORS.soft, 1.35, { maxWidth: 860 });
  }

  const wait = waitLine(stats?.longestWait);
  if (wait) {
    y += 84;
    const width = 340;
    const height = Math.round(width * 1.5);
    ops.push({
      type: 'poster',
      path: stats.longestWait.movie.poster_path || null,
      title: stats.longestWait.movie.title || '',
      x: center - width / 2,
      y,
      width,
      height
    });
    y += height + 64;
    addText(wait, font(700, 46), 46, COLORS.ink, 1.35, { maxWidth: 860 });
  }

  const room = SHARE_HEIGHT - FOOTER_BAND;
  const shift = Math.max(TOP_MIN, Math.round((room - y) / 2));
  ops.forEach((op) => { op.y += shift; });

  ops.push({ type: 'text', text: shareFooter(), x: center, y: SHARE_HEIGHT - 120, font: font(700, 34), color: COLORS.soft, size: 34 });

  return { width: SHARE_WIDTH, height: SHARE_HEIGHT, colors: COLORS, ops };
}

// "our-movie-hat-2026-wrapped.png"
export function shareFileName (hatName, year) {
  const slug = String(hatName || 'movie-hat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'movie-hat';
  return `${slug}-${year}-wrapped.png`;
}
