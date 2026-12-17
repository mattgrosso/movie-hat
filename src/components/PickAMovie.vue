<template>
  <div class="pick-a-movie mx-auto">
    <!-- TODO: Should we add streaming services to these entries? -->
    <div v-if="message" class="movie-added col-12 d-flex justify-content-center flex-wrap">
      <div v-if="chosenMovie" class="image-wrapper col-6">
        <img
          v-if="chosenMovie.poster_path"
          class="poster col-12"
          :src="`https://image.tmdb.org/t/p/w342${chosenMovie.poster_path}`"
          align="center"
        >
        <img
          v-else
          class="card-img-top not-found"
          src="../assets/images/Image_not_available.png"
          align="center"
        >
      </div>
      <p class="col-12">{{message}}</p>
      <div v-if="showNoteField" class="note-input input-group">
        <input
          type="text"
          class="form-control"
          placeholder="Add a note, if you like"
          aria-label="Note for movie"
          aria-describedby="movie-note"
          v-model="noteValue"
        >
        <button
          class="btn btn-primary"
          type="button"
          id="movie-note"
          @click="addNoteToMovieAndGoHome"
        >
          {{buttonText}}
        </button>
      </div>
      <div v-show="showTimer" class="progress col-8" style="height: 3px;">
        <div
          class="progress-bar"
          role="progressbar"
          :aria-valuenow="timer"
          aria-valuemin="0"
          aria-valuemax="100"
          :style="`width: ${timer}%;`"
        />
      </div>
    </div>
    <div v-else class="search-results">
      <h2 class="mh-title">Which one goes in the hat?</h2>
      <ul class="movies p-0">
        <li class="card" v-for="movie in searchResults" :key="movie.id" @click="addToHat(movie)">
          <img
            v-if="movie.poster_path"
            class="card-img-top"
            :src="`https://image.tmdb.org/t/p/w342${movie.poster_path}`"
            align="center"
          >
          <img
            v-else
            class="card-img-top not-found"
            src="../assets/images/Image_not_available.png"
            align="center"
          >
          <div class="info">
            <p v-if="movie.title" class="m-0 card-text" :title="movie.title">
              <span class="result-title">{{ movie.title }}</span>
              <span class="result-year">{{ (movie.release_date || '').slice(0, 4) }}</span>
            </p>
            <div v-if="movie.streamers" class="streaming-providers">
              <div v-if="movie.streamers.flatrate" class="flatrate service-type">
                <div class="icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-cast" viewBox="0 0 16 16">
                    <path d="m7.646 9.354-3.792 3.792a.5.5 0 0 0 .353.854h7.586a.5.5 0 0 0 .354-.854L8.354 9.354a.5.5 0 0 0-.708 0z"/>
                    <path d="M11.414 11H14.5a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.5-.5h-13a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h3.086l-1 1H1.5A1.5 1.5 0 0 1 0 10.5v-7A1.5 1.5 0 0 1 1.5 2h13A1.5 1.5 0 0 1 16 3.5v7a1.5 1.5 0 0 1-1.5 1.5h-2.086l-1-1z"/>
                  </svg>
                </div>
                <ul>
                  <li class="streaming-provider" v-for="(streamer, index) in movie.streamers.flatrate" :key="index">
                    <img class="streamer-logo" :src="`https://image.tmdb.org/t/p/w92${streamer.logo_path}`">
                  </li>
                </ul>
              </div>
              <div v-if="movie.streamers.rent" class="rent service-type">
                <div class="icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-currency-dollar" viewBox="0 0 16 16">
                    <path d="M4 10.781c.148 1.667 1.513 2.85 3.591 3.003V15h1.043v-1.216c2.27-.179 3.678-1.438 3.678-3.3 0-1.59-.947-2.51-2.956-3.028l-.722-.187V3.467c1.122.11 1.879.714 2.07 1.616h1.47c-.166-1.6-1.54-2.748-3.54-2.875V1H7.591v1.233c-1.939.23-3.27 1.472-3.27 3.156 0 1.454.966 2.483 2.661 2.917l.61.162v4.031c-1.149-.17-1.94-.8-2.131-1.718H4zm3.391-3.836c-1.043-.263-1.6-.825-1.6-1.616 0-.944.704-1.641 1.8-1.828v3.495l-.2-.05zm1.591 1.872c1.287.323 1.852.859 1.852 1.769 0 1.097-.826 1.828-2.2 1.939V8.73l.348.086z"/>
                  </svg>
                </div>
                <ul>
                  <li class="streaming-provider" v-for="(streamer, index) in movie.streamers.rent" :key="index">
                    <img class="streamer-logo" :src="`https://image.tmdb.org/t/p/w92${streamer.logo_path}`">
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </li>
      </ul>
      <!-- More results load as this comes into view; the button is there
           for when the scroll doesn't trigger it, and to retry a failure. -->
      <div v-if="canLoadMore || moreError" ref="moreSentinel" class="more-results">
        <p v-if="moreError" class="more-results__error">{{ moreError }}</p>
        <button
          type="button"
          class="btn btn-outline-primary"
          :disabled="loadingMore"
          @click="loadMore"
        >
          <span v-if="loadingMore" class="spinner-border spinner-border-sm" aria-hidden="true"></span>
          <span v-if="loadingMore" class="visually-hidden">Loading more</span>
          <span v-else>Show more</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { dbPatch, dbPost, resolveHatKey } from '../store/db.js';
