<template>
  <nav class="shell-column" aria-label="Movie Hat">
    <div class="shell-column__name">Movie Hat</div>
    <button
      v-for="band in bands"
      :key="band.id"
      type="button"
      class="shell-band"
      :class="[`shell-band--${band.id}`, { 'is-on': band.on }]"
      :aria-current="band.on ? 'page' : null"
      :disabled="band.off || null"
      @click="band.go"
    >
      {{ band.label }}
    </button>
    <button type="button" class="shell-band shell-band--back" :disabled="isHome" @click="$router.back()">Back</button>
  </nav>
</template>

<script>
// The phone's column as the navigation. ONLY inside the iOS shell on the Duo
// (App.vue mounts it only there; styles in assets/shell.css behind
// html.native-shell.shell-column). The page reaches under the phone's own
// status column there, so the places you go stand in it as bands, each
// always in the same spot: Home, Hats, Stats, Requests, and Back last. The
// column starts below the phone's status items wherever they reach
// (--shell-status, measured by the shell: a live activity pushes them down).
// The three-line menu keeps the rarer things (the bell, the bug button,
// signing out).
import { REQUESTS_HOME_EVENT } from '../utils/requestMovie.js';

export default {
  name: 'ShellColumn',
  computed: {
    path () {
      return this.$route?.path || '/';
    },
    isHome () {
      return this.path === '/';
    },
    bands () {
      const go = (to) => () => { if (this.path !== to) this.$router.push(to); };
      const list = [
        { id: 'home', label: 'Home', on: ['/', '/pick-a-movie', '/drawn-movie'].includes(this.path), go: go('/') },
        { id: 'hats', label: 'Hats', on: this.path === '/hat-list', go: go('/hat-list') },
        // Every band keeps its place; one that can't be used right now rests.
        { id: 'stats', label: 'Stats', on: this.path === '/stats', go: go('/stats'), off: !this.$store.state.movieHatTitle },
        { id: 'request', label: 'Requests', on: this.path === '/request', go: () => this.openRequests(), off: !this.$store.getters.mayRequestMovies }
      ];
      return list;
    }
  },
  methods: {
    openRequests () {
      if (this.path === '/request') window.dispatchEvent(new Event(REQUESTS_HOME_EVENT));
      else this.$router.push('/request');
    }
  }
};
</script>
