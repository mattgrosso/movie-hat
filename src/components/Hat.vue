<template>
  <div class="hat col-12">
    <!-- The search box sits in the row under the logo, beside the menu
         (Header.vue owns the row). Its Add button appears once there is
         text, and Draw steps back to an outline until the box is empty. -->
    <Teleport to="#header-lead">
      <AddMovie/>
    </Teleport>
    <!-- Only in the iOS shell on the Duo, and only while the phone has its
         right-hand column (shell.css shows it under .shell-column): the logo
         and the row under it are gone then (the column holds what they did),
         so home opens on the hat itself, framed like the logo was. The open
         Duo held upright has its clock along the top instead, keeps the logo,
         and so keeps the plain count below, not a second sign (2026-12-18). -->
    <header v-if="inShell" class="hat-plaque">
      <h1 class="hat-plaque__frame"><span class="hat-plaque__name">{{ plaqueName }}</span></h1>
      <p v-if="plaque" class="hat-plaque__count">{{ plaque.count }}</p>
      <p v-if="plaque" class="hat-plaque__line">{{ plaque.line }}</p>
    </header>
    <HomeReady :requests="requests"/>
    <DrawMovie/>
    <p class="current-count">
      <span v-if="moviesInHat === 1">1 movie in {{ hatName }}</span>
      <span v-else>{{ moviesInHat || 0 }} movies in {{ hatName }}</span>
    </p>
    <WrappedInvite v-if="showWrappedInvite" :year="wrappedYearLabel"/>
    <History v-if="showHistory" ref="history" :requests="requests"/>
    <div class="back-to-top" :class="{hidden: !showBackToTop}" @click="scrollToTop">
      <span>Back to top</span>
    </div>
  </div>
</template>

<script>
import AddMovie from "./AddMovie.vue";
import DrawMovie from "./DrawMovie.vue";
import WrappedInvite from "./WrappedInvite.vue";
import History from "./History.vue";
import HomeReady from "./HomeReady.vue";
import { dbGet } from '../store/db.js';
import { awaitingAny, listenForForeground } from '../utils/requestMovie.js';
import { isWrappedSeason, wrappedYear } from "../assets/javascript/wrapped.js";
import { isNativeShell } from '../utils/houseShell.js';
import { plaqueWords } from '../utils/hatPlaque.js';

export default {
  components: {
    AddMovie,
    DrawMovie,
    WrappedInvite,
    History,
    HomeReady
  },
  data () {
    return {
      inShell: isNativeShell(),
      showBackToTop: false,
      // tmdbId → request row, read once for the history's request buttons
      // and the "ready to watch" card (requesters only — the rules let
      // nobody else list the node). Null until it's in.
      requests: null,
      loadingRequests: false,
      stopListeningForForeground: null
    }
  },
  async mounted () {
    // Wait out the router's initial navigation: a push made while it is
    // still resolving gets overridden by it, which silently swallowed this
    // redirect on a cold load.
    await this.$router.isReady();

    // The remembered default hat is restored by the store itself now.
    if (!this.$store.state.movieHatTitle) {
      this.$router.push("/hat-list");
      return;
    }

    // Tapping a hat on the hats list has just loaded it; don't read it twice.
    this.$store.dispatch('getHat', { reuseFresh: true });
  },
  created () {
    window.addEventListener('scroll', this.handleScroll);
    // Back in front of someone — maybe from the "ready" notification while
    // the app sat on this screen. Read requests again only when something of
    // theirs was still on its way; otherwise there is no news to fetch.
    //
    // The hat is followed live (hatLive.js), but iPhone drops that line while
    // the app sleeps, so coming back also reads the hat once — skipped when
    // a copy landed in the last 30 seconds.
    this.stopListeningForForeground = listenForForeground(() => {
      this.$store.dispatch('getHat', { reuseFresh: true });
      if (awaitingAny(this.requests, this.$store.state.email)) this.loadRequests();
    });
  },
  unmounted () {
    window.removeEventListener('scroll', this.handleScroll);
    this.stopListeningForForeground?.();
  },
  watch: {
    // Watches the GETTER, not the email: the approved-user half of the
    // answer arrives asynchronously with the `siteUsers` row, after the
    // email is already set.
    requestsAllowed: {
      immediate: true,
      handler (allowed) {
        if (allowed) this.loadRequests();
        else this.requests = null;
      }
    }
  },
  computed: {
    // Whether this account may read the `requests` node at all. Two ways to
    // qualify (the hard-coded three, or an approved `siteUsers` row) and the
    // store getter is the one place that knows both.
    requestsAllowed () {
      return this.$store.getters.mayRequestMovies;
    },
    showHistory () {
      return this.$store.state.history ? this.$store.state.history.length : false;
    },
    moviesInHat () {
      return this.$store.state.movieHat?.length;
    },
    hatName () {
      return this.$store.state.movieHatTitle || 'the hat';
    },
    plaqueName () {
      return this.$store.state.movieHatTitle || 'Movie Hat';
    },
    // Null until the hat has been read, so it never says "empty" while loading.
    plaque () {
      return plaqueWords(this.moviesInHat);
    },
    // The app volunteers Wrapped only around year's end — "something that
    // would show up at the end of the year." /wrapped is always reachable.
    showWrappedInvite () {
      return isWrappedSeason() && Boolean(this.$store.state.history?.length);
    },
    wrappedYearLabel () {
      return wrappedYear();
    }
  },
  methods: {
    async loadRequests () {
      if (this.loadingRequests) return;
      this.loadingRequests = true;
      try {
        this.requests = (await dbGet('requests')) || {};
      } catch (error) {
        // Offline or refused: no buttons and no card, rather than errors.
        // A failed re-read keeps what was already shown.
        console.warn('Could not read movie requests', error);
      } finally {
        this.loadingRequests = false;
      }
    },
    handleScroll () {
      // History only renders when there IS history — on an empty hat this
      // ref is absent and every scroll event used to throw.
      if (!this.$refs.history) {
        this.showBackToTop = false;
        return;
      }

      const historyTop = this.$refs.history.$el.getBoundingClientRect().top;
      if (historyTop < -500) {
        this.showBackToTop = true;
      } else {
        this.showBackToTop = false;
      }
    },
    scrollToTop () {
      window.scroll({
        top: 0,
        behavior: 'smooth'
      });
    }
  },
}
</script>

<style lang="scss">
  .hat {
    padding: 8px 0 32px;
    position: relative;

    .current-count {
      color: var(--mh-soft);
      font-size: 0.85rem;
      font-weight: 500;
      margin: 0;
      padding: 0 16px;
      text-align: center;
    }

    .back-to-top {
      background: var(--mh-frame);
      border-bottom-left-radius: var(--mh-radius);
      border-bottom-right-radius: var(--mh-radius);
      color: #fff;
      cursor: pointer;
      display: flex;
      left: 50%;
      max-height: calc(var(--safe-top, 0px) + 44px);
      padding-top: var(--safe-top, 0px);
      position: fixed;
      /* Below the pinned line at the top of the installed app (App.vue). */
      top: var(--top-strip, 0px);
      transform: translateX(-50%);
      transition: 0.25s max-height ease-in-out, 0.25s padding-top ease-in-out;
      overflow: hidden;
      z-index: 1030;

      &.hidden {
        max-height: 0;
        padding-top: 0;
      }

      span {
        font-size: 0.8rem;
        font-weight: 700;
        padding: 8px 24px;
      }
    }
  }
</style>
