// Push notifications (2026-08-28, Matt: "get a notification when somebody
// draws a movie from a hat that you're in"). Ported from Cinema Roll's
// utils/push.js, adapted to this app's REST data layer.
//
// One notification source, event-driven only: a draw. The drawer's client
// announces to the movie-hat-push Lambda right after the draw saves
// (DrawMovie.vue), and the Lambda fans out to every OTHER member of that hat
// who has a device subscribed. No digests, no schedules — a hat with no
// draws is silent.
//
// Subscriptions live at `push/<memberKey>/subscriptions/<id>` (their owner's
// alone to read/write — see generate-hat-rules.mjs; the Lambda reads them
// with admin credentials). Opting in IS having a subscription, and
// unsubscribing this device removes its row.
//
// Since 2026-09-20 there is one preference beside them: a per-hat mute list
// at `push/<memberKey>/mutedHats`, further down this file. The subscription
// is still what makes notifications possible; the mute list only narrows
// which hats use it.
//
// iOS ground rules, learned on Cinema Roll: the Push API only exists inside
// a Home-Screen-installed app, and permission may only be requested from a
// real user tap.

import { getAuth } from 'firebase/auth';
import { dbGet, dbPut, dbDelete } from '../store/db.js';
import { emailToMemberKey } from '../store/memberKey.mjs';
import { clearNativeNotifications, isNativeShell, nativeDevice, nativePushAvailable, requestNativePush, setNativeBadge } from './houseShell.js';

// ---- Inside the iOS shell (ios/) ----
// A web view has no Push API: the shell registers with Apple and its device
// token is saved where a web subscription would be, as { apns, sandbox }; the
// Lambda sends such a row through Apple with the same payload
// (aws-lambda/apnsSend.js). Whether this device is on is remembered here,
// since there is no browser subscription to ask.
const shell = isNativeShell();
const NATIVE_ON = 'moviehat.nativePush';
const nativeOn = () => { try { return localStorage.getItem(NATIVE_ON) === '1'; } catch { return false; } };
const rememberNative = (on) => { try { on ? localStorage.setItem(NATIVE_ON, '1') : localStorage.removeItem(NATIVE_ON); } catch { /* private mode */ } };

export function nativeRecord (device, now = Date.now(), ua = navigator.userAgent) {
  return { id: `sub-apns-${String(device.token).slice(0, 24).toLowerCase()}`, apns: device.token, sandbox: Boolean(device.sandbox), ua, createdAt: now, lastSeenAt: now };
}

export function pushApiConfigured () {
  return Boolean(process.env.VUE_APP_PUSH_API_URL && process.env.VUE_APP_VAPID_PUBLIC_KEY);
}

export function pushSupport () {
  if (shell) return { supported: nativePushAvailable(), standalone: true, needsInstall: false, permission: nativeDevice()?.permission || 'default' };
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  return {
    supported,
    standalone,
    needsInstall: isIOS && !standalone,
    permission: ('Notification' in window) ? Notification.permission : 'unsupported'
  };
}

// djb2 over the endpoint — stable id per device, so re-subscribing updates
// in place instead of accumulating rows.
export function subscriptionId (endpoint) {
  let hash = 5381;
  for (let i = 0; i < endpoint.length; i++) {
    hash = ((hash << 5) + hash + endpoint.charCodeAt(i)) >>> 0;
  }
  return `sub-${hash.toString(36)}`;
}

function urlBase64ToUint8Array (base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function myMemberKey () {
  const email = getAuth().currentUser?.email;
  return emailToMemberKey(email);
}

function subscriptionRecord (subscription, now = Date.now()) {
  const json = subscription.toJSON();
  return {
    id: subscriptionId(json.endpoint),
    endpoint: json.endpoint,
    keys: json.keys,
    ua: navigator.userAgent,
    createdAt: now,
    lastSeenAt: now
  };
}

/** Is THIS device currently subscribed? (Async browser question.) */
export async function deviceSubscribed () {
  try {
    if (shell) return nativeOn() && nativeDevice()?.permission === 'granted';
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    return Boolean(subscription) && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

/** MUST be called from a user tap. Throws human-readable messages. */
export async function subscribeThisDevice () {
  const support = pushSupport();
  if (!support.supported) {
    throw new Error(support.needsInstall
      ? 'Add Movie Hat to your Home Screen first — iOS only allows notifications for installed apps.'
      : 'This browser does not support push notifications.');
  }
  const memberKey = myMemberKey();
  if (!memberKey) throw new Error('Sign in first.');

  if (shell) {
    const native = nativeRecord(await requestNativePush());
    await dbPut(`push/${memberKey}/subscriptions/${native.id}`, native);
    rememberNative(true);
    return native;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notifications are blocked for Movie Hat in this browser\'s settings.');
  }

  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    throw new Error('No service worker registered — push only works on the deployed app.');
  }
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(process.env.VUE_APP_VAPID_PUBLIC_KEY)
  });

  const record = subscriptionRecord(subscription);
  await dbPut(`push/${memberKey}/subscriptions/${record.id}`, record);
  return record;
}

export async function unsubscribeThisDevice () {
  const memberKey = myMemberKey();
  if (shell) {
    const device = nativeDevice();
    rememberNative(false);
    if (memberKey && device?.token) await dbDelete(`push/${memberKey}/subscriptions/${nativeRecord(device).id}`);
    return;
  }
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (subscription) {
    const id = subscriptionId(subscription.endpoint);
    await subscription.unsubscribe().catch(() => {});
    if (memberKey) await dbDelete(`push/${memberKey}/subscriptions/${id}`);
  }
}

