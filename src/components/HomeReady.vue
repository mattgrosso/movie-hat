<template>
  <!-- "Dune is ready to watch" on the home screen (report of 2026-12-03:
       the notification opened the home screen, which said nothing about the
       movie). Your own requests that landed in the last day; each goes once
       closed or opened in Plex, here or on the request screen. See
       freshlyReady in utils/requestMovie.js. -->
  <section v-if="ready.length" class="home-ready">
    <div v-for="row in ready" :key="row.tmdbId" class="home-ready__card">
      <button type="button" class="home-ready__close" aria-label="Close" @click="dismiss(row)">✕</button>
      <p class="home-ready__title">{{ readyHeadline(row) }}</p>
      <a :href="plexHref" class="btn home-ready__plex" @click="leaveForPlex(row)">Watch in Plex</a>
    </div>
  </section>
</template>

<script>
import { freshlyReady, dismissReadyCard, readyHeadline, plexUrl } from '../utils/requestMovie.js';

export default {
  name: 'HomeReady',
  props: {
    // tmdbId → request row, as Hat.vue read it. Null when not in yet.
    requests: { type: Object, default: null }
  },
  data () {
    return {
      plexHref: plexUrl(),
      // Closed this visit. Also remembered on the device (dismissReadyCard),
      // which is what keeps them closed next time.
      closed: []
    };
  },
  computed: {
    ready () {
      return freshlyReady(this.requests, this.$store.state.email)
        .filter((row) => !this.closed.includes(row.tmdbId));
    }
  },
  methods: {
    readyHeadline,
    dismiss (row) {
      dismissReadyCard(row.tmdbId);
      this.closed.push(row.tmdbId);
    },
    // After the tap has opened Plex, so the link isn't pulled out from under it.
    leaveForPlex (row) {
      setTimeout(() => this.dismiss(row), 0);
    }
  }
};
</script>

<style lang="scss">
.home-ready {
  margin: 0 auto 12px;
  max-width: 640px;
  padding: 0 16px;

  &__card {
    background: var(--mh-panel);
    border-radius: 10px;
    margin-bottom: 8px;
    padding: 0.85rem 2.25rem 0.85rem 1rem;
    position: relative;
  }

  &__close {
    background: none;
    border: 0;
    color: var(--mh-soft);
    font-size: 1rem;
    line-height: 1;
    padding: 0.5rem;
    position: absolute;
    right: 0.25rem;
    top: 0.25rem;
  }

  &__title {
    color: var(--mh-ink);
    font-size: 1rem;
    font-weight: 600;
    margin-bottom: 0.6rem;
  }

  // Plex's own orange, as on the request screen: "this goes to Plex".
  &__plex {
    background: #e5a00d;
    border: none;
    color: #1f1f1f;
    font-weight: 700;

    &:hover,
    &:active { background: #cc8e0b; color: #1f1f1f; }
  }
}
</style>