import { hatWithAdded, slimHatMovie } from '../assets/javascript/hatEntry.js';
import { addStreamers, hasMore, nextBatch } from '../utils/movieSearch.js';

export default {
  data () {
    return {
      message: null,
      chosenMovie: null,
      showNoteField: false,
      noteValue: "",
      timer: 100,
      showTimer: true,
      loadingMore: false,
      moreError: null
    }
  },
  mounted () {
    this.watchSentinel();
  },
  beforeUnmount () {
    if (this.moreObserver) this.moreObserver.disconnect();
  },
  computed: {
    movieHatTitle () {
      return this.$store.state.movieHatTitle;
    },
    searchResults () {
      return this.$store.state.movieChoices;
    },
    canLoadMore () {
      return hasMore(this.$store.state.movieSearch);
    },
    buttonText () {
      if (this.noteValue) {
        return "Add note";
      } else {
        return "No note";
      }
    }
  },
  methods: {
    // Starts loading the next batch a screen before the end of the list.
    watchSentinel () {
      if (typeof IntersectionObserver === 'undefined') return;
      this.moreObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !this.moreError) this.loadMore();
      }, { rootMargin: '0px 0px 600px 0px' });
      this.$nextTick(() => {
        if (this.$refs.moreSentinel) this.moreObserver.observe(this.$refs.moreSentinel);
      });
    },
    async loadMore () {
      const search = this.$store.state.movieSearch;
      if (this.loadingMore || this.message || !hasMore(search)) return;
      this.loadingMore = true;
      this.moreError = null;

      try {
        const shownIds = (this.searchResults || []).map((movie) => movie.id);
        const { batch, search: next } = await nextBatch(search, { shownIds });
        await addStreamers(batch);
        this.$store.commit('setMovieSearch', next);
        this.$store.commit('setMovieChoices', [...(this.searchResults || []), ...batch]);
      } catch (error) {
        console.error(error);
        this.moreError = "More results didn't load. Try again.";
      } finally {
        this.loadingMore = false;
      }

      // The sentinel is re-rendered (or gone) after a batch; watch it anew.
      // If it is still in view, the observer fires again and loads the next.
      if (this.moreObserver) {
        this.moreObserver.disconnect();
        this.$nextTick(() => {
          if (this.$refs.moreSentinel) this.moreObserver.observe(this.$refs.moreSentinel);
        });
      }
    },
    isMovieAlreadyInHat (movie) {
      if (!this.$store.state.movieHat.length) {
        return false;
      }

      const ids = this.$store.state.movieHat.map((entry) => entry.id);

      if (ids.includes(movie.id)) {
        return ids.includes(movie.id);
      }

      return false;
    },
    setTimer (milliseconds) {
      const speed = 50;

      const timerInterval = setInterval(() => {
        if (this.timer < 0) {
          clearInterval(timerInterval)
        }
        this.timer = this.timer - (speed / milliseconds * 100);
      }, speed);
    },
    async addToHat (movie) {
      this.loading = true;
      this.chosenMovie = movie;

      if (this.isMovieAlreadyInHat(movie)) {
        this.showMessage(
          `${this.chosenMovie.title} is already in the hat.`,
          4000,
          this.returnHome
        );

        return;
      }

      if (!this.$store.state.dbKeyForHatTitle) {
        // Through the index, not by listing the title: once the rules are
        // on, access is granted per hat and the title level is unreadable.
        const resolved = await resolveHatKey(this.$store.state.movieHatTitle, this.$store.state.email);

        if (!resolved) {
          return;
        }

        this.$store.commit("setDbKeyForHatTitle", resolved);
      }

      const dbKey = this.$store.state.dbKeyForHatTitle;

      const entry = { ...slimHatMovie(movie), timeStamp: Date.now(), addedBy: this.$store.state.name };
      const post = await dbPost(`hats/${this.movieHatTitle}/${dbKey}/movies`, entry);

      if (post) {
        this.entryKey = post.name;
        this.loading = false;

        // We know what was saved; no need to download the whole hat again.
        this.$store.commit('setMovieHat', hatWithAdded(this.$store.state.movieHat, entry, post.name));

        this.showNoteField = true;

        this.showMessage(
          `${this.chosenMovie.title} was added to the hat.`,
          -1,
          this.addNoteToMovieAndGoHome
        );
      } else {
        this.showMessage(
          `${this.chosenMovie.title} didn't save. Try adding it again.`,
          6000
        );
      }
    },
    async addNoteToMovieAndGoHome () {
      if (this.noteValue) {
        const dbKey = this.$store.state.dbKeyForHatTitle;

        // A PATCH merges, so the note alone is enough; no read first.
        await dbPatch(`hats/${this.movieHatTitle}/${dbKey}/movies/${this.entryKey}`,
          { note: this.noteValue }
        );
      }
      this.returnHome();
    },
    returnHome () {
      this.$router.push('/');
    },
    showMessage (message, delay, callBack) {
      delay = delay || 30000;

      this.message = message;

      if (delay > 0) {
        this.setTimer(delay - 100);

        setTimeout(() => {
          this.message = null;
          if (callBack) {
            callBack();
          }
        }, delay);
      } else {
        this.showTimer = false;
      }
    },
    truncate (string) {
      if (string.length > 15) {
        return `${string.substr(0, 13)}...`;
      } else {
        return string;
      }
    }
  },
}
</script>

