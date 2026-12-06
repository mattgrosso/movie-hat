// The real subscribe for hatLive.js: a Firebase Realtime Database listener.
// The SDK signs the socket in with the same Firebase Auth session the rest of
// the app uses, so the hat's membership rules apply exactly as for REST.
import { getDatabase, ref, onValue } from 'firebase/database';

export function subscribeToHat (path, onData, onError) {
  return onValue(
    ref(getDatabase(), path),
    (snapshot) => onData(snapshot.val()),
    onError
  );
}
