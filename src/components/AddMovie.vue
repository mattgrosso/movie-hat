<template>
  <div class="add-movie">
    <form :class="{'has-text': hasText}" @submit.prevent="addMovie">
      <!-- Return on the keyboard sends it (enterkeyhint labels that key
           "search" on a phone). The Add button only shows once there is
           something to add, and the spinner rides on it while searching. -->
      <input
        class="form-control"
        placeholder="Add a movie"
        aria-label="Add a movie: type a title and press return"
        ref="addMovieTitle"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        v-model="movieTitle"
      />
      <button
        v-if="hasText || loading"
        type="submit"
        class="btn btn-primary add-movie__go"
        :disabled="loading"
      >
        <span v-if="loading" class="spinner-border spinner-border-sm" aria-hidden="true"></span>
        <span v-if="loading" class="visually-hidden">Searching</span>
        <span v-else>Add</span>
      </button>
    </form>
    <p v-if="message" class="add-movie__message">{{ message }}</p>
  </div>
</template>

<script>
import { trackEvent } from '@/utils/usage.js';
export default {
  data () {
    return {
      movieTitle: null,
      loading: false,
      message: null,
      showMessageCtas: false
    }
  },
  computed: {
    hasText () {
      return Boolean(this.movieTitle && this.movieTitle.trim());
    }
  },
  watch: {
    hasText: {
      handler (value) {
        this.$store.commit('setAddBoxHasText', value);
      },
      immediate: true
    }
  },
  beforeUnmount () {
    // Leaving home (picking a movie, or anywhere else) hands Draw back.
    this.$store.commit('setAddBoxHasText', false);
  },
  methods: {
    async addMovie () {
      if (!this.movieTitle || !this.movieTitle.trim() || this.loading) return;
      trackEvent('movie-added');
      this.loading = true;

      let results = [];
      try {
        const response = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${process.env.VUE_APP_TMDB_API_KEY}&language=en-US&query=${encodeURIComponent(this.movieTitle)}`);
        const data = await response.json();
        results = data.results || [];
      } catch (error) {
        console.error(error);
        this.showMessage("The movie search didn't answer. Try again.", 6000);
        this.loading = false;
        return;
      }

      const choices = results.map((result) => {
        return {
          id: result.id,
          popularity: result.popularity,
          // What the film was MADE in, for the "subtitled" caption on the
          // draw screen (utils/movieLanguage.js). Stored rather than looked
          // up later: it never changes, and it costs nothing here.
          original_language: result.original_language,
          poster_path: result.poster_path,
          release_date: result.release_date,
          title: result.title,
          vote_average: result.vote_average,
          vote_count: result.vote_count
        }
      });

      choices.sort(this.sortByVotes);

      if (!choices.length) {
        this.showMessage(
          `Couldn't find ${this.movieTitle}.`,
          6000
        );

        this.loading = false;
        return;
      }

      if (choices.length > 12) {
        choices.length = 12;
      }

      // All the provider lookups at once — running them one at a time was
      // most of what the search spinner was waiting on.
      await Promise.all(choices.map(async (movie) => {
        const USProviders = await this.getStreamingProviders(movie.id);

        if (!USProviders) {
          movie.streamers = null;
          return;
        }

        const shortNamed = (providers) =>
          providers.filter((provider) => !this.nameTooLong(provider.provider_name)).slice(0, 5);

        const streamers = {};

        if (USProviders.flatrate) {
          streamers.flatrate = shortNamed(USProviders.flatrate);
        }

        if (USProviders.rent) {
          streamers.rent = shortNamed(USProviders.rent);
        }

        movie.streamers = Object.keys(streamers).length ? streamers : null;
      }));

      this.$store.commit('setMovieChoices', choices);
      this.loading = false;
      this.$router.push('/pick-a-movie');
    },
    async getStreamingProviders (id) {
      try {
        const response = await fetch(`https://api.themoviedb.org/3/movie/${id}/watch/providers?api_key=${process.env.VUE_APP_TMDB_API_KEY}`);
        const data = await response.json();
        return data.results?.US || null;
      } catch (error) {
        console.error(error);
        return null;
      }
    },
    nameTooLong (name) {
      return name.split(' ').length > 3;
    },
    sortByVotes (a, b) {
      if (a.vote_count > b.vote_count) {
        return -1;
      }

      if (a.vote_count < b.vote_count) {
        return 1
      }

      return 0;
    },
    showMessage (message, delay, callBack) {
      delay = delay || 30000;

      this.message = message;

      setTimeout(() => {
        this.message = null;
        if (callBack) {
          callBack();
        }
      }, delay);
    }
  },
}
</script>

<style lang="scss">
  .add-movie {
    position: relative;
    width: 100%;

    form {
      align-items: center;
      display: flex;
      gap: 8px;
      position: relative;
    }

    .form-control {
      /* 16px keeps iOS from zooming the page when the box takes focus. */
      font-size: 1rem;
      height: 44px;
      min-width: 0;
      // The browser's own search-field chrome fights the house look.
      -webkit-appearance: none;
      appearance: none;
    }

    .add-movie__go {
      flex-shrink: 0;
      height: 44px;
      min-width: 64px;
    }

    // Under the box, over whatever is below: it comes and goes, and the row
    // should not jump when it does.
    .add-movie__message {
      background: var(--mh-frame);
      border-radius: var(--mh-radius);
      color: #fff;
      font-size: 0.85rem;
      left: 0;
      margin: 6px 0 0;
      padding: 8px 12px;
      position: absolute;
      right: 0;
      top: 100%;
      z-index: 5;
    }
  }
</style>
