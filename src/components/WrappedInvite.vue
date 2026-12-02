<template>
  <!-- Wrapped is the one thing in the app nobody goes looking for (Matt,
       2026-12-02: "for that sort of special occasion, we need to have a good
       way to present it as an exciting thing"). So in December and January
       the home screen hangs a lit sign for it, the only dark thing on the
       wall. Once it has been opened it steps back to a line of text. -->
  <div class="wrapped-invite" :class="{ 'is-seen': seen }">
    <button v-if="!seen" type="button" class="wrapped-invite__sign" @click="open">
      <span class="wrapped-invite__name">
        <span class="wrapped-invite__year">{{ year }}</span>
        <span class="wrapped-invite__word">Wrapped</span>
      </span>
      <span class="wrapped-invite__go">Open it</span>
    </button>
    <button v-else type="button" class="wrapped-invite__again" @click="open">
      Your {{ year }} Wrapped
    </button>
  </div>
</template>

<script>
// Remembered per hat and year on this device only: it decides how loudly to
// offer something, nothing more.
const seenKey = (hat, year) => `wrappedSeen:${hat}:${year}`;

export default {
  props: {
    year: { type: Number, required: true }
  },
  data () {
    return { seen: false };
  },
  computed: {
    hatName () {
      return this.$store.state.movieHatTitle || 'the hat';
    }
  },
  created () {
    try {
      this.seen = window.localStorage.getItem(seenKey(this.hatName, this.year)) === '1';
    } catch {
      this.seen = false;
    }
  },
  methods: {
    open () {
      try {
        window.localStorage.setItem(seenKey(this.hatName, this.year), '1');
      } catch {
        // Private mode: it just stays loud.
      }
      this.$router.push('/wrapped');
    }
  }
};
</script>

<style lang="scss">
.wrapped-invite {
  margin: 14px auto 0;
  max-width: 560px;
  padding: 0 16px;

  &.is-seen {
    margin-top: 6px;
    text-align: center;
  }

  // One short row (Matt, 2026-12-02, of the first, four-line sign: "too
  // large. It's really dominating the screen right now."). Still the only
  // dark thing on the wall, which is enough to get it noticed.
  .wrapped-invite__sign {
    align-items: center;
    background: var(--mh-frame);
    border: 0;
    border-radius: var(--mh-radius);
    color: #fff;
    display: flex;
    gap: 12px;
    justify-content: space-between;
    min-height: 48px;
    padding: 6px 8px 6px 14px;
    width: 100%;
  }

  .wrapped-invite__name {
    align-items: baseline;
    display: flex;
    gap: 8px;
    min-width: 0;
  }

  .wrapped-invite__year {
    color: rgba(255, 255, 255, 0.85);
    font-size: 0.85rem;
    font-weight: 700;
  }

  .wrapped-invite__word {
    animation: wrapped-sign-on 2.4s ease-out 0.3s backwards;
    color: var(--mh-neon);
    font-family: "Monoton", cursive;
    font-size: 1.3rem;
    line-height: 1;
    text-shadow: 0 0 12px rgba(185, 205, 176, 0.5);
  }

  .wrapped-invite__go {
    background: var(--mh-neon);
    border-radius: 6px;
    color: var(--mh-frame);
    flex-shrink: 0;
    font-size: 0.85rem;
    font-weight: 800;
    padding: 7px 14px;
  }

  .wrapped-invite__sign:active .wrapped-invite__go {
    background: #fff;
  }

  .wrapped-invite__again {
    background: none;
    border: 0;
    color: var(--mh-blue-dark);
    font-size: 0.85rem;
    font-weight: 700;
    min-height: 40px;
    padding: 0 8px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    .wrapped-invite__word {
      animation: none;
    }
  }
}

// A neon tube catching: two stutters, then on.
@keyframes wrapped-sign-on {
  0% { opacity: 0.15; text-shadow: none; }
  8% { opacity: 1; }
  12% { opacity: 0.2; text-shadow: none; }
  22% { opacity: 1; }
  27% { opacity: 0.35; text-shadow: none; }
  40%, 100% { opacity: 1; }
}
</style>
