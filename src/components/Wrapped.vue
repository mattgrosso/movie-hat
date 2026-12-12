<template>
  <!-- A year in the hat, as a full-screen takeover (Matt, 2026-12-02: "it
       should be a full screen takeover when you click on it"). It covers the
       whole app, lights off, and plays one thing per screen: swipe, scroll,
       arrow keys or the button at the bottom move on. The X or the last
       screen's button go back to the hat. -->
  <div
    ref="stage"
    class="wrapped"
    role="dialog"
    aria-modal="true"
    :aria-label="`${movieHatTitle || 'Movie Hat'} Wrapped ${stats.year}`"
    tabindex="-1"
    @keydown="onKey"
    @scroll.passive="onScroll"
  >
    <div class="wrapped__progress" aria-hidden="true">
      <span v-for="(slide, index) in slides" :key="slide" :class="{ 'is-done': index <= current }"></span>
    </div>
    <button type="button" class="wrapped__close" aria-label="Close" @click="leave">
      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8z"/>
      </svg>
    </button>

    <section class="wrapped__slide" data-slide="title" :class="{ 'is-in': seen.title }">
      <div class="wrapped__body">
        <p class="wrapped__hat rise">{{ movieHatTitle }}</p>
        <h2 class="wrapped__word">Wrapped</h2>
        <p class="wrapped__year rise rise-2">{{ stats.year }}</p>
      </div>
    </section>

    <section v-if="!stats.hasData" class="wrapped__slide" data-slide="empty" :class="{ 'is-in': seen.empty }">
      <div class="wrapped__body">
        <p class="wrapped__lead rise">Nothing went in or came out of this hat in {{ stats.year }}.</p>
        <p class="wrapped__small rise rise-2">Add a few movies and there'll be more to show next year.</p>
      </div>
    </section>

    <template v-else>
      <section class="wrapped__slide" data-slide="count" :class="{ 'is-in': seen.count }">
        <div class="wrapped__body">
          <p class="wrapped__number">{{ shownCount }}</p>
          <p class="wrapped__lead rise">
            {{ stats.drawnCount === 1 ? 'movie drawn from the hat' : 'movies drawn from the hat' }}
          </p>
          <p class="wrapped__small rise rise-2">
            {{ stats.addedCount }} went in. {{ stats.stillWaiting }} still waiting.
          </p>
        </div>
      </section>

      <section v-if="stats.pickers.length" class="wrapped__slide" data-slide="pickers" :class="{ 'is-in': seen.pickers }">
        <div class="wrapped__body">
          <h3 class="wrapped__heading rise">Whose picks got drawn</h3>
          <ul class="wrapped__leaderboard">
            <li v-for="(person, index) in stats.pickers" :key="person.name" :style="`--i: ${index}`">
              <span class="name">{{ person.name }}</span>
              <span class="track"><span class="bar" :style="`width: ${barWidth(person.count)}%`"></span></span>
              <span class="count">{{ person.count }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section v-if="stats.busiestMonth" class="wrapped__slide" data-slide="months" :class="{ 'is-in': seen.months }">
        <div class="wrapped__body">
          <h3 class="wrapped__heading rise">Movie nights by month</h3>
          <ul class="wrapped__months">
            <li v-for="(count, index) in stats.byMonth" :key="index" :style="`--i: ${index}`">
              <span class="column" :class="{ 'is-top': count && count === stats.busiestMonth.count }" :style="`height: ${monthHeight(count)}%`"></span>
              <span class="month-label">{{ monthLetter(index) }}</span>
            </li>
          </ul>
          <p class="wrapped__small rise rise-3">
            {{ stats.busiestMonth.name }} was the busiest, with {{ stats.busiestMonth.count }}.
          </p>
        </div>
      </section>

      <section v-if="stats.longestWait" class="wrapped__slide" data-slide="wait" :class="{ 'is-in': seen.wait }">
        <div class="wrapped__body">
          <h3 class="wrapped__heading rise">The longest wait</h3>
          <div v-if="stats.longestWait.movie.poster_path" class="wrapped__poster">
            <img
              :src="`https://image.tmdb.org/t/p/w342${stats.longestWait.movie.poster_path}`"
              :alt="`${stats.longestWait.movie.title} poster`"
            />
          </div>
          <p class="wrapped__lead rise rise-2">
            <strong>{{ stats.longestWait.movie.title }}</strong> sat in the hat for
            {{ stats.longestWait.days.toLocaleString() }} days.
          </p>
          <p v-if="stats.averageWaitDays !== null" class="wrapped__small rise rise-3">
            The average wait was {{ stats.averageWaitDays.toLocaleString() }} days.
          </p>
        </div>
      </section>

      <section v-if="stats.oldestFilm || stats.newestFilm" class="wrapped__slide" data-slide="years" :class="{ 'is-in': seen.years }">
        <div class="wrapped__body">
          <h3 class="wrapped__heading rise">Oldest and newest</h3>
          <div class="wrapped__pair">
            <div v-if="stats.oldestFilm" class="rise rise-2">
              <p class="wrapped__pair-year">{{ releaseYear(stats.oldestFilm) }}</p>
              <p class="wrapped__pair-title">{{ stats.oldestFilm.title }}</p>
            </div>
            <div v-if="stats.newestFilm && stats.newestFilm !== stats.oldestFilm" class="rise rise-3">
              <p class="wrapped__pair-year">{{ releaseYear(stats.newestFilm) }}</p>
              <p class="wrapped__pair-title">{{ stats.newestFilm.title }}</p>
            </div>
          </div>
          <p v-if="stats.averageReleaseYear" class="wrapped__small rise rise-4">
            The average film you drew came out in {{ stats.averageReleaseYear }}.
          </p>
        </div>
      </section>

      <section v-if="stats.longestWaiting" class="wrapped__slide" data-slide="waiting" :class="{ 'is-in': seen.waiting }">
        <div class="wrapped__body">
          <h3 class="wrapped__heading rise">Still waiting</h3>
          <div v-if="stats.longestWaiting.poster_path" class="wrapped__poster">
            <img
              :src="`https://image.tmdb.org/t/p/w342${stats.longestWaiting.poster_path}`"
              :alt="`${stats.longestWaiting.title} poster`"
            />
          </div>
          <p class="wrapped__lead rise rise-2">
            <strong>{{ stats.longestWaiting.title }}</strong> has been in the hat since
            {{ addedOn(stats.longestWaiting) }}.
          </p>
          <p v-if="stats.notes" class="wrapped__small rise rise-3">
            {{ stats.notes }} of this year's draws came with a note.
          </p>
        </div>
      </section>
    </template>

    <section class="wrapped__slide" data-slide="end" :class="{ 'is-in': seen.end }">
      <div class="wrapped__body">
        <p class="wrapped__lead rise">That was {{ stats.year }}.</p>
        <!-- Share the year as one picture (wrappedShare.js lays it out). It
             is drawn as this screen comes up, so a tap can open the share
             sheet straight away, which iOS insists on; a phone that can't
             share a file gets the picture to press and save. -->
        <div class="wrapped__end-actions rise rise-2">
          <button
            v-if="shareable"
            type="button"
            class="wrapped__done"
            :disabled="shareBusy"
            @click="shareWrapped"
          >{{ shareBusy ? 'Making the picture…' : 'Share' }}</button>
          <button
            type="button"
            class="wrapped__done"
            :class="{ 'wrapped__done--quiet': shareable }"
            @click="leave"
          >Back to the hat</button>
        </div>
        <p v-if="shareError" class="wrapped__small" role="status">{{ shareError }}</p>
      </div>
    </section>

    <div v-if="preview" class="wrapped__preview" role="dialog" aria-label="Save the picture" @click.stop>
      <img :src="preview.url" :alt="`${movieHatTitle || 'Movie Hat'} Wrapped ${stats.year} as a picture`" class="wrapped__preview-image">
      <p class="wrapped__small">Press and hold the picture to save it.</p>
      <div class="wrapped__end-actions">
        <button v-if="canShareSheet" type="button" class="wrapped__done" @click="sharePreview">Share</button>
        <button type="button" class="wrapped__done wrapped__done--quiet" @click="closePreview">Done</button>
      </div>
    </div>

    <button
      v-if="current < slides.length - 1"
      type="button"
      class="wrapped__next"
      data-pin-bottom
      aria-label="Next"
      @click="go(current + 1)"
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path fill-rule="evenodd" d="M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708"/>
      </svg>
    </button>
  </div>
</template>

<script>
import { wrappedStats, wrappedYear, MONTHS } from '../assets/javascript/wrapped.js';
import { canShareWrapped, shareFileName } from '../assets/javascript/wrappedShare.js';
import { drawWrappedShare } from '../utils/drawWrappedShare.js';
import { trackEvent } from '@/utils/usage.js';

// All of it is computed from data the app already has (see
// assets/javascript/wrapped.js): nothing new is stored, and the page works
// offline off whatever the hat last loaded.
export default {
  data () {
    return {
      // Which screens have been looked at: each one plays its entrance the
      // first time it comes into view and then stays put.
      seen: {},
      current: 0,
      slides: [],
      shownCount: 0,
      observer: null,
      // The picture: { key, blob, promise } for the hat and year it shows.
      built: null,
      shareBusy: false,
      shareError: null,
      preview: null
    };
  },
  computed: {
    movieHatTitle () {
      return this.$store.state.movieHatTitle;
    },
    stats () {
      // ?year=2025 to look back further than the season default.
      const requested = Number(this.$route?.query?.year);
      const year = Number.isFinite(requested) && requested > 2000 ? requested : wrappedYear();

      return wrappedStats(this.$store.state.history || [], this.$store.state.movieHat || [], year);
    },
    topCount () {
      return Math.max(1, ...this.stats.pickers.map((person) => person.count));
    },
    busiestCount () {
      return this.stats.busiestMonth?.count || 1;
    },
    shareable () {
      return canShareWrapped(this.stats);
    },
    canShareSheet () {
      return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    },
    pictureKey () {
      return `${this.movieHatTitle}|${this.stats.year}|${this.stats.drawnCount}`;
    }
  },
  watch: {
    // The hat can arrive after the screen does (a deep link or a refresh),
    // and the screens that exist depend on what is in it.
    stats () {
      this.$nextTick(this.watchSlides);
    },
    'seen.count' (isSeen) {
      if (isSeen) this.countUp();
    },
    // Draw the picture as the last screen comes up, so Share is instant.
    'seen.end' (isSeen) {
      if (isSeen && this.shareable) this.picture().catch(() => { /* a tap retries */ });
    }
  },
  mounted () {
    // Deep-linked or refreshed: the hat may not be loaded yet.
    if (!this.$store.state.history) {
      this.$store.dispatch('getHat');
    }

    // The app underneath must not scroll while this is up.
    document.documentElement.classList.add('wrapped-open');
    this.watchSlides();
    this.$refs.stage?.focus({ preventScroll: true });
  },
  unmounted () {
    document.documentElement.classList.remove('wrapped-open');
    this.observer?.disconnect();
    this.closePreview();
  },
  methods: {
    slideEls () {
      return Array.from(this.$refs.stage?.querySelectorAll('.wrapped__slide') || []);
    },
    watchSlides () {
      const els = this.slideEls();
      this.slides = els.map((el) => el.dataset.slide);
      this.observer?.disconnect();

      // No observer (an old browser, a test): show everything, still.
      if (typeof IntersectionObserver === 'undefined') {
        this.slides.forEach((name) => { this.seen[name] = true; });
        return;
      }

      this.observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) this.seen[entry.target.dataset.slide] = true;
        });
      }, { root: this.$refs.stage, threshold: 0.55 });
      els.forEach((el) => this.observer.observe(el));
    },
    onScroll () {
      const stage = this.$refs.stage;
      if (!stage || !stage.clientHeight) return;
      this.current = Math.min(this.slides.length - 1, Math.round(stage.scrollTop / stage.clientHeight));
    },
    go (index) {
      const stage = this.$refs.stage;
      const target = Math.max(0, Math.min(this.slides.length - 1, index));
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      stage?.scrollTo({ top: target * stage.clientHeight, behavior: reduced ? 'auto' : 'smooth' });
    },
    onKey (event) {
      if (this.preview) {
        if (event.key === 'Escape') this.closePreview();
        return;
      }
      if (event.key === 'Escape') this.leave();
      else if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault();
        this.go(this.current + 1);
      } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key)) {
        event.preventDefault();
        this.go(this.current - 1);
      }
    },
    leave () {
      this.$router.push('/');
    },
    // ---- Share the year as a picture ----
    picture () {
      const key = this.pictureKey;
      if (this.built?.key === key) return this.built.promise;
      const entry = { key, blob: null, promise: null };
      entry.promise = drawWrappedShare(this.stats, { hatName: this.movieHatTitle })
        .then((blob) => { entry.blob = blob; return blob; })
        .catch((error) => {
          if (this.built === entry) this.built = null;
          throw error;
        });
      this.built = entry;
      return entry.promise;
    },
    async shareWrapped () {
      if (this.shareBusy || !this.shareable) return;
      trackEvent('wrapped-share');
      this.shareError = null;
      // Ready already: share inside the tap, which iOS insists on.
      let blob = this.built?.key === this.pictureKey ? this.built.blob : null;
      if (!blob) {
        this.shareBusy = true;
        try {
          blob = await this.picture();
        } catch (error) {
          console.warn('Wrapped picture failed:', error);
          this.shareError = "Couldn't make the picture. Try again in a moment.";
          return;
        } finally {
          this.shareBusy = false;
        }
      }
      const file = new File([blob], shareFileName(this.movieHatTitle, this.stats.year), { type: 'image/png' });
      if (!(await this.tryShare(file))) this.openPreview(file);
    },
    // true when the share sheet took it (or was dismissed), false when the
    // device can't share a file or refused outside the tap.
    async tryShare (file) {
      if (!this.canShareSheet) return false;
      if (navigator.canShare && !navigator.canShare({ files: [file] })) return false;
      try {
        await navigator.share({ files: [file], title: `${this.movieHatTitle || 'Movie Hat'} Wrapped ${this.stats.year}` });
        return true;
      } catch (error) {
        if (error?.name === 'AbortError') return true;
        if (error?.name !== 'NotAllowedError') console.warn('Wrapped share failed:', error);
        return false;
      }
    },
    openPreview (file) {
      this.closePreview();
      this.preview = { file, url: URL.createObjectURL(file) };
    },
    async sharePreview () {
      if (this.preview && await this.tryShare(this.preview.file)) this.closePreview();
    },
    closePreview () {
      if (this.preview?.url) URL.revokeObjectURL(this.preview.url);
      this.preview = null;
    },
    // The big number counts up to itself: a second, eased, and not at all
    // for anyone who has asked for less motion.
    countUp () {
      const total = this.stats.drawnCount;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced || total < 2 || typeof requestAnimationFrame === 'undefined') {
        this.shownCount = total;
        return;
      }
      const started = performance.now();
      const length = 1100;
      const tick = (now) => {
        const t = Math.min(1, (now - started) / length);
        this.shownCount = Math.round(total * (1 - Math.pow(1 - t, 3)));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    barWidth (count) {
      return Math.max(6, Math.round((count / this.topCount) * 100));
    },
    monthHeight (count) {
      return count ? Math.max(8, Math.round((count / this.busiestCount) * 100)) : 2;
    },
    monthLetter (index) {
      return MONTHS[index].slice(0, 1);
    },
    releaseYear (movie) {
      return String(movie?.release_date || '').slice(0, 4) || '—';
    },
    addedOn (movie) {
      if (!movie?.timeStamp) return 'a while back';
      const date = new Date(movie.timeStamp);
      return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
    }
  }
};
</script>

