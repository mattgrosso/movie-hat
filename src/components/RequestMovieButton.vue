<template>
  <div v-if="movie && signedIn" class="request-movie" :class="{ 'request-movie--compact': compact }">
    <!--
      Forcing is a SECOND tap, in the same spot (Matt, 2026-09-25: "the force
      through button should only show up after I've clicked the request
      button and should replace it"). Request first; while the Mac mini is
      holding it for Plex, the spent "Requested" button becomes "Force"
      (Matt, 2026-11-08: "should just say force"). Only for the one account the rules take a force from, and
      not in a compact list, where it would be a second control per row.
    -->
    <button
      v-if="canForceNow && !compact"
      type="button"
      class="btn btn-force"
      title="Bring the VPN up and start the download now, even if somebody is watching Plex"
      @click="force(movie.id)"
    >
      Force
    </button>
    <button
      v-else
      type="button"
      class="btn"
      :class="buttonClass"
      :disabled="!canRequest"
      :title="tooltip"
      @click="request({ tmdbId: movie.id, title: movie.title, release: chosen })"
    >
      <!-- Compact: a small download glyph so the word can stay short.
           bootstrap-icons' CSS isn't loaded, so the SVG rides inline. -->
      <svg v-if="compact" xmlns="http://www.w3.org/2000/svg" width="10" height="10" fill="currentColor" class="bi bi-download" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5"/>
        <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708z"/>
      </svg>
      {{ chosen && canRequest ? 'Request this version' : shownLabel }}
    </button>
    <!-- Cancelling a back order (Matt, 2026-11-23). Two taps: the link,
         then "Yes, cancel" — so a stray tap can't drop a film somebody has
         been waiting weeks for. -->
    <div v-if="canCancelNow && !compact" class="request-movie__cancel">
      <template v-if="confirmingCancel">
        <span>Stop looking for it?</span>
        <button type="button" class="request-movie__cancel-yes" @click="cancel(movie.id); confirmingCancel = false">Yes, cancel</button>
        <button type="button" class="request-movie__cancel-keep" @click="confirmingCancel = false">Keep it</button>
      </template>
      <button v-else type="button" class="request-movie__cancel-chip" @click="confirmingCancel = true">
        Cancel back order
      </button>
    </div>
    <!-- Choose a version (2026-10-15): before requesting, see what versions
         exist and pick one instead of taking whatever Radarr chooses. On a
         film already in the library it offers a REPLACEMENT instead. -->
    <button
      v-if="chosen && canReplace && !compact"
      type="button"
      class="btn btn-request"
      :disabled="requesting"
      @click="request({ tmdbId: movie.id, title: movie.title, release: chosen })"
    >
      Replace the current copy with this version
    </button>
    <p v-if="chosen && canReplace && !compact" class="request-movie__note m-0">It replaces your copy when it arrives. Until then, the one you have stays.</p>
    <button
      v-if="(canRequest || canReplace) && !compact && !noVersions"
      type="button"
      class="btn btn-link btn-sm request-movie__versions-link"
      :aria-expanded="showVersions"
      @click="toggleVersions"
    >
      {{ showVersions ? 'Hide versions' : (chosen ? 'Change version' : (canReplace ? 'Get a different version' : 'Choose a version')) }}
    </button>
    <VersionPanel
      v-if="showVersions && (canRequest || canReplace) && !compact && !noVersions && email"
      :tmdb-id="movie.id"
      :email="email"
      :chosen="chosen && chosen.infoHash"
      @choose="chosen = $event"
    />
    <!-- How far the download has got, once the Mac mini has a number. No
         width transition on purpose: when a raced copy drops out the
         percent can step down, and animating backwards looks broken. -->
    <div v-if="progress && !compact" class="request-movie__progress" :class="{ 'is-held': progress.heldBy }">
      <div
        class="request-movie__bar"
        role="progressbar"
        :aria-valuenow="progress.percent"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Download progress"
      >
        <div class="request-movie__fill" :style="{ width: `${progress.percent}%` }"/>
      </div>
      <span class="request-movie__percent">
        {{ progress.percent }}%<template v-if="progress.timeLeft"> · {{ progress.timeLeft }}</template>
      </span>
    </div>
    <p v-if="error" class="request-movie__error m-0">{{ error }}</p>
    <!-- The note spells out what "Downloading" means; the compact list
         button carries it in its tooltip instead. -->
    <p v-else-if="note && !compact" class="request-movie__note m-0">{{ note }}</p>
  </div>
</template>

<script>
// The "Request this movie" button: one tap asks the Mac mini to add the
// movie to Radarr, and the button then reports what happened — Requested,
// Adding…, Added to library / Already in library, or a failure that can be
// tapped again. All of the logic is in utils/requestMovie.js (shared with
// Cinema Roll); this file is Movie Hat's binding of it to dbGet/dbPut and
// the store's email.
//
// Rendered only for whoever may request: the people in REQUESTER_EMAILS
// (Matt, Seth, Brian) or anyone with an approved `siteUsers` row — a request
// fills the disk on Matt's Mac mini. The database rules enforce the same
// pair, so hiding the button is a courtesy to everyone else, not the
// boundary. Both answers come from the `mayRequestMovies` store getter.
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import VersionPanel from './VersionPanel.vue';
import { useStore } from 'vuex';
import { dbGet, dbPut } from '../store/db.js';
import { useRequestMovie, isValidTmdbId } from '../utils/requestMovie.js';

export default {
  name: 'RequestMovieButton',
  components: { VersionPanel },
  props: {
    movie: { type: Object, default: null },
    // Small and quiet, for a list of many (the home page's drawn movies):
    // text-sized, no box, a download glyph in place of the long label.
    compact: { type: Boolean, default: false },
    // Short labels ("Added" for "Added to library") where the button shares
    // a row with others. Compact implies it.
    short: { type: Boolean, default: false },
    // The row for this movie, when the parent read the whole `requests`
    // node already — `null` for "none". Leave undefined and the button
    // reads its own. This is what keeps a hundred buttons from making a
    // hundred reads on the home page.
    initialRow: { type: Object, default: undefined },
    // The wording before anything has been asked for, where the place calls
    // for its own ("Request from Cineplex" in a poster's details card, Matt,
    // 2026-12-05). Every later state keeps the shared labels.
    idleLabel: { type: String, default: null },
    // No "Choose a version" here: a small card has no room for the panel,
    // and the drawn-movie screen still offers it.
    noVersions: { type: Boolean, default: false }
  },
  setup (props) {
    const store = useStore();
    // The store getter, not owner.mjs directly: since 2026-09-18 there are
    // TWO ways to qualify — the hard-coded three, or an approved `siteUsers`
    // row — and the getter is the one place that knows both.
    const signedIn = computed(() => store.getters.mayRequestMovies);

    const { row, requesting, error, label, note, progress, settled, canRequest, canForceNow, canCancelNow, load, request, force, cancel, stop } = useRequestMovie({
      read: dbGet,
      write: dbPut,
      source: 'movie-hat',
      email: () => store.state.email,
      short: props.compact || props.short
    });

    // Read the row as soon as there is a movie AND it's someone who may
    // request: a request made last week shows its state on arrival.
    watch(
      () => [props.movie?.id, signedIn.value],
      ([tmdbId, ready]) => {
        if (ready && isValidTmdbId(tmdbId)) load(tmdbId, props.initialRow);
        else stop();
      },
      { immediate: true }
    );
    onBeforeUnmount(stop);

    const shownLabel = computed(() => (
      props.idleLabel && !requesting.value && !row.value?.status ? props.idleLabel : label.value
    ));

    const buttonClass = computed(() => {
      const status = row.value?.status;
      if (status === 'exists' || (status === 'added' && settled.value)) return 'btn-success';
      if (status === 'error') return 'btn-danger';
      if (status === 'cancelled') return 'btn-request';
      if (status === 'pending' || status === 'processing' || status === 'added' || requesting.value) return 'btn-secondary';
      // Solid, not outlined: on the drawn-movie page it sits beside a blue
      // Share and a green Home, and an outline on the dark page read as
      // "transparent... doesn't really show up" (report, 2026-09-15).
      return 'btn-request';
    });

    const tooltip = computed(() => {
      const who = row.value?.requestedBy;
      const status = row.value?.status;
      if (status === 'error' && row.value?.error) return String(row.value.error);
      if (who && status && status !== 'error') return [note.value, `Requested by ${who}`].filter(Boolean).join(' ');
      return 'Ask the Mac mini to add this movie to the library';
    });

    // The version panel: opened on purpose (each open asks the Mac mini for
    // a fresh search), and the pick rides on the request.
    const showVersions = ref(false);
    const confirmingCancel = ref(false);
    const chosen = ref(null);
    const email = computed(() => store.state.email || '');
    const toggleVersions = () => { showVersions.value = !showVersions.value; };
    // In the library already (or arrived): a chosen version REPLACES it.
    const canReplace = computed(() => {
      const r = row.value;
      if (!r || requesting.value) return false;
      return r.status === 'exists' || (r.status === 'added' && typeof r.importedAt === 'number');
    });
    // A new movie forgets the last one's choice.
    watch(() => props.movie?.id, () => { showVersions.value = false; chosen.value = null; confirmingCancel.value = false; });
    // Once requested, the panel has done its job.
    watch(row, (r) => { if (r && r.status !== 'error' && r.status !== 'cancelled') showVersions.value = false; });

    return { signedIn, row, requesting, error, label, shownLabel, note, progress, settled, canRequest, canForceNow, canCancelNow, confirmingCancel, request, force, cancel, buttonClass, tooltip, showVersions, chosen, email, toggleVersions, canReplace };
  }
};
</script>

<style lang="scss">
.request-movie {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  width: 100%;

  .btn {
    width: min(100%, 320px);
  }

  // Idle state: the app's one button colour, blue (it was a purple of its own).
  // Press feedback only: a phone keeps :hover stuck after a tap.
  .btn-request,
  .btn-request:disabled {
    background: var(--mh-blue);
    border-color: var(--mh-blue);
    color: #fff;
  }

  .btn-request:active {
    background: var(--mh-blue-dark);
    border-color: var(--mh-blue-dark);
    color: #fff;
  }

  // Amber, not the request purple: it is the same slot's second, bigger
  // lever — pressing it starts a download over the top of whatever somebody
  // is watching. #212529 on #ffc107 is ~11:1.
  .btn-force {
    background: #ffc107;
    border-color: var(--mh-amber);
    color: #212529;
    font-weight: 600;
  }

  .btn-force:active {
    background: #d39e00;
    border-color: #d39e00;
    color: #212529;
  }

  &__versions-link {
    color: var(--mh-blue-dark);
    text-decoration: underline;
    font-size: 0.8rem;
    padding: 0;
  }

  &__cancel {
    align-items: center;
    color: var(--mh-ink);
    display: flex;
    flex-wrap: wrap;
    font-size: 0.8rem;
    gap: 0.5rem;
    justify-content: center;

  }

  // Report, 2026-11-23: the light-purple link was nearly unreadable on the
  // blue. Same chip as the request screen's list: dark tint, white text;
  // "Yes, cancel" solid white; "Keep it" a plain white link.
  &__cancel-chip {
    background: var(--mh-panel);
    border: 0;
    border-radius: var(--mh-radius);
    color: var(--mh-ink);
    font-size: 0.8rem;
    padding: 0.3rem 0.8rem;

    &:active { background: var(--mh-line); }
  }

  &__cancel-yes {
    background: var(--mh-ink);
    border: 0;
    border-radius: var(--mh-radius);
    color: #fff;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.3rem 0.85rem;
  }

  &__cancel-keep {
    background: none;
    border: 0;
    color: var(--mh-ink);
    font-size: 0.8rem;
    padding: 0.25rem 0;
    text-decoration: underline;
  }

  &__error {
    color: var(--mh-amber);
    font-size: 0.75rem;
    text-align: center;
  }

  &__progress {
    align-items: center;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    width: min(100%, 320px);
  }

  &__bar {
    background: var(--mh-line);
    border-radius: 3px;
    height: 6px;
    overflow: hidden;
    width: 100%;
  }

  &__fill {
    background: #4f9b6a;
    height: 100%;
  }

  // Stopped on purpose: the bar greys out and the note says why.
  &__progress.is-held &__fill {
    background: var(--mh-edge);
  }

  &__percent {
    color: var(--mh-soft);
    font-size: 0.7rem;
    font-variant-numeric: tabular-nums;
  }

  &__note {
    color: var(--mh-soft);
    font-size: 0.7rem;
    line-height: 1.3;
    text-align: center;
  }

  // Under a drawn movie's frame on the home page: reads as a caption, not
  // a control, until it's needed. Colour carries the state; the box is
  // gone. Tap target stays 32px tall via padding.
  &--compact {
    gap: 0;

    .btn,
    .btn.btn-request,
    .btn.btn-secondary,
    .btn.btn-success,
    .btn.btn-danger {
      align-items: center;
      background: none;
      border: 0;
      color: var(--mh-soft);
      display: inline-flex;
      font-size: 0.75rem;
      font-weight: 700;
      gap: 0.3em;
      line-height: 1;
      opacity: 1;
      padding: 0.6rem 0.5rem;
      width: auto;

      &:hover:not(:disabled) {
        color: var(--mh-ink);
      }
    }

    .btn.btn-success {
      color: var(--mh-green);
    }

    .btn.btn-danger {
      color: var(--mh-red);
    }

    &__error,
    .request-movie__error {
      font-size: 0.6rem;
    }
  }
}
</style>
