<template>
  <div class="header-wrapper">
    <!-- The gallery wall (2026-12-02). Nothing sits above the logo any more:
         Matt, of the black pills that used to be up there, "I don't like the
         buttons above the banner". The menu is the three lines in the row
         under the logo; the hat's name and the bug button are inside it.

         This line is all that stays pinned: 8px of the wall's colour at
         the very top of the installed app, which stops iOS fading the page
         as it scrolls under the top edge. See --top-strip in App.vue. -->
    <div class="top-edge" aria-hidden="true"></div>
    <div class="header">
      <h1 @click="$router.push('/');">
        <span>
          Movie Hat
        </span>
      </h1>
      <span class="build-stamp" role="button" title="Tap to reload" @click="reloadApp">{{ refreshing ? 'reloading…' : buildStamp }}</span>
    </div>
    <!-- One row under the logo. The home screen puts its search box in the
         left of it (Hat.vue teleports it into #header-lead); every other
         screen gets a way home there instead. -->
    <div class="under-logo">
      <div id="header-lead" class="under-logo__lead">
        <button
          v-if="$store.state.email && !isHome"
          type="button"
          class="under-logo__home"
          @click="$router.push('/')"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
            <path fill-rule="evenodd" d="M11.354 1.646a.5.5 0 0 1 0 .708L5.707 8l5.647 5.646a.5.5 0 0 1-.708.708l-6-6a.5.5 0 0 1 0-.708l6-6a.5.5 0 0 1 .708 0"/>
          </svg>
          Home
        </button>
      </div>
      <div v-if="$store.state.email" class="header-menu dropdown">
        <button
          type="button"
          class="header-menu__toggle"
          data-bs-toggle="dropdown"
          aria-expanded="false"
          :aria-label="pendingAccessCount ? `Menu, ${pendingAccessCount} waiting to be let in` : 'Menu'"
        >
          <!-- Inline, because bootstrap-icons is installed but its CSS is
               never imported. -->
          <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" fill="currentColor" class="bi bi-list" viewBox="0 0 16 16">
            <path fill-rule="evenodd" d="M2.5 12a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5"/>
          </svg>
          <!-- Somebody is waiting on Movie Requests: the alert the access
               pill's count used to carry, now that the pill is folded away. -->
          <span v-if="pendingAccessCount" class="header-menu__dot"></span>
        </button>
        <ul class="dropdown-menu dropdown-menu-end">
          <!-- The hat's name used to be a pill in the top row. It opens the
               hat list, so it reads as that: the name, and what a tap does. -->
          <li>
            <button type="button" class="dropdown-item header-menu__hat" @click="$router.push('/hat-list')">
              <span class="header-menu__hat-name">{{ $store.state.movieHatTitle || 'Your hats' }}</span>
              <span v-if="$store.state.movieHatTitle" class="header-menu__hint">Switch hats</span>
            </button>
          </li>
          <li v-if="$store.state.movieHatTitle">
            <button type="button" class="dropdown-item" @click="$router.push('/stats')">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-graph-up" viewBox="0 0 16 16">
                <path fill-rule="evenodd" d="M0 0h1v15h15v1H0V0Zm14.817 3.113a.5.5 0 0 1 .07.704l-4.5 5.5a.5.5 0 0 1-.74.037L7.06 6.767l-3.656 5.027a.5.5 0 0 1-.808-.588l4-5.5a.5.5 0 0 1 .758-.06l2.609 2.61 4.15-5.073a.5.5 0 0 1 .704-.07Z"/>
              </svg>
              Stats
            </button>
          </li>
          <!-- (The class is for the iOS shell, where the two rows above are
               bands in the phone's column and this rule goes with them.) -->
          <li class="header-menu__after-places"><hr class="dropdown-divider"></li>
          <!-- Draw notifications (2026-08-28). Subscribes THIS device to a
               push whenever someone draws from a hat you're in; tap again to
               unsubscribe. Shown only when the push API is configured; on an
               iOS Safari tab (not installed) the tap explains the Home Screen
               requirement instead of silently failing. The tap IS the
               permission gesture — iOS requires that.

               This is the device switch, and it stayed that: since 2026-09-20
               each hat has its own switch on the hat list, which narrows what
               this delivers rather than replacing it. -->
          <li v-if="showPushBell">
            <button type="button" class="dropdown-item" @click="togglePush">
              <svg v-if="pushOn" xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-bell-fill" viewBox="0 0 16 16">
                <path d="M8 16a2 2 0 0 0 2-2H6a2 2 0 0 0 2 2m.995-14.901a1 1 0 1 0-1.99 0A5 5 0 0 0 3 6c0 1.098-.5 6-2 7h14c-1.5-1-2-5.902-2-7a5 5 0 0 0-4.005-4.901"/>
              </svg>
              <svg v-else xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-bell" viewBox="0 0 16 16">
                <path d="M8 16a2 2 0 0 0 2-2H6a2 2 0 0 0 2 2M8 1.918l-.797.161A4 4 0 0 0 4 6c0 .628-.134 2.197-.459 3.742-.16.767-.376 1.566-.663 2.258h10.244c-.287-.692-.502-1.49-.663-2.258C12.134 8.197 12 6.628 12 6a4 4 0 0 0-3.203-3.92zM14.22 12c.223.447.481.801.78 1H1c.299-.199.557-.553.78-1C2.68 10.2 3 6.88 3 6c0-2.42 1.72-4.44 4.005-4.901a1 1 0 1 1 1.99 0A5 5 0 0 1 13 6c0 .88.32 4.2 1.22 6"/>
              </svg>
              Draw notifications
              <span class="header-menu__hint">{{ pushOn ? 'On' : 'Off' }}</span>
            </button>
          </li>
          <!-- "Request a movie": search all of TMDb and ask for a download,
               without going near a hat. Shown to whoever may request — the
               hard-coded three, or anyone Matt has approved. -->
          <li v-if="canRequestMovies">
            <button type="button" class="dropdown-item" @click="openRequests">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-download" viewBox="0 0 16 16">
                <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5"/>
                <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708z"/>
              </svg>
              Movie requests
            </button>
          </li>
          <!-- The waiting list for the standalone Movie Requests app
               (2026-09-18). Admins only — everybody else never learns the
               screen exists, and the database refuses the read regardless. The
               count is people waiting on a decision; no badge when nobody is. -->
          <li v-if="canApproveAccess">
            <button type="button" class="dropdown-item" @click="$router.push('/access')">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-person-check-fill" viewBox="0 0 16 16">
                <path fill-rule="evenodd" d="M15.854 5.146a.5.5 0 0 1 0 .708l-3 3a.5.5 0 0 1-.708 0l-1.5-1.5a.5.5 0 0 1 .708-.708L12.5 7.793l2.646-2.647a.5.5 0 0 1 .708 0"/>
                <path d="M1 14s-1 0-1-1 1-4 6-4 6 3 6 4-1 1-1 1zm5-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6"/>
              </svg>
              Who gets movie requests
              <span v-if="pendingAccessCount" class="badge rounded-pill text-bg-danger ms-1">{{ pendingAccessCount }}</span>
            </button>
          </li>
          <!-- The way into /peek. Rendered only for the owner, so nobody else is
               offered a button that spoils their own hat. Same caveat as the
               screen it opens: this is a client-side check in a public bundle,
               not a security boundary — see src/assets/javascript/peek.js. -->
          <li v-if="canPeek">
            <button type="button" class="dropdown-item" @click="$router.push('/peek')">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-eye-fill" viewBox="0 0 16 16">
                <path d="M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0"/>
                <path d="M0 8s3-5.5 8-5.5S16 8 16 8s-3 5.5-8 5.5S0 8 0 8m8 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7"/>
              </svg>
              Peek in the hat
            </button>
          </li>
          <!-- The bug button used to be a round black button in the top row.
               It is a menu line now (2026-12-02, the quieter top); the panel
               itself is still BugReportButton's, opened through its own
               hidden button below. -->
          <li>
            <button type="button" class="dropdown-item" @click="reportBug">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-bug-fill" viewBox="0 0 16 16">
                <path d="M4.978.855a.5.5 0 1 0-.956.29l.41 1.352A5 5 0 0 0 3 6h10a5 5 0 0 0-1.432-3.503l.41-1.352a.5.5 0 1 0-.956-.29l-.291.956Q9.1 1 8 1q-1.1 0-2.113.311z"/>
                <path d="M13 6v1H8.5v8.975A5 5 0 0 0 13 11h.5a.5.5 0 0 1 .5.5v.5a.5.5 0 1 0 1 0v-.5a1.5 1.5 0 0 0-1.5-1.5H13V9h1.5a.5.5 0 0 0 0-1H13V7h.5A1.5 1.5 0 0 0 15 5.5V5a.5.5 0 0 0-1 0v.5a.5.5 0 0 1-.5.5zm-5.5 9.975V7H3V6h-.5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 0-1 0v.5A1.5 1.5 0 0 0 2.5 7H3v1H1.5a.5.5 0 0 0 0 1H3v1h-.5A1.5 1.5 0 0 0 1 11.5v.5a.5.5 0 1 0 1 0v-.5a.5.5 0 0 1 .5-.5H3a5 5 0 0 0 4.5 4.975"/>
              </svg>
              Report a bug
            </button>
          </li>
          <li><hr class="dropdown-divider"></li>
          <li>
            <span class="dropdown-item-text header-menu__who text-break">Signed in as {{ $store.state.email }}</span>
          </li>
          <!-- Straight out, no "are you sure" box: it's two taps deep in a
               menu now, which is confirmation enough. -->
          <li>
            <button type="button" class="dropdown-item" @click="logOut">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" class="bi bi-box-arrow-right" viewBox="0 0 16 16">
                <path fill-rule="evenodd" d="M10 12.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v2a.5.5 0 0 0 1 0v-2A1.5 1.5 0 0 0 9.5 2h-8A1.5 1.5 0 0 0 0 3.5v9A1.5 1.5 0 0 0 1.5 14h8a1.5 1.5 0 0 0 1.5-1.5v-2a.5.5 0 0 0-1 0z"/>
                <path fill-rule="evenodd" d="M15.854 8.354a.5.5 0 0 0 0-.708l-3-3a.5.5 0 0 0-.708.708L14.293 7.5H5.5a.5.5 0 0 0 0 1h8.793l-2.147 2.146a.5.5 0 0 0 .708.708z"/>
              </svg>
              Log out
            </button>
          </li>
          <!-- Only in the iOS shell (it carries v-if): the logo that holds
               the build stamp is gone there, so the stamp, which is also
               the reload button, comes here. -->
          <li v-if="inShell">
            <button type="button" class="dropdown-item header-menu__stamp" title="Tap to reload" @click="reloadApp">{{ refreshing ? 'reloading…' : buildStamp }}</button>
          </li>
        </ul>
      </div>
    </div>
    <!-- Hidden: its button is pressed for it by "Report a bug" in the menu
         and on the sign-in screen (see reportBug). The panel it opens is a
         sibling of that button, so hiding the button hides nothing else. -->
    <BugReportButton/>
  </div>
</template>

<script>
import { getAuth, signOut } from 'firebase/auth';
import BugReportButton from './BugReportButton.vue';
import { buildStamp, forceRefresh } from '../utils/buildStamp.js';
import { isOwner } from '../assets/javascript/peek.js';
import { pushApiConfigured, deviceSubscribed, subscribeThisDevice, unsubscribeThisDevice } from '../utils/push.js';
import { pendingList } from '../utils/siteAccess.js';
import { dbGet } from '../store/db.js';
import { REQUESTS_HOME_EVENT } from '../utils/requestMovie.js';
import { isNativeShell } from '../utils/houseShell.js';

export default {
  components: { BugReportButton },
  data () {
    return {
      inShell: isNativeShell(),
      refreshing: false,
      pushOn: false,
      pendingAccessCount: 0,
    };
  },
  async mounted () {
    this.pushOn = await deviceSubscribed();
    this.countPendingAccess();
  },
  watch: {
    // The row arrives asynchronously after sign-in, so the count has to wait
    // for it rather than being read once on mount.
    canApproveAccess (may) {
      if (may) this.countPendingAccess();
      else this.pendingAccessCount = 0;
    }
  },
  computed: {
    showPushBell () {
      return Boolean(this.$store.state.email) && pushApiConfigured();
    },
    canPeek () {
      return isOwner(this.$store.state.email);
    },
    canRequestMovies () {
      return this.$store.getters.mayRequestMovies;
    },
    canApproveAccess () {
      return this.$store.getters.mayApproveAccess;
    },
    // The house build stamp — "v1.7.1 · built Aug 22, 1:32 AM". Was the bare
    // version number; the version alone can't tell you whether the tab in
    // front of you picked up the deploy you just did.
    buildStamp () {
      return buildStamp();
    },
    isHome () {
      return this.$route?.path === '/';
    },
  },
  methods: {
    // BugReportButton owns the panel and its sending; this only presses its
    // (hidden) button. Pressed by id-less query on purpose: the component is
    // shared with other apps and takes no props.
    reportBug () {
      document.querySelector('.bug-report-trigger')?.click();
    },
    // Already there: a push would be ignored, so tell the screen to go back
    // to its list instead.
    openRequests () {
      if (this.$route.path === '/request') window.dispatchEvent(new Event(REQUESTS_HOME_EVENT));
      else this.$router.push('/request');
    },
    // The stamp is the reload button: an installed PWA has no other one.
    reloadApp () {
      this.refreshing = true;
      forceRefresh();
    },
    /**
     * How many people are waiting to be let into Movie Requests. Silent on
     * failure: a refused read means the pill simply carries no badge, which
     * is exactly what "nobody is waiting" looks like — and the only people
     * who can read it are the ones the badge is for.
     */
    async countPendingAccess () {
      if (!this.canApproveAccess) {
        this.pendingAccessCount = 0;
        return;
      }
      try {
        this.pendingAccessCount = pendingList(await dbGet('siteUsers')).length;
      } catch {
        this.pendingAccessCount = 0;
      }
    },
    async togglePush () {
      try {
        if (this.pushOn) {
          await unsubscribeThisDevice();
          this.pushOn = false;
        } else {
          await subscribeThisDevice();
          this.pushOn = true;
        }
      } catch (error) {
        // subscribeThisDevice throws human-readable messages by contract
        // (install hint, blocked permission); the app's error banner is the
        // one message channel every screen already has.
        this.$store.commit('setAppError', error.message);
      }
    },
    async logOut () {
      this.$store.commit('setEmail', null);
      this.$store.commit('setName', null);

      // The part that was missing: without this, Firebase still had a live
      // session, the sign-in gate still saw a user, and "Log Out" closed the
      // modal and did nothing at all.
      try {
        await signOut(getAuth());
      } catch (error) {
        console.error('Sign-out failed', error);
      }
    }
  },
}
</script>

<style lang="scss">
  .header-wrapper {
    /* No box of its own, so the strip below can stay pinned for the whole
       page rather than only while this wrapper is on screen. */
    display: contents;

    .top-edge {
      background-color: var(--mh-wall);
      height: calc(var(--safe-top, 0px) + var(--top-strip, 0px));
      left: 0;
      position: fixed;
      right: 0;
      top: 0;
      z-index: 1020;
    }

    /* The logo and the row under it share one width, so on an iPad or a
       desktop they stay a sign on the wall instead of a banner across it. */
    .header,
    .under-logo {
      margin: 0 auto;
      max-width: 560px;
      padding: 0 16px;
      width: 100%;
    }

    .header {
      /* Starts below the pinned line, so the line covers nothing. */
      padding-top: calc(12px + var(--safe-top, 0px) + var(--top-strip, 0px));
      position: relative;

      /* The frame, the mat, the band: the same three layers as a poster on
         the history wall, with the name where the picture would be. */
      h1 {
        background: #fff;
        border: 10px solid var(--mh-frame);
        box-shadow: var(--mh-hang), var(--mh-lip);
        cursor: pointer;
        font-family: "Monoton", cursive;
        margin: 0;
        padding: 14px;

        span {
          align-items: center;
          background: var(--mh-frame);
          color: var(--mh-neon);
          display: flex;
          /* Scales with the screen so the name never clips on a narrow
             phone, and stops growing once the logo reaches its full width. */
          font-size: clamp(1.7rem, 9.4vw, 3rem);
          justify-content: center;
          line-height: 1;
          padding: 0.75em 0 0.6em;
          white-space: nowrap;
        }
      }

      /* A wide, short screen (an iPad on its side, a laptop): the sign
         gives some of its height back to the page. */
      @media (min-width: 700px) and (max-height: 760px) {
        h1 span {
          padding: 0.45em 0 0.35em;
        }
      }

      /* The house build stamp: present, readable, never competing for
         attention. Tucked under the frame's bottom-right corner. */
      .build-stamp {
        bottom: 0;
        color: var(--mh-soft);
        font-size: 0.55rem;
        font-variant-numeric: tabular-nums;
        position: absolute;
        right: 16px;
        transform: translateY(100%);
        white-space: nowrap;
      }
    }

    .under-logo {
      align-items: center;
      display: flex;
      gap: 10px;
      min-height: 44px;
      padding-top: 16px;

      .under-logo__lead {
        flex: 1;
        min-width: 0;
      }

      .under-logo__home {
        align-items: center;
        background: none;
        border: 0;
        color: var(--mh-ink);
        display: inline-flex;
        font-size: 0.95rem;
        font-weight: 700;
        gap: 4px;
        min-height: 44px;
        padding: 0 8px 0 0;
      }

      .header-menu {
        flex-shrink: 0;
      }

      /* Three plain lines: a 44px square to tap, nothing drawn round it. */
      .header-menu__toggle {
        align-items: center;
        background: none;
        border: 0;
        border-radius: var(--mh-radius);
        color: var(--mh-ink);
        cursor: pointer;
        display: flex;
        height: 44px;
        justify-content: center;
        margin-right: -9px;
        padding: 0;
        position: relative;
        width: 44px;

        &[aria-expanded="true"] {
          background: var(--mh-panel);
        }
      }

      /* People waiting on Movie Requests. */
      .header-menu__dot {
        background: var(--mh-red);
        border: 2px solid var(--mh-wall);
        border-radius: 50%;
        height: 11px;
        position: absolute;
        right: 6px;
        top: 8px;
        width: 11px;
      }

      ul.dropdown-menu {
        max-width: min(86vw, 320px);
        min-width: 232px;
      }

      .dropdown-item {
        align-items: center;
        display: flex;
        font-weight: 500;
        gap: 10px;
        white-space: normal;
      }

      .header-menu__hat {
        justify-content: space-between;
      }

      .header-menu__hat-name {
        font-weight: 800;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .header-menu__hint {
        color: var(--mh-blue-dark);
        flex-shrink: 0;
        font-size: 0.75rem;
        font-weight: 700;
        margin-left: auto;
      }

      .header-menu__who {
        color: var(--mh-soft);
        font-size: 0.75rem;
      }
    }

    /* Pressed for it by the menu; see reportBug. */
    .bug-report-trigger {
      display: none;
    }
  }
</style>