<style lang="scss">
// The page underneath holds still while Wrapped is up.
html.wrapped-open,
html.wrapped-open body {
  overflow: hidden;
}

.wrapped {
  --w-ground: #131314;
  --w-ink: #f4f1ea;
  --w-soft: #a8a59d;
  --w-neon: #7fb4ec;

  background: var(--w-ground);
  color: var(--w-ink);
  inset: 0;
  outline: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  position: fixed;
  scroll-snap-type: y mandatory;
  z-index: 2000;

  // One line of dashes across the top, one per screen, filling as you go.
  .wrapped__progress {
    display: flex;
    gap: 4px;
    left: 0;
    padding: calc(var(--safe-top, 0px) + 10px) 16px 0;
    position: fixed;
    right: 0;
    top: 0;
    z-index: 2;

    span {
      background: rgba(255, 255, 255, 0.22);
      border-radius: 2px;
      flex: 1;
      height: 3px;
      transition: background 0.25s ease;

      &.is-done {
        background: var(--w-ink);
      }
    }
  }

  .wrapped__close,
  .wrapped__next {
    align-items: center;
    background: none;
    border: 0;
    color: var(--w-ink);
    display: flex;
    height: 48px;
    justify-content: center;
    padding: 0;
    position: fixed;
    width: 48px;
    z-index: 2;
  }

  .wrapped__close {
    right: 6px;
    top: calc(var(--safe-top, 0px) + 18px);
  }

  .wrapped__next {
    animation: wrapped-nudge 1.8s ease-in-out 1.6s infinite;
    bottom: calc(var(--safe-bottom, 0px) + 10px);
    color: var(--w-soft);
    left: 50%;
    margin-left: -24px;
  }

  .wrapped__slide {
    align-items: center;
    display: flex;
    justify-content: center;
    // dvh so the phone's own bars are never counted as room to draw in.
    min-height: 100vh;
    min-height: 100dvh;
    padding: calc(var(--safe-top, 0px) + 76px) 24px calc(var(--safe-bottom, 0px) + 72px);
    scroll-snap-align: start;
    scroll-snap-stop: always;
  }

  // One column at every width: a phone fills it, an iPad or a desktop gets
  // the same column in the middle of the dark.
  .wrapped__body {
    align-items: center;
    display: flex;
    flex-direction: column;
    max-width: 520px;
    text-align: center;
    width: 100%;
  }

  p,
  h2,
  h3 {
    margin: 0;
  }

  .wrapped__hat {
    color: var(--w-soft);
    font-size: 1rem;
    font-weight: 700;
  }

  .wrapped__word {
    color: var(--w-neon);
    font-family: "Monoton", cursive;
    font-size: clamp(2.6rem, 14.5vw, 5.5rem);
    font-weight: 400;
    line-height: 1.2;
    opacity: 0.12;
  }

  .wrapped__year {
    font-size: clamp(1.4rem, 6vw, 2rem);
    font-weight: 800;
    letter-spacing: 0.3em;
    margin-right: -0.3em;
  }

  .wrapped__number {
    color: var(--w-neon);
    font-family: "Monoton", cursive;
    font-size: clamp(6rem, 38vw, 12rem);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    text-shadow: 0 0 34px rgba(127, 180, 236, 0.45);
  }

  .wrapped__heading {
    color: var(--w-soft);
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 28px;
  }

  .wrapped__lead {
    font-size: clamp(1.35rem, 5.6vw, 1.8rem);
    font-weight: 700;
    line-height: 1.3;
    text-wrap: balance;

    strong {
      color: var(--w-neon);
      font-weight: 800;
    }
  }

  .wrapped__small {
    color: var(--w-soft);
    font-size: 1rem;
    font-weight: 500;
    margin-top: 14px;
    text-wrap: balance;
  }

  // The app's own frame, the one bright thing on the dark.
  .wrapped__poster {
    background: #fff;
    border: 8px solid #000;
    margin-bottom: 26px;
    opacity: 0;
    outline: 1px solid #3a3a3d;
    padding: 12px;
    transform: translateY(-30px) rotate(-5deg) scale(0.7);
    width: min(58vw, 30vh, 240px);

    img {
      display: block;
      width: 100%;
    }
  }

  .wrapped__leaderboard {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;

    li {
      align-items: center;
      column-gap: 12px;
      display: grid;
      grid-template-columns: minmax(0, 7.5rem) 1fr 2ch;
      margin-bottom: 16px;
      text-align: left;
    }

    .name {
      font-size: 1rem;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .track {
      display: block;
    }

    .bar {
      background: var(--w-neon);
      border-radius: 3px;
      display: block;
      height: 20px;
      transform: scaleX(0);
      transform-origin: left center;
    }

    li:first-child .bar {
      background: var(--w-ink);
    }

    .count {
      font-size: 1rem;
      font-variant-numeric: tabular-nums;
      font-weight: 800;
      opacity: 0;
      text-align: right;
    }
  }

  .wrapped__months {
    align-items: flex-end;
    column-gap: 5px;
    display: flex;
    height: min(34vh, 220px);
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;

    li {
      align-items: center;
      display: flex;
      flex: 1;
      flex-direction: column;
      height: 100%;
      justify-content: flex-end;
    }

    .column {
      background: rgba(255, 255, 255, 0.3);
      border-radius: 3px 3px 0 0;
      display: block;
      transform: scaleY(0);
      transform-origin: center bottom;
      width: 100%;

      &.is-top {
        background: var(--w-neon);
      }
    }

    .month-label {
      color: var(--w-soft);
      font-size: 0.8rem;
      font-weight: 700;
      margin-top: 6px;
    }
  }

  .wrapped__pair {
    display: flex;
    flex-direction: column;
    gap: 28px;
    width: 100%;
  }

  .wrapped__pair-year {
    color: var(--w-neon);
    font-family: "Monoton", cursive;
    font-size: clamp(2.6rem, 13vw, 4rem);
    line-height: 1.1;
  }

  .wrapped__pair-title {
    font-size: 1.2rem;
    font-weight: 700;
    text-wrap: balance;
  }

  .wrapped__end-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    justify-content: center;
    margin-top: 28px;
  }

  .wrapped__done {
    background: var(--w-neon);
    border: 0;
    border-radius: 8px;
    color: var(--w-ground);
    font-size: 1.05rem;
    font-weight: 800;
    padding: 12px 26px;

    &:disabled {
      opacity: 0.7;
    }
  }

  // Beside Share, the way out steps back: an outline on the dark.
  .wrapped__done--quiet {
    background: none;
    box-shadow: inset 0 0 0 2px var(--w-soft);
    color: var(--w-ink);
  }

  // The picture, for a phone that can't hand a file to the share sheet.
  .wrapped__preview {
    align-items: center;
    background: rgba(10, 10, 11, 0.96);
    display: flex;
    flex-direction: column;
    gap: 10px;
    inset: 0;
    justify-content: center;
    padding: calc(var(--safe-top, 0px) + 24px) 24px calc(var(--safe-bottom, 0px) + 24px);
    position: fixed;
    z-index: 3;

    .wrapped__end-actions {
      margin-top: 8px;
    }
  }

  .wrapped__preview-image {
    border-radius: 6px;
    max-height: 70vh;
    max-width: 100%;
    object-fit: contain;
  }

  // Entrances. Everything waits, unlit, until its screen is on stage.
  .rise {
    opacity: 0;
    transform: translateY(16px);
  }

  .is-in {
    .rise {
      animation: wrapped-rise 0.5s ease-out 0.15s forwards;
    }

    .rise-2 { animation-delay: 0.55s; }
    .rise-3 { animation-delay: 0.9s; }
    .rise-4 { animation-delay: 1.25s; }

    .wrapped__word {
      animation: wrapped-light 1.9s ease-out 0.35s forwards;
    }

    .wrapped__poster {
      animation: wrapped-drop 0.7s cubic-bezier(0.2, 0.8, 0.3, 1) 0.3s forwards;
    }

    .wrapped__leaderboard {
      .bar {
        animation: wrapped-grow-x 0.6s ease-out forwards;
        animation-delay: calc(0.4s + var(--i) * 0.14s);
      }

      .count {
        animation: wrapped-fade 0.3s ease-out forwards;
        animation-delay: calc(0.9s + var(--i) * 0.14s);
      }
    }

    .wrapped__months .column {
      animation: wrapped-grow-y 0.5s ease-out forwards;
      animation-delay: calc(0.35s + var(--i) * 0.05s);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    scroll-snap-type: none;

    .rise,
    .wrapped__poster,
    .wrapped__leaderboard .count {
      opacity: 1;
      transform: none;
    }

    .wrapped__word {
      opacity: 1;
    }

    .wrapped__leaderboard .bar,
    .wrapped__months .column {
      transform: none;
    }

    .is-in .rise,
    .is-in .wrapped__word,
    .is-in .wrapped__poster,
    .is-in .wrapped__leaderboard .bar,
    .is-in .wrapped__leaderboard .count,
    .is-in .wrapped__months .column,
    .wrapped__next {
      animation: none;
    }
  }
}

@keyframes wrapped-rise {
  to { opacity: 1; transform: none; }
}

@keyframes wrapped-fade {
  to { opacity: 1; }
}

// The sign catching: two stutters, then on, with its glow.
@keyframes wrapped-light {
  0% { opacity: 0.12; text-shadow: none; }
  10% { opacity: 1; }
  15% { opacity: 0.2; text-shadow: none; }
  28% { opacity: 1; }
  34% { opacity: 0.4; text-shadow: none; }
  50%, 100% { opacity: 1; text-shadow: 0 0 28px rgba(127, 180, 236, 0.6); }
}

@keyframes wrapped-drop {
  to { opacity: 1; transform: none; }
}

@keyframes wrapped-grow-x {
  to { transform: scaleX(1); }
}

@keyframes wrapped-grow-y {
  to { transform: scaleY(1); }
}

@keyframes wrapped-nudge {
  0%, 100% { transform: none; }
  50% { transform: translateY(5px); }
}
</style>
