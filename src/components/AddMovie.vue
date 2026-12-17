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
import { addStreamers, newSearch, nextBatch } from '@/utils/movieSearch.js';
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

      let first;
      try {
        first = await nextBatch(newSearch(this.movieTitle.trim()));
      } catch (error) {
        console.error(error);
        this.showMessage("The movie search didn't answer. Try again.", 6000);
        this.loading = false;
        return;
      }

      const choices = first.batch;

      if (!choices.length) {
        this.showMessage(
          `Couldn't find ${this.movieTitle}.`,
          6000
        );

        this.loading = false;
        return;
      }

      await addStreamers(choices);

      this.$store.commit('setMovieSearch', first.search);
      this.$store.commit('setMovieChoices', choices);
      this.loading = false;
      this.$router.push('/pick-a-movie');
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
