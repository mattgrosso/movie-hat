// Movie Hat's app icon, and every size of it.
//
//   node scripts/generate-icons.mjs
//
// A blue cinema ticket with a white top hat on it, on sage green: the app's
// button and ribbon colour ("Let's try the sage option", 2026-12-02, after
// five rounds of background colours; it began on the wall colour).
// Matt picked it on 2026-12-02 from two rounds of sketches ("Let's go with
// T1"), replacing the rabbit in a gold hat on a maroon badge he'd had for
// years ("mediocre").
//
// Everything is drawn from the one SVG below so the sizes cannot drift.
// Hand-editing anything in public/img/icons/ is how they do. After running
// this, redraw the launch images too (scripts/generate-launch-images.mjs),
// since they carry public/img/splash-icon.png.
import { writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { Resvg } from '@resvg/resvg-js';

const WALL = '#f3eee4';
const SAGE = '#b9cdb0';
const BLUE = '#3573b8';
const INK = '#1d1c1a';
const WHITE = '#fffdf9';

// A top hat in a 0..100 box.
const hat = (fill, band) => `
  <ellipse cx="50" cy="71" rx="37" ry="8.5" fill="${fill}"/>
  <path d="M30.5 70 L27 31 Q50 22 73 31 L69.5 70 Q50 76 30.5 70Z" fill="${fill}"/>
  <path d="M29.7 60 Q50 66.5 70.3 60 L69.5 70 Q50 76 30.5 70Z" fill="${band}"/>`;

/**
 * The ticket, tilted, in a 0..100 box. `cut` is the colour behind it (the
 * notches and the tear line are drawn in it). `scale` is how much of the box
 * the ticket fills: 1.12 for the ordinary icon; 0.84 for the maskable one,
 * where only the middle 80% is sure to survive the launcher's crop.
 */
const ticket = ({ scale, ticketFill, cut, hatFill, bandFill }) => `
  <g transform="rotate(-8 50 50) translate(${50 - 50 * scale} ${50 - 50 * scale}) scale(${scale})">
    <rect x="10" y="24" width="80" height="52" rx="5" fill="${ticketFill}"/>
    <circle cx="10" cy="50" r="6" fill="${cut}"/>
    <circle cx="90" cy="50" r="6" fill="${cut}"/>
    <path d="M70 28 V72" stroke="${cut}" stroke-width="1.6" stroke-dasharray="3 3"/>
    <g transform="translate(14 22) scale(0.56)">${hat(hatFill, bandFill)}</g>
  </g>`;

// `bg` is sage everywhere except the launch splash, whose picture sits on a
// wall-coloured page and so stays wall-coloured (no square around the ticket).
const appIcon = ({ scale = 1.12, bg = SAGE } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${bg}"/>
  ${ticket({ scale, ticketFill: BLUE, cut: bg, hatFill: WHITE, bandFill: INK })}
</svg>`;

// Safari's pinned tab wants one flat shape with no background: the ticket,
// with the hat left as a hole in it.
const pinnedTab = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <mask id="m"><rect width="100" height="100" fill="black"/>
    ${ticket({ scale: 1.12, ticketFill: 'white', cut: 'black', hatFill: 'black', bandFill: 'black' })}
  </mask>
  <rect width="100" height="100" fill="black" mask="url(#m)"/>
</svg>`;

const render = (svg, width) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();

const icons = 'public/img/icons';
const plain = {
  'android-chrome-192x192.png': 192,
  'android-chrome-512x512.png': 512,
  'apple-touch-icon.png': 180,
  'apple-touch-icon-60x60.png': 60,
  'apple-touch-icon-76x76.png': 76,
  'apple-touch-icon-120x120.png': 120,
  'apple-touch-icon-152x152.png': 152,
  'apple-touch-icon-180x180.png': 180,
  'favicon-16x16.png': 16,
  'favicon-32x32.png': 32,
  'msapplication-icon-144x144.png': 144,
  'mstile-150x150.png': 150
};
for (const [name, size] of Object.entries(plain)) writeFileSync(`${icons}/${name}`, render(appIcon(), size));
for (const size of [192, 512]) {
  writeFileSync(`${icons}/android-chrome-maskable-${size}x${size}.png`, render(appIcon({ scale: 0.84 }), size));
}
writeFileSync(`${icons}/safari-pinned-tab.svg`, pinnedTab);
writeFileSync(`${icons}/icon.svg`, appIcon());

// The launch splash's picture, and the loose favicons in public/.
writeFileSync('public/img/splash-icon.png', render(appIcon({ bg: WALL }), 360));
writeFileSync('public/favicon.png', render(appIcon(), 192));
execFileSync('magick', ['public/favicon.png', '-background', SAGE, '-flatten', '-quality', '92', 'public/favicon.jpg']);
for (const name of ['favicon.ico', 'favicon-2.ico']) {
  execFileSync('magick', [`${icons}/favicon-32x32.png`, `${icons}/favicon-16x16.png`, `public/${name}`]);
}
console.log('Icons drawn. Now redraw the launch images.');
