<template>
  <div class="drawn-movie">
    <!-- The hat plays centred in what's left of the screen below the top bar
         (or, in the iOS shell, below the clock): the stage is sized to the
         space under it, so a hidden header can't leave it hugging the top. -->
    <div v-if="revealing" ref="revealStage" class="reveal-stage" :style="revealStageStyle">
      <DrawingHat/>
    </div>
    <div v-else-if="drawnMovie" class="draw">
      <div class="poster-wrapper">
        <a
          :href="`https://www.google.com/search?q=${drawnMovie.title} movie`"
          target="_blank"
        >
          <img
            v-if="drawnMovie.poster_path"
            class="poster col-8"
            crossorigin="anonymous"
            :src="`https://image.tmdb.org/t/p/w780${drawnMovie.poster_path}`"
            :alt="`${drawnMovie.title} Poster`"
            :title="drawnMovie.title"
          />
          <img
            v-else
            class="card-img-top not-found"
            src="../assets/images/Image_not_available.png"
            align="center"
          >
        </a>
        <p v-if="drawnMovie.note" class="drawn-note text-center col-12 m-0">
          "{{ drawnMovie.note }}"
        </p>
        <p v-if="someTimeAgo" class="days-ago text-center col-12 m-0">
          Added {{ someTimeAgo }}<span v-if="drawnMovie.addedBy"> by {{ drawnMovie.addedBy }}</span>
        </p>
        <p v-if="history && history.length" class="draw-count text-center col-12 m-0">
          {{ history.length }} movies drawn from the hat so far
        </p>
        <!-- Only ever on a non-English film: a caption on every second draw
             is noise, and the exception is the whole point. -->
        <p v-if="subtitleNote" class="subtitled text-center col-12 m-0">
          {{ subtitleNote.text }}
        </p>
        <WhereToWatch :movie="drawnMovie"/>
      </div>
      <div class="details-wrapper">
        <button
          class="btn btn-primary"
          @click="shareMovie"
        >
          Share
        </button>
        <button
          class="back-button btn btn-secondary"
          @click="$router.push('/')"
        >
          Home
        </button>
        <!-- Third of the row, same as the other two; its label stays short
             so the three read as one set. Its note is lifted out to span
             the row (display: contents), so the grid sees the button and
             the note as two items. -->
        <RequestMovieButton :movie="drawnMovie" short class="request-slot"/>
      </div>
    </div>
    <div v-else class="loading-spinner">
      <div class="spinner-border spinner-border" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
    </div>
  </div>
</template>

<script>
import DrawingHat from './DrawingHat.vue';
import WhereToWatch from './WhereToWatch.vue';
import RequestMovieButton from './RequestMovieButton.vue';
import { subtitleNote } from '../utils/movieLanguage.js';
import { drawShareText } from '../utils/shareDraw.js';

