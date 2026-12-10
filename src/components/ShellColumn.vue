<template>
  <nav class="shell-column" aria-label="Movie Hat">
    <div class="shell-column__name">Movie Hat</div>
    <button type="button" class="shell-band shell-band--add" :class="{ 'is-on': searchOpen }" @click="toggleSearch">Add<br>a movie</button>
    <button type="button" class="shell-band shell-band--draw" :disabled="!canDraw" @click="draw">Draw<br>a movie</button>
    <button type="button" class="shell-band shell-band--hats" :class="{ 'is-on': path === '/hat-list' }" @click="go('/hat-list')">Hats</button>
    <button type="button" class="shell-band shell-band--stats" :class="{ 'is-on': path === '/stats' }" :disabled="!$store.state.movieHatTitle" @click="go('/stats')">Stats</button>
    <button type="button" class="shell-band shell-band--request" :class="{ 'is-on': path === '/request' }" :disabled="!$store.getters.mayRequestMovies" @click="openRequests">Requests</button>
    <button type="button" class="shell-band shell-band--menu" aria-label="Menu" @click.stop="toggleMenu">
      <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path fill-rule="evenodd" d="M2.5 12a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5"/>
      </svg>
    </button>
    <button type="button" class="shell-band shell-band--home" :disabled="isHome" @click="go('/')">Home</button>
  </nav>
</template>

<script>
// The phone's column as the navigation. ONLY inside the iOS shell on the Duo
// (App.vue mounts it only there; styles in assets/shell.css behind
// html.native-shell.shell-column). The page reaches under the phone's own
// status column there, so what the three-line menu and the top row held
// stands in it as bands, each always in the same spot (Matt, 2026-12-10:
// "instead of being hidden in a hamburger menu they could be on the edge …
// one button that's add to the hat and one button that's draw from the hat"):
//
//   Add a movie   slides the search box out from the column, ready to type
//   Draw a movie  presses the home screen's own Draw button
//   Hats, Stats, Requests   the places the menu went
//   the three lines         the rest of the menu (the bell, the bug button,
//                           signing out), opened beside the column
//   Home          last; it rests while you are home
//
// A band that can't be used right now rests in place; none ever leaves, so
// the others never move. The column starts below the phone's status items
// wherever they reach (--shell-status, measured by the shell: a live
// activity pushes them down).
import { Dropdown } from 'bootstrap';
import { REQUESTS_HOME_EVENT } from '../utils/requestMovie.js';

const OPEN = 'shell-search-open';
const box = () => document.querySelector('#header-lead input');

export default {
  name: 'ShellColumn',
  data () {
    return { searchOpen: false };
  },
  computed: {
    path () {
      return this.$route?.path || '/';
    },
    isHome () {
      return this.path === '/';
    },
    canDraw () {
      return Boolean(this.$store.state.movieHatTitle) && this.$store.getters.hatIsFresh !== false;
    }
  },
  watch: {
    // Leaving home takes the search box with it.
    path () {
      if (!this.isHome) this.setSearch(false);
    }
  },
  mounted () {
    document.addEventListener('focusout', this.onFocusOut);
  },
  beforeUnmount () {
    document.removeEventListener('focusout', this.onFocusOut);
    document.documentElement.classList.remove(OPEN);
  },
  methods: {
    go (to) {
      if (this.path !== to) this.$router.push(to);
    },
    /** Home first if we aren't there, then `then` once its screen is up. */
    async home (then) {
      if (!this.isHome) {
        await this.$router.push('/');
        await this.$nextTick();
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      then();
    },
    setSearch (open) {
      this.searchOpen = open;
      document.documentElement.classList.toggle(OPEN, open);
    },
    toggleSearch () {
      if (this.searchOpen) {
        box()?.blur();
        this.setSearch(false);
        return;
      }
      // On home the box is already there: focus it inside the tap, or iOS
      // won't raise the keyboard.
      if (this.isHome) {
        this.setSearch(true);
        box()?.focus();
        return;
      }
      this.home(() => {
        this.setSearch(true);
        box()?.focus();
      });
    },
    // The box slides away once it is left empty.
    onFocusOut (event) {
      if (!this.searchOpen || !event.target?.closest?.('#header-lead')) return;
      setTimeout(() => {
        const input = box();
        if (!input || (document.activeElement !== input && !input.value)) this.setSearch(false);
      }, 250);
    },
    draw () {
      this.setSearch(false);
      this.home(() => document.querySelector('.draw-movie > .btn:not(:disabled)')?.click());
    },
    openRequests () {
      if (this.path === '/request') window.dispatchEvent(new Event(REQUESTS_HOME_EVENT));
      else this.$router.push('/request');
    },
    // The rest of the menu is Header.vue's own dropdown, opened from here.
    toggleMenu () {
      const toggle = document.querySelector('.header-menu__toggle');
      if (toggle) Dropdown.getOrCreateInstance(toggle).toggle();
    }
  }
};
</script>
