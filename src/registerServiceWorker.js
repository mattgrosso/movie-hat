/* eslint-disable no-console */

import { register } from 'register-service-worker'
import { swRegistrationErrorHooks } from './utils/swRegistrationError.js'

if (process.env.NODE_ENV === 'production') {
  const errorHooks = swRegistrationErrorHooks()
  register(`${process.env.BASE_URL}service-worker.js`, {
    ready () {
      console.log(
        'App is being served from cache by a service worker.\n' +
          'For more details, visit https://goo.gl/AFskqB'
      )
    },
    registered (registration) {
      console.log('Service worker has been registered.')
      errorHooks.registered(registration)
      // Kept so a bug report can say what the worker was doing
      // (utils/bugReports.js). The registration object stays live.
      window.__swRegistration = registration
    },
    cached () {
      console.log('Content has been cached for offline use.')
    },
    updatefound () {
      console.log('New content is downloading.')
    },
    updated () {
      // A new worker has installed. This used to raise the update notice
      // directly - and before that, reload unconditionally (Cinema Roll
      // learned better in July 2026). Neither is right: a worker that sits
      // waiting fires this on EVERY load, so the notice came back after
      // every Refresh even with the phone already running what's live
      // (Movie Hat bug report, 2026-12-21: "I click the refresh button and
      // it doesn't go away"). Now it only asks App.vue to compare the
      // running app with the live one; that comparison alone decides
      // whether there is anything new.
      console.log('New content is available.');
      window.__appUpdate = { ...(window.__appUpdate || {}), workerUpdatedAt: Date.now() }
      window.dispatchEvent(new Event('sw-updated'))
    },
    offline () {
      console.log('No internet connection found. App is running in offline mode.')
    },
    error (error) {
      errorHooks.error(error)
    }
  })
}
