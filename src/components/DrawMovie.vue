<template>
  <div class="draw-movie">
    <button
      class="btn btn-primary btn-lg"
      :class="{'draw-movie__quiet': typing}"
      @click="drawMovie"
      :disabled="typing || !moviesInHat || !$store.getters.hatIsFresh"
    >
      Draw a movie
    </button>
    <p v-if="message" class="message my-2 col-12 text-center">
      {{ message }}
    </p>
  </div>
</template>

<script>
import { dbPatch, hatPath, resolveHatKey } from '../store/db.js';
import { trackEvent } from '@/utils/usage.js';
import { announceDraw } from '../utils/push.js';
import sample from 'lodash/sample';
import { afterDraw, slimHatMovie } from '../assets/javascript/hatEntry.js';

export default {
  data () {
    return {
      message: null
    };
  },
  computed: {
    movieHatTitle () {
      return this.$store.state.movieHatTitle;
    },
    // Something is in the add box: Add is the next step, not Draw.
    typing () {
      return this.$store.state.addBoxHasText;
    },
    moviesInHat () {
      return this.$store.state.movieHat?.length;
    }
  },
  methods: {
    drawMovie () {
      trackEvent('movie-drawn');
      const movies = this.$store.state.movieHat;

      if (!movies.length) {
        this.showMessage('The hat is empty. Add a movie first.');
        return;
      }

      let randomMovie = sample(movies);

      if (this.$store.getters.isDevHat) {
        randomMovie = movies[movies.length - 1];
      }

      this.$store.commit('setDrawnMovie', randomMovie);
      // So a refresh (or the PWA relaunching) on the drawn-movie screen
      // still has something to show.
      window.localStorage.setItem('lastDrawnMovie', JSON.stringify(randomMovie));

      // Go to the drawn screen IMMEDIATELY — it plays the hat animation and
      // reveals the movie in place, rather than animating here and then
      // cutting. The database write rides along underneath the reveal.
      this.$store.commit('setDrawRevealPending', true);
      this.removeMovieFromHat(randomMovie).catch((error) => {
        console.error("The draw didn't save", error);
        this.$store.commit('setAppError', `The draw didn't save — ${randomMovie.title} is still in the hat. Draw again.`);
      });

      this.$router.push('/drawn-movie');
    },
    async removeMovieFromHat (movie) {
      const movieForHistory = { ...slimHatMovie(movie), dateDrawn: Date.now() };

      if (!this.$store.state.dbKeyForHatTitle) {
        // Through the index, not by listing the title: once the rules are
        // on, access is granted per hat and the title level is unreadable.
        const resolved = await resolveHatKey(this.$store.state.movieHatTitle, this.$store.state.email);

        if (!resolved) {
          throw new Error('No hat to draw from');
        }

        this.$store.commit("setDbKeyForHatTitle", resolved);
      }

      const dbKey = this.$store.state.dbKeyForHatTitle;

      // One write, both halves: the movie lands in history and leaves the
      // hat atomically, so a failure between the two steps can no longer
      // strand it in both places (or worse). Push keys normally come from
      // the server; a PATCH needs its own, and the draw timestamp is unique
      // enough within one hat's history.
      const historyKey = `drawn-${movieForHistory.dateDrawn}`;
      await dbPatch(hatPath(this.movieHatTitle, dbKey), {
        [`history/${historyKey}`]: movieForHistory,
        [`movies/${movie.dbKey}`]: null
      });

      // Past this point the draw HAS saved, so nothing below may reject: the
      // caller's catch says "the draw didn't save — it's still in the hat",
      // which would be a lie about a write that already succeeded.

      // Tell the hat's OTHER members (2026-08-28). Fire-and-forget by
      // contract — announceDraw never throws — and the movie title rides
      // along because a draw is shared history the moment it lands.
      announceDraw({
        title: this.movieHatTitle,
        hatKey: dbKey,
        movieTitle: movieForHistory.title
      });

      // The write just told us exactly what changed, so the hat and history
      // are updated in place rather than downloaded whole again (that read
      // is the big one; see hatEntry.js). Done before the mirror publish so
      // the feed is built from a history that already has this draw in it.
      // The draw is exactly what the mirror is waiting for, so this publish
      // skips the six-hourly throttle.
      try {
        const next = afterDraw(
          { movies: this.$store.state.movieHat, history: this.$store.state.history },
          movie, historyKey, movieForHistory
        );
        this.$store.commit('setMovieHat', next.movies);
        this.$store.commit('setHistory', next.history);
        await this.$store.dispatch('publishMirrorFeed');
      } catch (error) {
        console.warn('The draw saved, but refreshing the hat afterwards did not', error);
      }
    },
    showMessage (message) {
      this.message = message;
      setTimeout(() => {
        this.message = null;
      }, 3000);
    },
  },
};
</script>

<style lang="scss">
.draw-movie {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  // Clear air between the add box above and this, so they read as two
  // different things (report of 2026-12-04).
  padding: 36px 16px 10px;
  position: relative;
  width: 100%;

  // While the add box has text: an outline, so the bold blue is Add's.
  .draw-movie__quiet:disabled {
    --bs-btn-disabled-bg: transparent;
    --bs-btn-disabled-color: var(--mh-blue);
    --bs-btn-disabled-border-color: var(--mh-blue);
    --bs-btn-disabled-opacity: 0.45;
  }

  .message {
    color: var(--mh-ink);
    font-size: 0.9rem;
  }
}
</style>
