// Keeps the current hat in step with the database while Movie Hat is open.
//
// Report of 2026-12-05: "Natalie just drew a movie in our hat, but then when
// I come to Movie Hat, I don't see it as having been drawn." The hat was read
// once, when the home screen mounted, and never again - and an installed app
// brought back to the front doesn't remount anything. So the screen showed
// an old copy until a full reload, and Draw picked from that old copy.
//
// Now the current hat has a live listener (the way Cinema Roll follows its
// movie log): any change from anyone - a draw, an add, a removal, a new
// member - arrives as a fresh copy of the hat and replaces what's on screen.
// The listener follows the current hat: it moves when you switch hats and
// stops when you sign out (or when there is no hat).
//
// This file holds only the bookkeeping, with the database call passed in, so
// the tests can drive it without a socket. src/store/hatLiveDb.js is the real
// subscribe.

/** The hat the store wants followed, or null for "follow nothing". */
export function liveHatTarget (state) {
  if (!state.authUser || !state.movieHatTitle || !state.dbKeyForHatTitle) return null;
  return { title: state.movieHatTitle, hatKey: state.dbKeyForHatTitle };
}

/** A stable identity for a target, so the same hat isn't re-subscribed. */
export function liveHatTargetId (target) {
  return target ? `${target.hatKey}\n${target.title}` : null;
}

/**
 * The database path of a hat for the SDK. Unlike db.js's hatPath (a REST
 * URL, so the title is URL-encoded), the SDK wants the key as stored.
 */
export function liveHatPath (target) {
  return `hats/${target.title}/${target.hatKey}`;
}

/**
 * `subscribe(path, onData, onError)` must return an unsubscribe function.
 * `onHat(target, data)` gets every copy of the followed hat, and never one
 * from a hat that is no longer being followed.
 */
export function createHatLive ({ subscribe, onHat, onError = () => {} }) {
  let currentId = null;
  let unsubscribe = null;

  function follow (target) {
    const id = liveHatTargetId(target);
    if (id === currentId) return;

    if (unsubscribe) {
      try { unsubscribe(); } catch { /* already gone */ }
    }
    unsubscribe = null;
    currentId = id;
    if (!target) return;

    try {
      unsubscribe = subscribe(
        liveHatPath(target),
        (data) => { if (currentId === id) onHat(target, data); },
        (error) => { if (currentId === id) onError(target, error); }
      );
    } catch (error) {
      // A title the SDK won't take as a path (it refuses . # $ [ ]): no live
      // updates for that hat, but the reads on open and on return still work.
      unsubscribe = null;
      onError(target, error);
    }
  }

  return {
    follow,
    stop: () => follow(null),
    get following () { return currentId; }
  };
}
