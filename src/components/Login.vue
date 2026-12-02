<template>
  <div class="login">
    <h2 class="mh-title">Sign in to open your hats</h2>
    <button @click="login" :disabled="signingIn" class="btn btn-primary btn-lg google-signin-button">
      Sign in with Google
    </button>
    <p v-if="message" class="login-message text-center">{{ message }}</p>
    <!-- The bug button is in the menu, and there is no menu until you are
         signed in. The report that put it on this screen was a sign-in
         failure, which can only be reported from here. -->
    <button type="button" class="btn btn-link btn-sm login-bug" @click="reportBug">Report a bug</button>
  </div>
</template>

<script>

export default {
  data () {
    return { signingIn: false, message: null };
  },
  // The remembered email and name are restored by the store at creation —
  // the old restore-from-localStorage hook here ran too late for any route
  // that rendered before this component did.
  mounted () {
    // Automated-testing sign-in: /#/?testToken=<custom token>, minted by
    // `yarn mint-hat-token` for the tester account (Cinema Roll's pattern).
    // Only Admin-SDK tokens pass, so this cannot reach a real account.
    //
    // Read from location.hash, not $route: this component renders outside
    // <router-view>, so it mounts before the router has resolved the
    // initial navigation and $route.query is still empty.
    const queryString = window.location.hash.split('?')[1] || '';
    const testToken = new URLSearchParams(queryString).get('testToken');
    if (testToken) {
      this.$store.dispatch('loginWithTestToken', testToken)
        .then(() => this.$router.replace({ query: {} }))
        .catch((error) => console.error('Test token sign-in failed', error));
    }
  },
  methods: {
    // Presses BugReportButton's hidden button (it lives in Header.vue).
    reportBug () {
      document.querySelector('.bug-report-trigger')?.click();
    },
    // Off while Google's window is open: a second tap opened another window
    // and cancelled the first (Sentry, 2026-10-26).
    async login () {
      if (this.signingIn) return;
      this.signingIn = true;
      this.message = null;
      try {
        this.message = await this.$store.dispatch('login');
      } finally {
        this.signingIn = false;
      }
    }
  }
}
</script>

<style>
.login {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 2.5rem 1rem;
}

.login-message {
  margin: 0;
  max-width: 24rem;
}

.login-bug {
  margin-top: 1.5rem;
}
</style>
