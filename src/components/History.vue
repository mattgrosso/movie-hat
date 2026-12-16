<template>
  <div class="history">
    <!-- One line: what this wall is, and how it is ordered. It was a
         "Sort by:" label over a full-width box. -->
    <div class="history-head">
      <h2 class="mh-title">Drawn so far</h2>
      <div class="history-sort">
        <select
          class="form-select form-select-sm"
          aria-label="Order drawn movies by"
          v-model="selectedSort"
        >
          <option value="watch_order">Watch order</option>
          <option value="title">Title</option>
          <option value="cinema_release_date">Release date</option>
        </select>
        <button
          type="button"
          class="sort-order"
          :aria-label="sortOrder === 'ascending' ? 'Reverse the order' : 'Put the order back'"
          @click="toggleSortOrder"
        >
          <svg v-if="sortOrder !== 'ascending'" xmlns="http://www.w3.org/2000/svg" fill="currentColor" class="bi bi-sort-down-alt" viewBox="0 0 16 16">
            <path d="M3.5 3.5a.5.5 0 0 0-1 0v8.793l-1.146-1.147a.5.5 0 0 0-.708.708l2 1.999.007.007a.497.497 0 0 0 .7-.006l2-2a.5.5 0 0 0-.707-.708L3.5 12.293V3.5zm4 .5a.5.5 0 0 1 0-1h1a.5.5 0 0 1 0 1h-1zm0 3a.5.5 0 0 1 0-1h3a.5.5 0 0 1 0 1h-3zm0 3a.5.5 0 0 1 0-1h5a.5.5 0 0 1 0 1h-5zM7 12.5a.5.5 0 0 0 .5.5h7a.5.5 0 0 0 0-1h-7a.5.5 0 0 0-.5.5z"/>
          </svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" fill="currentColor" class="bi bi-sort-up-alt" viewBox="0 0 16 16">
            <path d="M3.5 13.5a.5.5 0 0 1-1 0V4.707L1.354 5.854a.5.5 0 1 1-.708-.708l2-1.999.007-.007a.498.498 0 0 1 .7.006l2 2a.5.5 0 1 1-.707.708L3.5 4.707V13.5zm4-9.5a.5.5 0 0 1 0-1h1a.5.5 0 0 1 0 1h-1zm0 3a.5.5 0 0 1 0-1h3a.5.5 0 0 1 0 1h-3zm0 3a.5.5 0 0 1 0-1h5a.5.5 0 0 1 0 1h-5zM7 12.5a.5.5 0 0 0 .5.5h7a.5.5 0 0 0 0-1h-7a.5.5 0 0 0-.5.5z"/>
          </svg>
        </button>
      </div>
    </div>
    <ul>
      <li
        class="col-12 col-sm-4 col-md-3 col-lg-2 p-3"
        v-for="movie in sortedHistory"
        :key="movie.dbKey"
      >
        <!-- A tap on the poster opens its details; a second tap (or one on
             the overlay) closes them. It used to be a Google link with a
             small "i" in the corner for the details (bug report,
             2026-09-13), until Matt, 2026-10-03: "if you tap on the poster,
             it'll reveal that modal", with the Google search moved inside. -->
        <div class="poster-frame">
        <div
          class="poster"
          :class="{ 'is-open': detailsOpenFor === movie.dbKey }"
          role="button"
          tabindex="0"
          :aria-expanded="String(detailsOpenFor === movie.dbKey)"
          :aria-label="`Details for ${movie.title}`"
          @click="toggleDetails(movie)"
          @keydown.enter.prevent="toggleDetails(movie)"
          @keydown.space.prevent="toggleDetails(movie)"
        >
          <span class="draw-band">{{drawRank(movie)}} drawn</span>
          <img
            v-if="movie.poster_path"
            v-lazy="`https://image.tmdb.org/t/p/w342${movie.poster_path}`"
            :alt="`${movie.title} poster`"
          />
          <img
            v-else
            class="card-img-top not-found"
            src="../assets/images/Image_not_available.png"
            align="center"
          >
          <div v-if="movie.addedBy || movie.note" class="caption">
            <p v-if="movie.addedBy && movie.note">"{{movie.note}}" <br>{{movie.addedBy}}</p>
            <p v-else-if="movie.addedBy">Added by {{movie.addedBy}}</p>
            <p v-else-if="movie.note">"{{movie.note}}"</p>
          </div>
        </div>
        <!-- The card behind the poster: a gallery label laid over the picture,
             inside its white mat, so the grid stays put (Matt, 2026-10-01:
             "move that information onto an overlay over the poster"). Sorted
             as it is read (2026-12-02): the film, the note it went in with,
             its time in this hat, where to watch it, and the way out to
             Google. A tap anywhere but a link closes it.
             On a wide wall (3 or 4 across: the open Duo, an iPad) the card
             leaves the poster and opens centred over a dimmed page instead,
             since a quarter of the screen was too narrow and it scrolled both
             ways (Matt's report, 2026-12-16). The backdrop only shows there;
             a tap on it closes the card. -->
        <Transition name="poster-details-fade">
          <div
            v-if="detailsOpenFor === movie.dbKey"
            class="poster-details-backdrop"
            aria-hidden="true"
            @click="detailsOpenFor = null"
          />
        </Transition>
        <Transition name="poster-details-fade">
          <div
            v-if="detailsOpenFor === movie.dbKey"
            class="poster-details"
            @click="closeDetailsUnlessLink"
          >
            <button type="button" class="poster-details-close" aria-label="Close details">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8z"/>
              </svg>
            </button>
            <p class="poster-details-title">{{ movie.title }}</p>
            <p v-if="detailCard(movie).facts.length" class="poster-details-facts">{{ detailCard(movie).facts.join(' · ') }}</p>
            <p v-if="detailCard(movie).note" class="poster-details-note">"{{ detailCard(movie).note }}"</p>

            <template v-if="detailCard(movie).hat.length">
              <p class="poster-details-heading">In this hat</p>
              <dl class="poster-details-rows">
                <template v-for="row in detailCard(movie).hat" :key="row.label">
                  <dt>{{ row.label }}</dt>
                  <dd>{{ row.value }}</dd>
                </template>
              </dl>
            </template>

            <p class="poster-details-heading">Where to watch</p>
            <WhereToWatch
              :movie="movie"
              :request-row="requests ? (requests[movie.id] || null) : undefined"
              show-empty
            />

            <!-- Requesting lives in the card now, not under the frame (Matt,
                 2026-12-05: "move that into the details panel... a link in
                 there that says request from Cineplex"). Only for whoever
                 may request: `requests` stays null for everyone else, and the
                 button hides itself too. It is read once for the whole wall,
                 so the button gets its row instead of reading its own. Taps
                 in here keep the card open (see closeDetailsUnlessLink). -->
            <div v-if="requests" class="poster-details-request">
              <RequestMovieButton
                :movie="movie"
                :initial-row="requests[movie.id] || null"
                idle-label="Request from Cineplex"
                no-versions
              />
            </div>

            <!-- Put back in the hat (Matt, 2026-12-16: "just for me, not for
                 anybody else"). Owner only, by the same isOwner check that
                 hides Peek in the hat; the rules let any member write the hat,
                 so this is a courtesy gate, not a lock. Two taps on the same
                 button, like Peek's Remove, so a stray tap can't undo a draw.
                 The class keeps taps inside it from closing the card. -->
            <div v-if="isOwner" class="poster-details-request poster-details-putback">
              <button
                type="button"
                class="putback-button"
                :class="{ 'is-armed': putBackArmed === movie.dbKey }"
                :disabled="puttingBack === movie.dbKey"
                @click="putBackArmed === movie.dbKey ? putBack(movie) : armPutBack(movie)"
              >{{ putBackLabel(movie) }}</button>
              <p v-if="putBackError === movie.dbKey" class="putback-error">Couldn't put it back. It's still drawn.</p>
            </div>

            <a
              class="poster-details-google"
              :href="googleSearchUrl(movie)"
              target="_blank"
              rel="noreferrer"
            >Search Google<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                <path fill-rule="evenodd" d="M4.646 1.646a.5.5 0 0 1 .708 0l6 6a.5.5 0 0 1 0 .708l-6 6a.5.5 0 0 1-.708-.708L10.293 8 4.646 2.354a.5.5 0 0 1 0-.708"/>
              </svg></a>
          </div>
        </Transition>
        </div>
      </li>
    </ul>
  </div>
</template>

<script>
import ordinal from "ordinal-js";
import RequestMovieButton from './RequestMovieButton.vue';
import WhereToWatch from './WhereToWatch.vue';
import { historyDetailCard } from '../assets/javascript/historyDetails.js';
import { afterPutBack, putBackEntry } from '../assets/javascript/hatEntry.js';
import { isOwner } from '../assets/javascript/peek.js';
import { dbPatch, hatPath } from '../store/db.js';

export default {
  components: {
    RequestMovieButton,
    WhereToWatch
  },
  props: {
    // tmdbId → request row, read ONCE for the whole list by the home screen
    // (Hat.vue), which also uses it for the "ready to watch" card. Null until
    // it's in, or for anyone who may not request, so no button renders before
    // it has its row.
    requests: { type: Object, default: null }
  },
  data () {
    return {
      selectedSort: 'watch_order',
      sortOrder: "ascending",
      // dbKey of the one poster whose details are unfolded; one at a time,
      // so the list doesn't turn into a wall of captions.
      detailsOpenFor: null,
      // tmdbId → runtime in minutes. Not on the stored record (every one was
      // saved from TMDB's search response, which omits runtime), so the panel
      // fetches it the first time it opens and keeps it for the session.
      runtimes: {},
      // Put back in the hat: which card's button is armed (first tap), which
      // is saving, and which failed. dbKeys, so only one card at a time.
      putBackArmed: null,
      puttingBack: null,
      putBackError: null
    }
  },
  computed: {
    isOwner () {
      return isOwner(this.$store.state.email);
    },
    history () {
      return this.$store.state.history;
    },
    sortedHistory () {
      if (!this.$store.state.history) {
        return [];
      }

      const history = [...this.$store.state.history];

      if (this.selectedSort === "watch_order") {
        return history.sort(this.sortByWatchDate);
      } else if (this.selectedSort === "title") {
        return history.sort(this.sortByTitle);
      } else if (this.selectedSort === "cinema_release_date") {
        return history.sort(this.sortByRelease);
      }

      return history.sort(this.sortByWatchDate);
    }
  },
  methods: {
    toggleDetails (movie) {
      this.putBackArmed = null;
      this.putBackError = null;
      this.detailsOpenFor = this.detailsOpenFor === movie.dbKey ? null : movie.dbKey;
      if (this.detailsOpenFor) this.fetchRuntime(movie);
    },
    googleSearchUrl (movie) {
      return `https://www.google.com/search?q=${encodeURIComponent(`${movie.title} movie`)}`;
    },
    // The streaming and Google links inside the overlay keep their own jobs,
    // and so does the request section: tapping Request, Force or Cancel must
    // not shut the card on the answer.
    closeDetailsUnlessLink (event) {
      if (event.target.closest('a, .poster-details-request')) return;
      this.detailsOpenFor = null;
    },
    putBackLabel (movie) {
      if (this.puttingBack === movie.dbKey) return 'Putting it back…';
      if (this.putBackArmed === movie.dbKey) return 'Tap again to put it back';
      return 'Put back in the hat';
    },
    armPutBack (movie) {
      this.putBackError = null;
      this.putBackArmed = movie.dbKey;
    },
    // Undo a draw, in one write: the movie goes back into the hat with its
    // adder, note and timeStamp, and its history record is deleted, so the
    // wall, the draw count and Wrapped act as if it was never drawn. The
    // next time it comes out is a fresh draw. Every member's wall loses the
    // poster; only the owner has the button. Cinema Roll reads history by
    // listing its keys, so a deleted record simply drops out there too.
    async putBack (movie) {
      const title = this.$store.state.movieHatTitle;
      const hatKey = this.$store.state.dbKeyForHatTitle;
      if (!title || !hatKey) return;

      const entry = putBackEntry(movie);
      // A PATCH needs its own key, as the draw's does; the history key is
      // already unique in this hat, so the put-back borrows its timestamp.
      const movieKey = `back-${Date.now()}`;
      this.puttingBack = movie.dbKey;
      this.putBackError = null;

      try {
        await dbPatch(hatPath(title, hatKey), {
          [`movies/${movieKey}`]: entry,
          [`history/${movie.dbKey}`]: null
        });
      } catch (error) {
        console.error('Could not put the movie back', error);
        this.putBackError = movie.dbKey;
        this.puttingBack = null;
        return;
      }

      this.puttingBack = null;
      this.putBackArmed = null;
      this.detailsOpenFor = null;

      try {
        const next = afterPutBack(
          { movies: this.$store.state.movieHat, history: this.$store.state.history },
          movie.dbKey, movieKey, entry
        );
        this.$store.commit('setMovieHat', next.movies);
        this.$store.commit('setHistory', next.history);
        await this.$store.dispatch('publishMirrorFeed');
      } catch (error) {
        console.warn('Put back, but refreshing the hat afterwards did not', error);
      }
    },
    // One lookup per movie per session. A failure is silent: the Runtime row
    // simply doesn't render, the same way an absent provider strip doesn't
    // claim "nowhere".
    async fetchRuntime (movie) {
      const id = movie?.id;
      if (!id || this.runtimes[id] !== undefined) return;
      this.runtimes[id] = null;
      try {
        const response = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${process.env.VUE_APP_TMDB_API_KEY}`);
        const data = await response.json();
        if (Number.isFinite(Number(data?.runtime))) this.runtimes[id] = Number(data.runtime);
      } catch (error) {
        console.warn('Could not load runtime', error);
      }
    },
    detailCard (movie) {
      return historyDetailCard(movie, {
        rank: this.drawRank(movie),
        runtime: this.runtimes[movie?.id] ?? null
      });
    },
    toggleSortOrder () {
      if (this.sortOrder === "ascending") {
        this.sortOrder = "descending";
      } else {
        this.sortOrder = "ascending";
      }
    },
    drawRank (movie) {
      if (!this.$store.state.history) {
        return 0;
      }

      const dates = [...this.$store.state.history].map((entry) => {
        return entry.dateDrawn;
      }).sort((a, b) => a - b);

      return ordinal.toOrdinal(dates.indexOf(movie.dateDrawn) + 1);
    },
    sortByWatchDate (a, b) {
      if (a.dateDrawn > b.dateDrawn) {
        if (this.sortOrder === "ascending") {
          return -1;
        } else {
          return 1;
        }
      }

      if (a.dateDrawn < b.dateDrawn) {
        if (this.sortOrder === "ascending") {
          return 1;
        } else {
          return -1;
        }
      }

      return 0;
    },
    sortByTitle (a, b) {
      if (a.title > b.title) {
        if (this.sortOrder === "ascending") {
          return -1;
        } else {
          return 1;
        }
      }

      if (a.title < b.title) {
        if (this.sortOrder === "ascending") {
          return 1;
        } else {
          return -1;
        }
      }

      return 0;
    },
    sortByRelease (a, b) {
      if (a.release_date > b.release_date) {
        if (this.sortOrder === "ascending") {
          return -1;
        } else {
          return 1;
        }
      }

      if (a.release_date < b.release_date) {
        if (this.sortOrder === "ascending") {
          return 1;
        } else {
          return -1;
        }
      }

      return 0;
    }
  },
}
</script>

<style lang="scss">
.history {
  .history-head {
    align-items: center;
    display: flex;
    gap: 12px;
    justify-content: space-between;
    padding: 28px 16px 4px;
  }

  .history-sort {
    align-items: center;
    display: flex;
    flex-shrink: 0;
    gap: 2px;

    // Reads as a line of text you can change, not a second search box.
    select {
      background-color: transparent;
      border-color: transparent;
      color: var(--mh-soft);
      font-size: 0.85rem;
      font-weight: 700;
      padding-left: 8px;
      text-align: right;
      width: auto;
    }

    .sort-order {
      align-items: center;
      background: none;
      border: 0;
      color: var(--mh-soft);
      display: flex;
      height: 40px;
      justify-content: center;
      margin-right: -8px;
      padding: 0;
      width: 40px;

      svg {
        height: 22px;
        width: 22px;
      }
    }
  }

  ul {
    list-style: none;
    padding: 0;
    display: flex;
    flex-wrap: wrap;

    li {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;

      &.no-value {
        display: none;
      }

      .poster-frame {
        position: relative;
        width: 100%;
      }

      // Over the picture, inside the mat: the frame's 10px border plus its
      // 14px padding is where the picture starts, so the card starts there
      // too and the white mat still frames it. A gallery label: the wall's
      // card colour, soft black words. (It was dark glass over a blurred
      // poster until 2026-12-02.) It scrolls when a small poster can't hold
      // it all.
      .poster-details {
        background: var(--mh-card);
        box-shadow: var(--mh-bevel);
        color: var(--mh-ink);
        cursor: pointer;
        inset: 24px;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 16px 16px 18px;
        position: absolute;
        text-align: left;
        z-index: 1;

        // Wide wall (3 or 4 across, Bootstrap's sm and up, the same point
        // the columns change): off the poster, centred in the screen at
        // phone width, over the backdrop below (Matt's report, 2026-12-16).
        @media (min-width: 576px) {
          box-shadow: var(--mh-bevel), 0 12px 40px rgba(0, 0, 0, 0.35);
          inset: auto;
          left: 50%;
          max-height: 80vh;
          max-height: 80dvh;
          padding: 20px 20px 22px;
          position: fixed;
          top: 50%;
          transform: translate(-50%, -50%);
          width: min(400px, calc(100vw - 32px));
          z-index: 1041;
        }

        // Something to aim at, though a tap anywhere on the card closes it.
        .poster-details-close {
          align-items: center;
          background: var(--mh-panel);
          border: 0;
          border-radius: 50%;
          color: var(--mh-ink);
          display: flex;
          float: right;
          height: 30px;
          justify-content: center;
          margin: -4px -4px 6px 10px;
          padding: 0;
          width: 30px;
        }

        .poster-details-title {
          font-size: 1.15rem;
          font-weight: 800;
          line-height: 1.2;
          margin: 0;
          overflow-wrap: anywhere;
          text-wrap: balance;
        }

        .poster-details-facts {
          color: var(--mh-soft);
          font-size: 0.85rem;
          font-weight: 600;
          margin: 4px 0 0;
        }

        .poster-details-note {
          clear: both;
          font-size: 0.95rem;
          font-weight: 600;
          line-height: 1.35;
          margin: 12px 0 0;
          overflow-wrap: anywhere;
        }

        // Each part of the card starts under a hairline with its name.
        .poster-details-heading {
          border-top: 1px solid var(--mh-line);
          clear: both;
          color: var(--mh-soft);
          font-size: 0.75rem;
          font-weight: 700;
          margin: 14px 0 8px;
          padding-top: 12px;
        }

        // Two columns: quiet labels, the facts beside them.
        .poster-details-rows {
          column-gap: 0.9rem;
          display: grid;
          grid-template-columns: max-content minmax(0, 1fr);
          margin: 0;
          row-gap: 0.35rem;

          dt {
            color: var(--mh-soft);
            font-size: 0.85rem;
            font-weight: 600;
            line-height: 1.4;
          }

          dd {
            font-size: 0.85rem;
            font-weight: 600;
            line-height: 1.4;
            margin: 0;
            overflow-wrap: anywhere;
          }
        }

        .where-to-watch {
          column-gap: 1rem;
          justify-content: flex-start !important;
          margin-top: 0;

          .where-to-watch-link {
            justify-content: flex-start !important;
            // Explicitly plain: it is a link inside a card, not a poster.
            background: none;
            border: none;
            box-shadow: none;
            column-gap: 1rem;
            padding: 0;
          }

          .where-to-watch-empty {
            color: var(--mh-soft);
            font-size: 0.85rem;
            font-style: normal;
            font-weight: 600;
            opacity: 1;
          }
        }

        // Same hairline and blue words as the Google link under it; the
        // colour carries the state once there is one (grey while it's on
        // its way, green when it's in, red on a failure).
        .poster-details-request {
          border-top: 1px solid var(--mh-line);
          margin-top: 14px;
          padding-top: 10px;

          .request-movie {
            align-items: flex-start;
          }

          .request-movie .btn {
            background: none;
            border: 0;
            color: var(--mh-blue-dark);
            font-size: 0.9rem;
            font-weight: 700;
            min-height: 44px;
            opacity: 1;
            padding: 0;
            text-align: left;
            width: auto;

            &.btn-secondary { color: var(--mh-soft); }
            &.btn-success { color: var(--mh-green); }
            &.btn-danger { color: var(--mh-red); }
          }

          // Force keeps its amber: it is the bigger lever and should look it.
          .request-movie .btn.btn-force {
            background: #ffc107;
            border: 1px solid var(--mh-amber);
            color: #212529;
            min-height: 36px;
            padding: 0.3rem 0.9rem;
          }

          .request-movie__cancel,
          .request-movie__progress {
            justify-content: flex-start;
          }

          .request-movie__note,
          .request-movie__error {
            text-align: left;
          }
        }

        .poster-details-putback {
          .putback-button {
            background: none;
            border: 0;
            color: var(--mh-blue-dark);
            font-size: 0.9rem;
            font-weight: 700;
            min-height: 44px;
            padding: 0;
            text-align: left;

            &.is-armed { color: var(--mh-red); }
            &:disabled { color: var(--mh-soft); }
          }

          .putback-error {
            color: var(--mh-red);
            font-size: 0.8rem;
            margin: 0;
          }
        }

        .poster-details-google {
          align-items: center;
          border-top: 1px solid var(--mh-line);
          color: var(--mh-blue-dark);
          display: flex;
          font-size: 0.9rem;
          font-weight: 700;
          gap: 4px;
          margin-top: 14px;
          min-height: 44px;
          padding-top: 10px;
          text-decoration: none;
        }
      }

      // Dims the page behind the centred card; a phone's one-column wall
      // keeps the card on its poster and never shows this.
      .poster-details-backdrop {
        display: none;

        @media (min-width: 576px) {
          background: rgba(0, 0, 0, 0.45);
          display: block;
          inset: 0;
          position: fixed;
          z-index: 1040;
        }
      }

      .poster-details-fade-enter-active,
      .poster-details-fade-leave-active {
        transition: opacity 0.2s ease;
      }

      .poster-details-fade-enter-from,
      .poster-details-fade-leave-to {
        opacity: 0;
      }

      @media (prefers-reduced-motion: reduce) {
        .poster-details-fade-enter-active,
        .poster-details-fade-leave-active {
          transition: none;
        }
      }

      // The child combinator is load-bearing: as a plain descendant rule this
      // framed every anchor in the card, so WhereToWatch's provider link came
      // out as a second black box inside the details panel (Matt, 2026-09-17:
      // "I don't like how all of these new dibs have the black frame... only
      // the poster should be framed"). Same root cause as the rotated band.
      .poster-frame > .poster {
        background: #fff;
        border: 10px solid var(--mh-frame);
        box-shadow: var(--mh-hang), var(--mh-lip);
        cursor: pointer;
        display: block;
        overflow: hidden;
        padding: 14px;
        position: relative;
        text-decoration: none;
        width: 100%;

        // Was a bare `span`, which matched EVERY span inside ANY link in the
        // card - not just the corner band. WhereToWatch renders its own <a>
        // wrapping <span class="service">, so the streaming logos were being
        // absolutely positioned and rotated -45deg into a black diagonal
        // sliver (bug report -P1gchJKgU6aoUrymFOb). Keyed to the band itself
        // now, so nothing new inside a card can inherit it.
        .draw-band {
          background: var(--mh-neon);
          color: var(--mh-ink);
          font-size: 0.65rem;
          font-weight: 700;
          left: -44px;
          padding: 4px 0;
          position: absolute;
          text-align: center;
          top: 14px;
          transform: rotate(-45deg);
          width: 140px;
        }

        // The ribbon belongs to the picture, which the open card is covering.
        &.is-open .draw-band {
          opacity: 0;
        }

        img {
          box-shadow: var(--mh-bevel);
          width: 100%;
        }

        .caption {
          padding: 12px 0 0;

          p {
            color: var(--mh-ink);
            font-size: 0.7rem;
            font-weight: 500;
            text-align: center;
            margin: 0;
          }
        }
      }
    }
  }
}
</style>