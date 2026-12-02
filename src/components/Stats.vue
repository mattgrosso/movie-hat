<template>
  <!-- The charts, on a page of their own. They used to unfold on the home
       screen behind a small icon next to the count; the menu's "Stats" comes
       here now, which keeps the home screen to the search box, Draw and the
       wall. -->
  <div class="stats-page">
    <h2 class="mh-title">{{ hatName }} in numbers</h2>
    <div v-if="loading" class="d-flex justify-content-center my-5">
      <div class="spinner-border" role="status">
        <span class="visually-hidden">Loading</span>
      </div>
    </div>
    <p v-else-if="isEmpty" class="mh-note">Nothing to count yet. Add a movie and draw one.</p>
    <Charts v-else/>
  </div>
</template>

<script>
import Charts from './Charts.vue';

export default {
  components: { Charts },
  computed: {
    hatName () {
      return this.$store.state.movieHatTitle || 'The hat';
    },
    loading () {
      return this.$store.state.movieHat === null || this.$store.state.movieHat === undefined;
    },
    isEmpty () {
      return !(this.$store.state.movieHat?.length || this.$store.state.history?.length);
    }
  },
  async mounted () {
    await this.$router.isReady();
    if (!this.$store.state.movieHatTitle) {
      this.$router.push('/hat-list');
      return;
    }
    // Deep-linked or refreshed: the hat may not be loaded yet.
    this.$store.dispatch('getHat', { reuseFresh: true });
  }
};
</script>

<style lang="scss">
.stats-page {
  margin: 0 auto;
  max-width: 1040px;
  padding: 20px 16px 48px;

  .mh-title {
    margin-bottom: 16px;
  }
}
</style>