// --- Which hats may use it (2026-09-20) -------------------------------------
//
// Report -P20Hn9jIGLCIIRyydRL, Matt: "I should be able to turn on or off
// notifications per hat, not just for the whole app." The bell in the header
// is still the device switch — it holds the browser subscription, and nothing
// arrives at all without it. This is the second dial, one per hat: of the
// hats you're in, which ones are allowed to interrupt you.
//
// Kept as a MUTE list at `push/<memberKey>/mutedHats/<hatKey>: true`, and
// opt-out on purpose. A hat you have never had an opinion about notifies you,
// exactly as every hat did before this existed, and so does one somebody adds
// you to tomorrow — an opt-in list would have silenced everyone's hats the
// moment it deployed, and the silence would have looked like a bug.
//
// The preference belongs to the MEMBER, not the device: it lives beside the
// subscriptions rather than in localStorage, so muting a hat on the phone
// mutes it on the iPad too. The Lambda reads this same path before it sends
// (aws-lambda/push-notify.js) — that is what actually stops the notification;
// the switch below only records the wish.

/** The hat keys this member has muted, as a Set. Empty on any failure. */
export async function mutedHatKeys () {
  const memberKey = myMemberKey();
  if (!memberKey) return new Set();
  try {
    const muted = await dbGet(`push/${memberKey}/mutedHats`);
    return new Set(Object.keys(muted || {}).filter((hatKey) => muted[hatKey]));
  } catch {
    // A preference we can't read is not worth an error banner: the list of
    // switches just renders the default, which is "on".
    return new Set();
  }
}

/** Turn draw notifications for one hat on or off, for every device. */
export async function setHatNotifications (hatKey, on) {
  const memberKey = myMemberKey();
  if (!memberKey) throw new Error('Sign in first.');
  if (!hatKey) throw new Error('No hat to change.');
  const path = `push/${memberKey}/mutedHats/${hatKey}`;
  // Muting writes a row; un-muting removes it, so the absence of a row always
  // means the same thing as it did before any of this shipped.
  if (on) await dbDelete(path);
  else await dbPut(path, true);
}

/**
 * Opening the app clears the icon badge — whatever draws it was counting,
 * the user is now looking at them. Resets both the OS badge and the stored
 * per-member count the Lambda increments (push/<memberKey>/badge), so the
 * next draw starts the count from zero again. Best-effort; never prompts.
 */
export async function clearBadgeOnOpen () {
  try {
    if (shell) setNativeBadge(0);
    navigator.clearAppBadge?.().catch(() => {});
    void closeDeliveredNotifications();
    const memberKey = myMemberKey();
    if (!memberKey || !(await deviceSubscribed())) return;
    await dbPut(`push/${memberKey}/badge`, 0);
  } catch {
    // A failed clear just means the badge lingers until the next open.
  }
}

/**
 * Self-heal on app open: re-save this device's subscription if permission is
 * already granted (repairs rotated endpoints, refreshes lastSeenAt). Never
 * prompts; no-op for devices that never opted in.
 */
export async function refreshSubscriptionIfGranted () {
  try {
    const support = pushSupport();
    if (!support.supported || support.permission !== 'granted') return;
    const memberKey = myMemberKey();
    if (!memberKey) return;
    let record;
    if (shell) {
      const device = nativeDevice();
      if (!nativeOn() || !device?.token) return;
      record = nativeRecord(device);
    } else {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (!subscription) return;
      record = subscriptionRecord(subscription);
    }
    const existing = await dbGet(`push/${memberKey}/subscriptions/${record.id}`);
    if (existing?.createdAt) record.createdAt = existing.createdAt;
    await dbPut(`push/${memberKey}/subscriptions/${record.id}`, record);
  } catch {
    // Best-effort by design — the next app open tries again.
  }
}

async function postToPushApi (route, payload) {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Not signed in.');
  const idToken = await user.getIdToken();
  const response = await fetch(`${process.env.VUE_APP_PUSH_API_URL}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`Push API ${route} failed: ${response.status}`);
  return response.json();
}

/** The bell's long-press/test path — a notification to your own devices. */
export function sendTestNotification () {
  return postToPushApi('/push/test', {});
}

/**
 * Fire-and-forget announce after a draw saves (DrawMovie.vue). The Lambda
 * decides who hears about it (the hat's OTHER members with subscriptions);
 * this never throws — a failed announcement must not taint a saved draw.
 */
export async function announceDraw ({ title, hatKey, movieTitle }) {
  if (!pushApiConfigured()) return;
  try {
    await postToPushApi('/push/drawn', { title, hatKey, movieTitle });
  } catch (error) {
    console.warn('Draw push announcement failed (non-fatal):', error?.message);
  }
}

/**
 * Opening the app also clears what it was told about: every notification
 * still sitting in Notification Center is closed, the same way the badge
 * is. iOS never does this on its own, so they piled up long after the thing
 * they announced had been seen. Best-effort; never prompts.
 */
export async function closeDeliveredNotifications () {
  try {
    if (shell) { clearNativeNotifications(); return; }
    const registration = await navigator.serviceWorker?.getRegistration();
    const notifications = await registration?.getNotifications?.();
    for (const notification of notifications || []) notification.close();
  } catch {
    // No worker yet, or the platform refused: they stay until swiped.
  }
}