export default {
  components: {
    DrawingHat,
    WhereToWatch,
    RequestMovieButton
  },
  data () {
    return {
      revealing: false,
      revealStageHeight: null,
      // Looked up for hat entries added before AddMovie started storing
      // `original_language` — which is most of them. Null means "haven't
      // asked" or "asked and got nothing"; either way the caption stays off.
      fetchedLanguage: null
    };
  },
  mounted () {
    // Arriving fresh from a draw: play the hat here, then let the poster
    // reveal itself in place. A refresh or a walk back to this screen
    // shows the result straight away.
    if (this.$store.state.drawRevealPending) {
      this.$store.commit('setDrawRevealPending', false);
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (!reducedMotion) {
        this.revealing = true;
        window.scrollTo(0, 0);
        this.$nextTick(this.sizeRevealStage);
        window.addEventListener('resize', this.sizeRevealStage);
        setTimeout(() => {
          this.revealing = false;
          window.removeEventListener('resize', this.sizeRevealStage);
        }, 2400);
      }
    }

    // On a refresh the store starts empty: recover the draw from
    // localStorage, and re-read the hat so the draw count comes back.
    if (!this.$store.state.drawnMovie) {
      let remembered = null;
      try {
        remembered = JSON.parse(window.localStorage.getItem('lastDrawnMovie'));
      } catch {
        remembered = null;
      }

      if (remembered) {
        this.$store.commit('setDrawnMovie', remembered);
      } else {
        this.$router.push('/');
        return;
      }
    }

    if (!this.$store.state.history) {
      this.$store.dispatch('getHat');
    }

    this.loadLanguage();
  },
  watch: {
    // A second draw replaces the movie without remounting this screen.
    'drawnMovie.id' () {
      this.fetchedLanguage = null;
      this.loadLanguage();
    }
  },
  computed: {
    revealStageStyle () {
      return this.revealStageHeight ? { height: `${this.revealStageHeight}px` } : null;
    },
    drawnMovie () {
      return this.$store.state.drawnMovie;
    },
    /**
     * "Am I going to be reading this?" — see utils/movieLanguage.js. Prefers
     * what the hat entry already carries; falls back to loadLanguage()'s
     * lookup, which is how the films added before that field existed get a
     * caption too.
     */
    subtitleNote () {
      const stored = this.drawnMovie?.original_language;
      return subtitleNote({ original_language: stored || this.fetchedLanguage });
    },
    history () {
      return this.$store.state.history;
    },
    someTimeAgo () {
      if (this.drawnMovie.timeStamp) {
        const now = new Date();
        const drawnDate = new Date(this.drawnMovie.timeStamp);
        const diff = now.getTime() - drawnDate.getTime();
        const diffYears = Math.floor(diff / (1000 * 60 * 60 * 24 * 365));
        const yearsRemainder = diff % (1000 * 60 * 60 * 24 * 365);
        const diffMonths = Math.floor(yearsRemainder / (1000 * 60 * 60 * 24 * 30));
        const monthsRemainder = yearsRemainder % (1000 * 60 * 60 * 24 * 30);
        const diffDays = Math.floor(monthsRemainder / (1000 * 60 * 60 * 24));

        const some = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

        if (diffYears > 0) {
          return `${some(diffYears, 'year')}, ${some(diffMonths, 'month')}, ${some(diffDays, 'day')} ago`
        } else if (diffMonths > 0) {
          return `${some(diffMonths, 'month')}, ${some(diffDays, 'day')} ago`
        } else if (diffDays > 0) {
          return `${some(diffDays, 'day')} ago`
        } else {
          return 'today'
        }
      } else {
        return false;
      }
    }
  },
  beforeUnmount () {
    window.removeEventListener('resize', this.sizeRevealStage);
  },
  methods: {
    /**
     * Make the reveal stage exactly the visible space below it, so the hat
     * centres on screen whatever sits above (header, safe area, nothing).
     */
    sizeRevealStage () {
      const stage = this.$refs.revealStage;
      if (!stage) return;
      const top = stage.getBoundingClientRect().top;
      const visible = window.visualViewport?.height || window.innerHeight;
      this.revealStageHeight = Math.max(240, Math.round(visible - top));
    },
    /**
     * The language the film was made in, for entries that predate AddMovie
     * storing it. One call, no retry, silent on failure — this is a caption,
     * not a feature, and the screen is complete without it.
     */
    async loadLanguage () {
      if (!this.drawnMovie?.id || this.drawnMovie.original_language) return;
      try {
        const response = await fetch(
          `https://api.themoviedb.org/3/movie/${this.drawnMovie.id}?api_key=${process.env.VUE_APP_TMDB_API_KEY}`
        );
        if (!response.ok) return;
        const data = await response.json();
        this.fetchedLanguage = data?.original_language || null;
      } catch (error) {
        console.warn('Could not look up the movie language', error);
      }
    },
    async shareMovie () {
      const url = `https://image.tmdb.org/t/p/w780${this.drawnMovie.poster_path}`;
      // The title has to be in the TEXT. iOS drops navigator.share's `title`
      // field on the way into a share extension, so a share to Slack used to
      // arrive as "Added by: Matt" over a bare image URL, with the film named
      // nowhere. See utils/shareDraw.js.
      const text = drawShareText(this.drawnMovie, { hatName: this.$store.state.movieHatTitle });
      if (navigator.share) {
        try {
          await navigator.share({
            title: this.drawnMovie.title || 'Movie from hat',
            text,
            url
          });
        } catch (err) {
          console.error('There was an error sharing the movie', err);
        }
      } else {
        // Fallback for browsers that do not support the Web Share API.
        // `members` is an array on new hats, a push-key map on old ones, and
        // absent entirely on a cold reload — Object.values handles all three.
        const members = Object.values(this.$store.state.members || {}).join(",");
        window.location.href = `sms:/open?addresses=${members}&body=${encodeURIComponent(`${text}\n${url}`)}`;
      }
    }
  }
};
</script>