<style lang="scss">
  .pick-a-movie {
    max-width: 1040px;
    padding: 20px 16px 48px;

    .movie-added {
      row-gap: 16px;

      .image-wrapper {
        background: #fff;
        border: 10px solid var(--mh-frame);
        box-shadow: var(--mh-hang), var(--mh-lip);
        max-width: 240px;
        padding: 14px;
      }

      p {
        color: var(--mh-ink);
        font-size: 1.25rem;
        font-weight: 700;
        margin: 8px 0 0;
        text-align: center;
        text-wrap: balance;
      }

      .note-input {
        max-width: 480px;
      }

      .progress-bar {
        background-color: var(--mh-ink);
      }
    }

    .more-results {
      align-items: center;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 20px;

      .more-results__error {
        color: var(--mh-soft);
        margin: 0;
      }
    }

    // Choices, not art: rounded cards, no frames. Three across on a phone,
    // as many as fit on anything wider.
    .movies {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      list-style: none;
      margin: 16px 0 0;

      @media (min-width: 576px) {
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      }

      .card {
        cursor: pointer;
        overflow: hidden;

        .info {
          padding: 8px;
        }

        .card-text {
          display: flex;
          flex-direction: column;
          font-size: 0.8rem;
          line-height: 1.25;
        }

        .result-title {
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .result-year {
          color: var(--mh-soft);
        }

        .streaming-providers {
          margin-top: 6px;

          .service-type {
            align-items: center;
            display: flex;
            gap: 4px;
            margin-top: 4px;

            .icon {
              color: var(--mh-soft);
              display: flex;
              flex-shrink: 0;
            }

            ul {
              column-gap: 4px;
              display: flex;
              flex-wrap: wrap;
              margin: 0;
              padding: 0;
              row-gap: 4px;

              .streaming-provider {
                display: flex;

                .streamer-logo {
                  border-radius: 4px;
                  height: 18px;
                  width: 18px;
                }
              }
            }
          }
        }
      }
    }
  }
</style>
