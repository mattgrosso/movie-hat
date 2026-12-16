import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '../components/History.vue'), 'utf8');

// Report -P1gchJKgU6aoUrymFOb: "The new streaming providers and the
// information panel are all at an angle. It's like there's some overlap in
// their class with the count, like the band on the top left corner of the
// posters." He had it exactly right.
//
// The corner band ("(599th drawn)") was styled as a bare `span` inside the
// poster `a`. Descendant combinators do not care WHICH anchor, so when
// WhereToWatch — which renders its own <a> wrapping <span class="service"> —
// was added to the details panel inside the same <li>, every provider logo
// was absolutely positioned and rotated -45deg into a black diagonal sliver.
//
// A source-level guard because the bug is in the SELECTOR's reach, which is
// exactly what a mounted-component test of either component would miss.
describe('the draw-count band stays keyed to itself', () => {
  const styleBlock = source.slice(source.indexOf('<style'));

  it('styles the band by class, never as a bare span', () => {
    expect(styleBlock).toContain('.draw-band {');
    // A bare `span {` rule anywhere in this file would catch WhereToWatch's
    // spans again the moment anything else in a card links out.
    expect(styleBlock).not.toMatch(/^\s*span\s*\{/m);
  });

  it('puts that class on the band in the template, with the rotation', () => {
    const template = source.slice(0, source.indexOf('<script'));
    expect(template).toMatch(/<span class="draw-band[^"]*">\{\{drawRank\(movie\)\}\} drawn<\/span>/);

    const band = styleBlock.slice(styleBlock.indexOf('.draw-band {'));
    expect(band.slice(0, band.indexOf('}'))).toContain('rotate(-45deg)');
  });
});

// Matt, 2026-09-17: "I don't like how all of these new dibs have the black
// frame. Only the poster should be framed."
//
// Same defect as the rotated band, different properties: the frame rule was
// a plain descendant (`li a`), so WhereToWatch's provider link -- an anchor
// inside the same card -- got `border: 12px solid black` and rendered as a
// second box inside the details panel. The child combinator is what keeps
// the frame on the poster and nothing else.
describe('only the poster carries the frame', () => {
  const styleBlock = source.slice(source.indexOf('<style'));

  it('frames the poster by child combinator, not any descendant anchor', () => {
    expect(styleBlock).toContain('.poster-frame > .poster {');
    // A bare `a {` rule at card level would reach the streaming link again.
    expect(styleBlock).not.toMatch(/^\s{6}a\s*\{/m);
  });

  it('does not give the details panel a frame of its own', () => {
    const panel = styleBlock.slice(styleBlock.indexOf('.poster-details {'));
    const body = panel.slice(0, panel.indexOf('.poster-details-title'));
    expect(body).not.toContain('solid var(--mh-frame)');
  });
});

// Matt, 2026-10-01: the details used to unfold as a box below the poster;
// they now sit over it, inside the white mat, so opening one never moves
// the grid.
describe('poster details are an overlay', () => {
  const styleBlock = source.slice(source.indexOf('<style'));
  const panel = styleBlock.slice(styleBlock.indexOf('.poster-details {'));
  const body = panel.slice(0, panel.indexOf('.poster-details-title'));

  it('is laid over the poster, inside the mat', () => {
    expect(body).toContain('position: absolute;');
    expect(body).toContain('inset: 24px;');
    expect(body).toContain('overflow-y: auto;');
  });

  it('sits beside the poster, not inside it', () => {
    const template = source.slice(0, source.indexOf('</template>\n\n<script>'));
    const poster = template.slice(template.indexOf('class="poster"'), template.indexOf('<Transition'));
    expect(poster).not.toContain('poster-details');
    expect(template).toContain('@click="closeDetailsUnlessLink"');
  });
});

// Matt, 2026-10-03: a tap on the poster opens its details (no more "i"),
// and the Google search moves inside them.
describe('the poster itself opens the details', () => {
  const template = source.slice(0, source.indexOf('</template>\n\n<script>'));
  const poster = template.slice(template.indexOf('class="poster"'), template.indexOf('<Transition'));
  // The backdrop's Transition comes first now, so end at the card's own.
  const cardStart = template.indexOf('class="poster-details"');
  const overlay = template.slice(cardStart, template.indexOf('</Transition>', cardStart));

  it('toggles the overlay on a tap, with no separate info button', () => {
    expect(poster).toContain('@click="toggleDetails(movie)"');
    expect(poster).not.toContain('google.com');
    expect(template).not.toContain('poster-info');
  });

  it('carries the Google search inside the overlay, in a new tab', () => {
    expect(overlay).toContain('class="poster-details-google"');
    expect(overlay).toContain('target="_blank"');
    expect(source).toContain('https://www.google.com/search?q=');
  });
});
