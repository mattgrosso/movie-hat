<template>
  <div class="hat col-12">
    <!-- The search box sits in the row under the logo, beside the menu
         (Header.vue owns the row). Typing a title and pressing return is the
         whole of adding a movie, so it has no button of its own. -->
    <Teleport to="#header-lead">
      <AddMovie/>
    </Teleport>
    <DrawMovie/>
    <p class="current-count">
      <span v-if="moviesInHat === 1">1 movie in {{ hatName }}</span>
      <span v-else>{{ moviesInHat || 0 }} movies in {{ hatName }}</span>
    </p>
    <WrappedInvite v-if="showWrappedInvite" :year="wrappedYearLabel"/>
    <History v-if="showHistory" ref="history"/>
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
import { isWrappedSeason, wrappedYear } from "../assets/javascript/wrapped.js";

export default {
  components: {
    AddMovie,
    DrawMovie,
    WrappedInvite,
    History
  },
  data () {
    return {
      showBackToTop: false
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
  },
  unmounted () {
    window.removeEventListener('scroll', this.handleScroll);
  },
  computed: {
    showHistory () {
      return this.$store.state.history ? this.$store.state.history.length : false;
    },
    moviesInHat () {
      return this.$store.state.movieHat?.length;
    },
    hatName () {
      return this.$store.state.movieHatTitle || 'the hat';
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
