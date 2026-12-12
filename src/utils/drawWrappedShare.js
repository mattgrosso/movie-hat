// Draws the hat's Wrapped picture to a PNG (assets/javascript/wrappedShare.js
// has the layout and the why). Kept apart from Wrapped.vue so its tests can
// stand this in: jsdom has no canvas. Adapted from Cinema Roll's file.
import { layoutWrappedShare, font, signFont } from '../assets/javascript/wrappedShare.js';

const IMAGE_TIMEOUT_MS = 8000;
const MAT = 20;
const FRAME = 14;

// ?canvas=1 gives the canvas its own copy of the poster. The screen's <img>
// loads it without CORS, and a cached no-CORS copy reused for a crossOrigin
// load would taint the canvas so it could never be exported. TMDB sends real
// CORS headers, so this copy keeps the canvas exportable.
function loadImage (url) {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = setTimeout(() => resolve(null), IMAGE_TIMEOUT_MS);
    image.crossOrigin = 'anonymous';
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = url;
  });
}

const tmdb = (path) => `https://image.tmdb.org/t/p/w500${path}?canvas=1`;

// Draw `image` to fill the box, cropping the overflow (object-fit: cover).
function drawCover (ctx, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

// The app's own frame: black outside, white mat, the poster in the middle,
// hanging a little off the wall.
function drawFramedPoster (ctx, op, image) {
  const outer = MAT + FRAME;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 22;
  ctx.fillStyle = '#000';
  ctx.fillRect(op.x - outer, op.y - outer, op.width + outer * 2, op.height + outer * 2);
  ctx.restore();
  ctx.strokeStyle = '#3a3a3d';
  ctx.lineWidth = 2;
  ctx.strokeRect(op.x - outer - 1, op.y - outer - 1, op.width + outer * 2 + 2, op.height + outer * 2 + 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(op.x - MAT, op.y - MAT, op.width + MAT * 2, op.height + MAT * 2);

  if (image) {
    drawCover(ctx, image, op.x, op.y, op.width, op.height);
  } else {
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(op.x, op.y, op.width, op.height);
    ctx.font = font(700, 34);
    ctx.fillStyle = '#dddddd';
    ctx.textAlign = 'center';
    ctx.fillText(op.title, op.x + op.width / 2, op.y + op.height / 2 - 17, op.width - 32);
  }
}

export async function drawWrappedShare (stats, { hatName } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  // Load the faces before measuring, or the wrap is worked out in a fallback.
  if (document.fonts?.load) {
    await Promise.all([font(500, 42), font(700, 56), font(800, 64), signFont(132)]
      .map((spec) => document.fonts.load(spec).catch(() => null)));
  }
  const measure = (text, spec) => {
    ctx.font = spec;
    return ctx.measureText(text).width;
  };
  const layout = layoutWrappedShare(stats, { hatName, measure });
  canvas.width = layout.width;
  canvas.height = layout.height;

  const images = await Promise.all(layout.ops.map((op) =>
    (op.type === 'poster' && op.path ? loadImage(tmdb(op.path)) : null)));

  ctx.fillStyle = layout.colors.ground;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.textBaseline = 'top';

  layout.ops.forEach((op, index) => {
    if (op.type === 'poster') {
      drawFramedPoster(ctx, op, images[index]);
      return;
    }
    ctx.save();
    ctx.font = op.font;
    ctx.fillStyle = op.color;
    ctx.textAlign = 'center';
    if (op.glow) {
      ctx.shadowColor = 'rgba(127, 180, 236, 0.55)';
      ctx.shadowBlur = 40;
    }
    ctx.fillText(op.text, op.x, op.y);
    ctx.restore();
  });

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('could not export the picture');
  return blob;
}