<style lang="scss">
.draw {
  padding: 24px 16px 40px;
  // One centered column at every width. The old desktop layout put the
  // buttons in a side column next to a poster that filled two-thirds of the
  // screen; the draw reads like a movie one-sheet, so the poster stays the
  // centerpiece — at a size that fits on screen — and the actions sit
  // underneath it.
  align-items: center;
  display: flex;
  flex-direction: column;
  justify-content: center;

  // The reveal: the poster arrives as if pulled from the hat, captions a
  // beat behind it.
  .poster-wrapper {
    animation: drawn-reveal 0.7s cubic-bezier(0.2, 0.8, 0.3, 1);
    text-align: center;

    .poster {
      background: #fff;
      border: 12px solid var(--mh-frame);
      // The picture is its own frame here, so the mat's cut edge is drawn as
      // rings 18px in (the padding), under the frame's shadows.
      box-shadow: var(--mh-hang), var(--mh-lip), inset 0 0 0 17px #fff, inset 0 0 0 18px rgba(34, 33, 31, 0.2);
      margin-bottom: 14px;
      padding: 18px;

      // col-8 handles phones; on a desktop the cap is the viewport's
      // HEIGHT, or a tall poster pushes its own buttons below the fold.
      // (w780 posters are 2:3, so the width cap rarely wins.)
      @media screen and (min-width: 768px) {
        max-height: min(62vh, 640px);
        max-width: 420px;
        width: auto;
      }
    }

    .drawn-note {
      color: var(--mh-ink);
      font-size: 1.05rem;
      font-weight: 700;
      margin-bottom: 4px !important;
      text-wrap: balance;
    }

    .draw-count,
    .days-ago {
      color: var(--mh-soft);
      font-size: 0.85rem;
    }

    // Darker than the grey captions above it and a hair larger: this one
    // changes whether you press play, so it is not a footnote. Amber rather
    // than red: it's information, not a warning.
    .subtitled {
      color: var(--mh-amber);
      font-size: 0.9rem;
      font-weight: 700;
      margin-top: 0.4rem !important;
    }
  }

  // Share · Home · Request: one row of three columns at every width, capped
  // so they don't sprawl on a desktop. A grid rather than flex so the
  // columns are fixed by construction — the request column is a little
  // wider, because "Downloading" is the longest word in the row and it has
  // to fit at 390px without an ellipsis.
  .details-wrapper {
    animation: drawn-fade-up 0.5s ease 0.4s backwards;
    display: grid;
    gap: 0.5rem;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    margin: 20px auto 0;

    // With a request button (Matt and the people he has let in), three.
    &:has(.request-slot) {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr);
    }
    max-width: 480px;
    width: 100%;

    // Share is the one filled button here; Home and the request sit beside
    // it in the quiet grey.
    .request-movie.request-slot > .btn-request:first-child {
      background: var(--mh-panel);
      border-color: var(--mh-panel);
      color: var(--mh-ink);
    }

    .btn {
      font-size: 0.95rem;
      overflow: hidden;
      padding-left: 0.4rem;
      padding-right: 0.4rem;
      text-overflow: ellipsis;
      white-space: nowrap;
      width: 100%;
    }

    .request-movie.request-slot {
      display: contents;
    }

    // Everything after the request button (the version link and panel, the
    // Replace button, progress, the note) gets a full-width line of its own
    // under the three. Left in the grid, the version link landed in the
    // narrow first column and was cut off with "…" (report, 2026-10-16).
    .request-movie.request-slot > :not(:first-child) {
      grid-column: 1 / -1;
      justify-self: center;
    }

    .request-movie.request-slot > .btn:not(:first-child) {
      white-space: normal;
    }

    .btn.request-movie__versions-link {
      font-size: 0.85rem;
      overflow: visible;
      padding: 0.25rem 0.5rem;
      text-decoration: underline;
      width: auto;
    }

    // The explanation under the request button reads across the whole row.
    .request-movie__note,
    .request-movie__error {
      margin-top: -0.25rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .poster-wrapper,
    .details-wrapper {
      animation: none;
    }
  }
}

@keyframes drawn-reveal {
  from { opacity: 0; transform: translateY(-36px) rotate(-5deg) scale(0.65); }
  to { opacity: 1; transform: none; }
}

@keyframes drawn-fade-up {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}

// Fallback before it's measured: most of the screen, so the first frame is
// already roughly centred.
.reveal-stage {
  align-items: center;
  display: flex;
  height: 70vh;
  justify-content: center;

  // DrawingHat's own top gap is for the tutorial card; here the stage centres it.
  .drawing-hat {
    padding-top: 0;
  }
}

.loading-spinner {
  align-items: center;
  display: flex;
  height: 50vh;
  justify-content: center;
}
</style>
