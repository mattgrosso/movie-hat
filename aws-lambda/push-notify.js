// Push notification sender for Movie Hat (2026-08-28, Matt: "get a
// notification when somebody draws a movie from a hat that you're in").
// Deployed as Lambda `movie-hat-push`. Ported from Cinema Roll's
// aws-lambda/push-notify.js; one notification source and no schedule —
// everything here is event-driven from the drawer's own client:
//
//   POST /push/drawn - the drawer's app announces a saved draw
//                      (DrawMovie.vue). Fans out to every OTHER member of
//                      that hat who has a subscribed device and hasn't muted
//                      that particular hat (`push/<memberKey>/mutedHats`,
//                      2026-09-20).
//   POST /push/test  - a test notification to the caller's own devices.
//
// Plus a sweep, on an EventBridge schedule (`movie-hat-push-sweep`, every
// two minutes, 2026-09-11), which now does three things:
//
//   - A movie request whose download has finished tells the person who asked
//     for it. The Mac mini service that talks to Radarr stamps
//     `requests/<tmdbId>/importedAt` when the file lands; the sweep notifies
//     each such row once and stamps `notifiedAt`. A poll rather than a call
//     from the service, so the service needs no credentials for this Lambda
//     and the two can be deployed without knowing about each other.
//   - Somebody waiting to be let into Movie Requests
//     (request.movie-hat.com, 2026-09-18) tells every admin. Same shape:
//     `siteUsers/<uid>` rows with `status: 'pending'` and no `notifiedAt`.
//     That one goes to MOVIE HAT's subscriptions by preference — the waiting
//     list is a screen in this app now (/#/access), so an admin needs only
//     the one app installed.
//   - Somebody asking for a movie tells every admin (2026-09-18, Matt: "I
//     just want to be notified that somebody made a request and that the
//     system is acting on it"). Purely informational, nothing to approve,
//     and never about an admin's own request. Movie Hat only, for the same
//     reason.
//
// TWO APPS, TWO SETS OF SUBSCRIPTIONS. A push subscription belongs to one
// service worker on one origin, so Movie Hat's live at
// `push/<memberKey>/subscriptions` and Movie Requests' at
// `push/<memberKey>/requestsAppSubscriptions`. Sending to the wrong set is
// not a delivery failure — it delivers, to the wrong app, and on iOS a
// notification whose URL is outside the installed app's scope opens in an
// in-app browser instead of the app (report -P1kJdlGJpzL0at-54jt). So every
// message below names both the subscription set and the origin its
// `navigate` URL belongs to.
//
// Both HTTP routes are gated on a verified Firebase ID token from THIS app's
// project (movie-hat-9c418) - the audience/issuer checks below are what stop
// a valid token from any other Firebase project. /push/drawn additionally
// verifies the caller is a member of the hat they claim to be announcing
// from, so nobody can spray notifications into hats they can't read.
//
// Payloads are declarative web push (`web_push: 8030`); public/push-sw.js
// renders the same JSON on platforms that don't support that. Plain node
// crypto + fetch, web-push as the only dependency.
//
// Env vars: FIREBASE_SA (service-account JSON), VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY, VAPID_SUBJECT.

const crypto = require('crypto');
const webpush = require('web-push');
const { fetchWithRetry } = require('./dbRetry.js');
const { fitNotification } = require('./pushFit.js');
const { isShellRow, sendToShell } = require('./apnsSend.js');

const FIREBASE_PROJECT_ID = 'movie-hat-9c418';
const DATABASE_URL = 'https://movie-hat-9c418-default-rtdb.firebaseio.com';
const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
// The BARE domain, deliberately. One CloudFront distribution serves both
// movie-hat.com and www.movie-hat.com with no redirect between them, so they
// are two separate PWA scopes. Everyone installs from the bare one -- it is
// what the invite email in HatsList.vue tells people to visit, and every bug
// report ever filed came from it -- so a notification pointing at www lands
// OUTSIDE the installed app scope, and iOS answers that by opening the URL
// in an in-app browser instead of handing it to the app. That is report
// -P1kJdlGJpzL0at-54jt: "it brought me to the Movie Hat app, but then it
// seemed to open the like embedded Safari within the Movie Hat app".
const APP_URL = 'https://movie-hat.com';

// The standalone Movie Requests app. Its own origin, its own PWA scope, its
// own subscription set (see the header comment).
const REQUESTS_APP_URL = 'https://request.movie-hat.com';
const MOVIE_HAT_SUBSCRIPTIONS = 'subscriptions';
const REQUESTS_APP_SUBSCRIPTIONS = 'requestsAppSubscriptions';

const ALLOWED_ORIGINS = [
  'https://www.movie-hat.com',
  'https://movie-hat.com',
  'https://request.movie-hat.com',
  'http://localhost:8080',
  'http://localhost:8081'
];

// Mirrors src/store/memberKey.mjs — lowercased, Firebase-forbidden key
// characters replaced. The rules and the app both apply this same transform;
// drifting from it here would fan notifications out to nobody.
const UNSAFE_KEY_CHARACTERS = ['.', '$', '#', '[', ']', '/'];
const emailToMemberKey = (email) => {
  if (typeof email !== 'string' || !email) return null;
  return UNSAFE_KEY_CHARACTERS.reduce(
    (key, character) => key.split(character).join('-'),
    email.trim().toLowerCase()
  );
};

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:mattgrosso@gmail.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
});

let activeOrigin = ALLOWED_ORIGINS[0];
const response = (statusCode, body) => ({
  statusCode,
  headers: corsHeaders(activeOrigin),
  body: JSON.stringify(body)
});

// --- Firebase ID token verification (Cinema Roll's, project id swapped) -----

let certCache = { keys: null, expiresAt: 0 };

const fetchCerts = async () => {
  if (certCache.keys && Date.now() < certCache.expiresAt) return certCache.keys;
  const res = await fetch(FIREBASE_CERT_URL);
  if (!res.ok) throw new Error(`Could not fetch Firebase certs: ${res.status}`);
  const keys = await res.json();
  const maxAge = Number((/max-age=(\d+)/.exec(res.headers.get('cache-control') || '') || [])[1] || 3600);
  certCache = { keys, expiresAt: Date.now() + maxAge * 1000 };
  return keys;
};

const fromBase64Url = (value) =>
  Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

const verifyIdToken = async (authorization) => {
  const token = (authorization || '').replace(/^Bearer\s+/i, '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header;
  let payload;
  try {
    header = JSON.parse(fromBase64Url(parts[0]).toString('utf8'));
    payload = JSON.parse(fromBase64Url(parts[1]).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;

  const certs = await fetchCerts();
  const cert = certs[header.kid];
  if (!cert) return null;

  const signatureValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    crypto.createPublicKey(cert),
    fromBase64Url(parts[2])
  );
  if (!signatureValid) return null;

  // Audience and issuer checks are load-bearing — without them a valid token
  // from ANY Firebase project is accepted.
  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= now) return null;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (!payload.sub) return null;

  return payload;
};

// --- Admin RTDB access via service-account OAuth (Cinema Roll's) ------------

let dbTokenCache = { token: null, expiresAt: 0 };

const toBase64Url = (buf) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const getDbToken = async () => {
  if (dbTokenCache.token && Date.now() < dbTokenCache.expiresAt - 60000) {
    return dbTokenCache.token;
  }
  const sa = JSON.parse(process.env.FIREBASE_SA);
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = toBase64Url(Buffer.from(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  })));
  const signature = toBase64Url(crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claims}`), sa.private_key));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${header}.${claims}.${signature}`
  });
  if (!res.ok) throw new Error(`OAuth token exchange failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  dbTokenCache = { token: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return dbTokenCache.token;
};

// One sweep, one read of each list. The four jobs of a scheduled run each
// asked for `requests` and `siteUsers` themselves, so every two minutes the
// whole requests list came down twice and the roster up to five times
// (2026-12-23). During a sweep the first answer is shared; writes still go
// straight through, and nothing in a sweep reads back what it just wrote.
const SWEEP_SHARED = new Set(['requests', 'siteUsers']);
let sweepReads = null;

const dbGet = async (path) => {
  if (sweepReads && SWEEP_SHARED.has(path)) {
    if (!sweepReads.has(path)) sweepReads.set(path, dbGetFresh(path));
    return sweepReads.get(path);
  }
  return dbGetFresh(path);
};

// The two swept lists are asked for "only if changed": the database gives
// each answer a tag, and a repeat read that carries the tag back gets 304 and
// no body when nothing moved. Most two-minute sweeps find nothing new, so
// most now download nothing. The last answer is kept as text while this
// copy of the function stays warm; each caller gets its own parsed copy.
const unchangedCache = new Map(); // path → { etag, text }

const dbGetFresh = async (path) => {
  const token = await getDbToken();
  const kept = SWEEP_SHARED.has(path) ? unchangedCache.get(path) : null;
  const headers = { Authorization: `Bearer ${token}` };
  if (SWEEP_SHARED.has(path)) headers['X-Firebase-ETag'] = 'true';
  if (kept) headers['If-None-Match'] = kept.etag;
  const res = await fetchWithRetry(`${DATABASE_URL}/${path}.json`, { headers });
  if (res.status === 304 && kept) return JSON.parse(kept.text);
  if (!res.ok) throw new Error(`RTDB GET ${path} failed: ${res.status}`);
  if (!SWEEP_SHARED.has(path)) return res.json();
  const text = await res.text();
  const etag = res.headers.get('etag');
  if (etag) unchangedCache.set(path, { etag, text }); else unchangedCache.delete(path);
  return JSON.parse(text);
};

const dbDelete = async (path) => {
  const token = await getDbToken();
  const res = await fetchWithRetry(`${DATABASE_URL}/${path}.json`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error(`RTDB DELETE ${path} failed: ${res.status}`);
};

const dbSet = async (path, value) => {
  const token = await getDbToken();
  const res = await fetchWithRetry(`${DATABASE_URL}/${path}.json`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  });
  if (!res.ok) throw new Error(`RTDB PUT ${path} failed: ${res.status}`);
};

// --- Sending ----------------------------------------------------------------

// Every push goes through here, so this is where it is cut to fit the watch
// (pushFit.js: title 24, body 60, 2026-10-26).
const buildPayload = ({ title, body, navigate = '/', tag, appBadge, appUrl = APP_URL }) => {
  const notification = { ...fitNotification({ title, body }), navigate: `${appUrl}${navigate}` };
  if (tag) notification.tag = tag;
  // Icon badge — declarative web push renders this on iOS without waking the
  // service worker; push-sw.js applies it elsewhere. Absent = unchanged.
  if (typeof appBadge === 'number') notification.app_badge = appBadge;
  return JSON.stringify({ notification });
};

/**
 * Send to every subscription under one member, in ONE app's set; prune dead
 * endpoints. `set` must match the origin the payload's navigate URL points
 * at — see the header comment.
 */
const sendToMember = async (memberKey, payload, set = MOVIE_HAT_SUBSCRIPTIONS) => {
  const subscriptions = await dbGet(`push/${memberKey}/${set}`);
  if (!subscriptions) return 0;
  let delivered = 0;
  await Promise.all(Object.entries(subscriptions).map(async ([id, sub]) => {
    // A device running the iOS shell (ios/): the same payload, through Apple
    // (apnsSend.js, a house file; needs APNS_KEY, APNS_KEY_ID, APNS_TOPIC).
    if (isShellRow(sub)) {
      const result = await sendToShell(sub, payload);
      if (result.delivered) delivered += 1;
      else if (result.dead) await dbDelete(`push/${memberKey}/${set}/${id}`).catch(() => {});
      else console.error(`Shell push to ${memberKey}/${id} failed:`, result.status, result.reason);
      return;
    }
    if (!sub || !sub.endpoint || !sub.keys) return;
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        payload,
        { TTL: 24 * 3600, urgency: 'normal' }
      );
      delivered += 1;
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await dbDelete(`push/${memberKey}/${set}/${id}`).catch(() => {});
      } else {
        console.error(`Push to ${memberKey}/${id} failed:`, error.statusCode || error.message);
      }
    }
  }));
  return delivered;
};

// --- Download-finished sweep -----------------------------------------------

// A row imported longer ago than this is old news: it gets stamped, not
// announced. Guards the first deploy (rows imported before the sweep
// existed) and any long outage.
const IMPORT_NEWS_WINDOW_MS = 24 * 3600 * 1000;

/**
 * Tell each requester whose movie has finished downloading, once. Returns
 * counts for the log.
 */
const sweepFinishedRequests = async (now = Date.now()) => {
  const rows = (await dbGet('requests')) || {};
  const result = { rows: 0, announced: 0, stale: 0, unreachable: 0 };
  for (const [tmdbId, row] of Object.entries(rows)) {
    if (!row || typeof row.importedAt !== 'number' || row.notifiedAt) continue;
    result.rows += 1;

    if (now - row.importedAt > IMPORT_NEWS_WINDOW_MS) {
      await dbSet(`requests/${tmdbId}/notifiedAt`, now);
      result.stale += 1;
      continue;
    }

    const memberKey = emailToMemberKey(row.requestedBy);
    try {
      let delivered = 0;
      if (memberKey) {
        // Tell them in the app they ASKED FROM — first. A request made in
        // Movie Requests that announced itself through Movie Hat's
        // subscriptions would open the wrong app.
        //
        // But fall back to the other app's subscriptions if that reaches no
        // device, because `source` records where somebody happened to press
        // the button, not which app they have installed. Seth and Brian can
        // request from either, and without this fallback a request made from
        // the wrong one is announced to nobody, stamped `notifiedAt`, and
        // never retried — the person just never hears that their movie
        // arrived. Same shape as the access sweep below.
        const fromRequestsApp = row.source === 'movie-requests';
        const movieTitle = row.radarrTitle || row.title || 'Your movie';

        // The tap lands on the request screen with this movie on top and a
        // "Watch in Plex" button (Seth, 2026-10-13: it "should take you into
        // Plex"). Not Plex itself: on iOS a notification can only open the
        // app that sent it. `ready` is READY_PARAM in requestMovie.js.
        const toMovieHat = {
          set: MOVIE_HAT_SUBSCRIPTIONS,
          appUrl: APP_URL,
          navigate: `/#/request?ready=${tmdbId}`,
          badge: `push/${memberKey}/badge`
        };
        const toRequestsApp = {
          set: REQUESTS_APP_SUBSCRIPTIONS,
          appUrl: REQUESTS_APP_URL,
          navigate: `/#/?ready=${tmdbId}`,
          badge: `push/${memberKey}/requestsAppBadge`
        };
        const routes = fromRequestsApp ? [toRequestsApp, toMovieHat] : [toMovieHat, toRequestsApp];

        for (const route of routes) {
          // Things that have happened since this person last opened that app.
          const unseen = (Number(await dbGet(route.badge)) || 0) + 1;
          // A request that sat on back order (2026-10-26) arrives as a
          // surprise, maybe weeks later: said so. `backorderedAt` is
          // BACKORDER in requestMovie.js; the mini never removes it.
          const surprise = typeof row.backorderedAt === 'number';
          const payload = buildPayload({
            title: surprise ? `Finally here: ${movieTitle}` : `Ready: ${movieTitle}`,
            body: surprise
              ? 'It was on back order and a copy turned up. Tap to watch.'
              : 'Your request finished downloading. Tap to watch in Plex.',
            navigate: route.navigate,
            tag: `imported-${tmdbId}`,
            appBadge: unseen,
            appUrl: route.appUrl
          });
          delivered = await sendToMember(memberKey, payload, route.set);
          if (delivered > 0) {
            await dbSet(route.badge, unseen);
            break;
          }
        }
      }
      // Stamped either way: no subscribed device means there is nobody to
      // tell, not something to retry every two minutes.
      await dbSet(`requests/${tmdbId}/notifiedAt`, now);
      if (delivered > 0) result.announced += 1;
      else result.unreachable += 1;
    } catch (error) {
      console.error(`Finished-download push for ${tmdbId} failed:`, error.message);
    }
  }
  return result;
};

// --- "Somebody wants in" sweep ----------------------------------------------

// A request older than this is not news any more: it gets stamped, not
// announced. Guards the first deploy (rows that predate this sweep) and any
// long outage — nobody wants nine notifications about people who asked last
// week.
const ACCESS_NEWS_WINDOW_MS = 7 * 24 * 3600 * 1000;

/** Every admin's member key, from the siteUsers roster. */
const siteAdmins = async () => {
  const rows = (await dbGet('siteUsers')) || {};
  return Object.values(rows)
    .filter((row) => row && row.isAdmin === true && row.email)
    .map((row) => emailToMemberKey(row.email))
    .filter(Boolean);
};

/**
 * Tell the admins about each person waiting to be let into Movie Requests,
 * once. The row is stamped `notifiedAt` either way — no subscribed device
 * means there is nobody to tell, not something to retry every two minutes.
 */
const sweepAccessRequests = async (now = Date.now()) => {
  const rows = (await dbGet('siteUsers')) || {};
  const result = { rows: 0, announced: 0, stale: 0, unreachable: 0 };

  const waiting = Object.entries(rows).filter(([, row]) =>
    row && row.status === 'pending' && !row.notifiedAt);
  if (!waiting.length) return result;

  const admins = await siteAdmins();

  for (const [uid, row] of waiting) {
    result.rows += 1;

    if (row.requestedAt && now - row.requestedAt > ACCESS_NEWS_WINDOW_MS) {
      await dbSet(`siteUsers/${uid}/notifiedAt`, now);
      result.stale += 1;
      continue;
    }

    try {
      const who = row.displayName || row.email;

      // MOVIE HAT FIRST (Matt, 2026-09-18: "it can all live in that single
      // app instead of having a second icon on my home screen"). The waiting
      // list is a screen in Movie Hat now, so an admin with Movie Hat
      // installed is told there and taps straight into /#/access.
      //
      // The standalone app's subscriptions are the fallback, for an admin
      // who only ever installed that one. Fallback rather than both: two
      // notifications about the same person, opening two different apps, is
      // worse than either on its own.
      const inMovieHat = buildPayload({
        title: 'Access request',
        body: `${who} wants movie requests. Tap to let them in, or not.`,
        navigate: '/#/access',
        tag: `access-${uid}`,
        appUrl: APP_URL
      });
      const inRequestsApp = buildPayload({
        title: 'Access request',
        body: `${who} wants movie requests. Tap to let them in, or not.`,
        navigate: '/#/admin',
        tag: `access-${uid}`,
        appUrl: REQUESTS_APP_URL
      });

      let delivered = 0;
      for (const memberKey of admins) {
        const toMovieHat = await sendToMember(memberKey, inMovieHat, MOVIE_HAT_SUBSCRIPTIONS);
        delivered += toMovieHat;
        if (toMovieHat === 0) {
          delivered += await sendToMember(memberKey, inRequestsApp, REQUESTS_APP_SUBSCRIPTIONS);
        }
      }

      await dbSet(`siteUsers/${uid}/notifiedAt`, now);
      if (delivered > 0) result.announced += 1;
      else result.unreachable += 1;
    } catch (error) {
      console.error(`Access-request push for ${uid} failed:`, error.message);
    }
  }
  return result;
};

// --- "Somebody asked for a movie" sweep -------------------------------------

// Older than this and it is not news: stamped, not announced. Without it the
// first run of this sweep would tell Matt about every request ever made.
const REQUEST_NEWS_WINDOW_MS = 24 * 3600 * 1000;

/**
 * What the Mac mini has done about a request so far, in one line. Matt's ask
 * (2026-09-18) was to hear "that somebody made a request and that the system
 * is acting on it" — so the body is written from the row's status at the
 * moment the sweep reads it, not from a guess at creation time. Two minutes
 * is usually long enough for Radarr to have answered.
 */
const requestProgress = (row) => {
  switch (row.status) {
    case 'pending': return 'Downloads once Plex is free.';
    case 'processing': return 'Radarr is picking it up now.';
    case 'added':
      if (typeof row.importedAt === 'number') return 'Already downloaded.';
      if (row.stage === 'backorder') return 'No copy yet, so it\u2019s on back order.';
      return 'Radarr took it, downloading now.';
    case 'exists': return 'It was already in the library.';
    case 'error': return `Couldn\u2019t be added${row.error ? `: ${row.error}` : '.'}`;
    default: return 'The Mac mini has it.';
  }
};

/** displayName by email, for everyone who has a siteUsers row. */
const siteUserNames = async () => {
  const rows = (await dbGet('siteUsers')) || {};
  const byEmail = {};
  for (const row of Object.values(rows)) {
    if (row?.email && row.displayName) byEmail[row.email.toLowerCase()] = row.displayName;
  }
  return byEmail;
};

/**
 * Tell the admins that somebody asked for a movie, once per request. Purely
 * informational — nothing to approve, which is why the notification carries
 * no action and simply opens the request screen.
 *
 * An admin is never told about their OWN request. Matt pressing the button
 * and then being notified that Matt pressed the button is the kind of thing
 * that makes people turn notifications off.
 */
const sweepNewRequests = async (now = Date.now()) => {
  const rows = (await dbGet('requests')) || {};
  const result = { rows: 0, announced: 0, stale: 0, mine: 0, unreachable: 0 };

  const fresh = Object.entries(rows).filter(([, row]) => row && !row.ownerNotifiedAt);
  if (!fresh.length) return result;

  const [rosterRows, names] = await Promise.all([dbGet('siteUsers'), siteUserNames()]);
  const admins = Object.values(rosterRows || {})
    .filter((row) => row && row.isAdmin === true && row.email)
    .map((row) => ({ email: row.email.toLowerCase(), memberKey: emailToMemberKey(row.email) }))
    .filter((admin) => admin.memberKey);

  for (const [tmdbId, row] of fresh) {
    result.rows += 1;

    if (typeof row.createdAt === 'number' && now - row.createdAt > REQUEST_NEWS_WINDOW_MS) {
      await dbSet(`requests/${tmdbId}/ownerNotifiedAt`, now);
      result.stale += 1;
      continue;
    }

    try {
      const asker = String(row.requestedBy || '').toLowerCase();
      // A name if we have one, otherwise the local part — the same shape the
      // draw announcement uses ("mattgrosso drew Heat").
      const who = names[asker] || asker.split('@')[0] || 'Somebody';
      const movieTitle = row.radarrTitle || row.title || 'a movie';

      let delivered = 0;
      let skipped = 0;
      for (const admin of admins) {
        if (admin.email === asker) { skipped += 1; continue; }

        const badgePath = `push/${admin.memberKey}/badge`;
        const unseen = (Number(await dbGet(badgePath)) || 0) + 1;
        const payload = buildPayload({
          title: `Request: ${movieTitle}`,
          body: `From ${who}. ${requestProgress(row)}`,
          navigate: '/#/request',
          tag: `requested-${tmdbId}`,
          appBadge: unseen,
          appUrl: APP_URL
        });
        // Movie Hat, because that is where Matt wanted this to land
        // ("through my own movie hat") and where the request queue lives.
        const sent = await sendToMember(admin.memberKey, payload, MOVIE_HAT_SUBSCRIPTIONS);
        if (sent > 0) await dbSet(badgePath, unseen);
        delivered += sent;
      }

      await dbSet(`requests/${tmdbId}/ownerNotifiedAt`, now);
      if (delivered > 0) result.announced += 1;
      else if (skipped === admins.length) result.mine += 1;
      else result.unreachable += 1;
    } catch (error) {
      console.error(`New-request push for ${tmdbId} failed:`, error.message);
    }
  }
  return result;
};

// --- Alerts from the Mac mini ------------------------------------------------

// An alert older than this when first seen is stamped, not announced:
// guards the first deploy and a long outage of the sweep.
const ALERT_NEWS_WINDOW_MS = 24 * 3600 * 1000;

/**
 * Tell the admins about anything the Mac mini couldn't sort out by itself.
 * Each alert is announced once per failure: `alertsPushed/<id>` holds the
 * `at` of the failure last announced, so the same film failing again (a
 * new `at`) is news and the same failure sitting there is not.
 */
const sweepAlerts = async (now = Date.now()) => {
  const [alerts, pushed] = await Promise.all([dbGet('alerts'), dbGet('alertsPushed')]);
  const live = alerts || {};
  const done = pushed || {};
  const result = { rows: 0, announced: 0, stale: 0, unreachable: 0, cleared: 0 };

  // An alert the mini removed (the thing stopped being true) needs no memory.
  for (const id of Object.keys(done)) {
    if (!live[id]) { await dbDelete(`alertsPushed/${id}`); result.cleared += 1; }
  }

  const fresh = Object.entries(live).filter(([id, a]) => a && a.message && done[id] !== (a.at ?? a.createdAt));
  if (!fresh.length) return result;

  const rosterRows = await dbGet('siteUsers');
  const admins = Object.values(rosterRows || {})
    .filter((row) => row && row.isAdmin === true && row.email)
    .map((row) => emailToMemberKey(row.email))
    .filter(Boolean);

  for (const [id, alert] of fresh) {
    result.rows += 1;
    const mark = alert.at ?? alert.createdAt ?? now;
    const raised = typeof alert.createdAt === 'number' ? alert.createdAt : now;
    if (now - raised > ALERT_NEWS_WINDOW_MS) {
      await dbSet(`alertsPushed/${id}`, mark);
      result.stale += 1;
      continue;
    }
    try {
      const film = alert.title || 'A movie';
      let delivered = 0;
      for (const memberKey of admins) {
        const badgePath = `push/${memberKey}/badge`;
        const unseen = (Number(await dbGet(badgePath)) || 0) + 1;
        const payload = buildPayload({
          // A film that simply isn't out yet is news, not a fault: said so
          // (2026-10-18, the mini's `reason: 'not-released'`).
          title: alert.kind === 'film-unrepairable' ? `Needs you: ${film}` : alert.reason === 'not-released' ? `Not out yet: ${film}` : `Failed: ${film}`,
          body: alert.message,
          navigate: '/#/request',
          tag: `alert-${id}`,
          appBadge: unseen,
          appUrl: APP_URL
        });
        const sent = await sendToMember(memberKey, payload, MOVIE_HAT_SUBSCRIPTIONS);
        if (sent > 0) await dbSet(badgePath, unseen);
        delivered += sent;
      }
      await dbSet(`alertsPushed/${id}`, mark);
      if (delivered > 0) result.announced += 1; else result.unreachable += 1;
    } catch (error) {
      console.error(`Alert push for ${id} failed:`, error.message);
    }
  }
  return result;
};

// --- Handler ----------------------------------------------------------------

exports.handler = async (event) => {
  // The EventBridge schedule, not a browser: no token, no CORS, no body.
  if (event?.source === 'aws.events') {
    // Independent of each other: a failure in one must not silence the
    // other, so they are settled rather than awaited in sequence.
    const jobs = {
      imported: sweepFinishedRequests,
      access: sweepAccessRequests,
      requested: sweepNewRequests,
      alerts: sweepAlerts
    };
    const names = Object.keys(jobs);
    sweepReads = new Map();
    let settled;
    try { settled = await Promise.allSettled(names.map((name) => jobs[name]())); } finally { sweepReads = null; }

    const result = {};
    names.forEach((name, index) => {
      const outcome = settled[index];
      if (outcome.status === 'fulfilled') {
        result[name] = outcome.value;
      } else {
        result[name] = { error: outcome.reason?.message };
        console.error(`${name} sweep failed:`, outcome.reason);
      }
    });
    if (names.some((name) => result[name]?.rows)) console.log('Sweep:', JSON.stringify(result));
    return result;
  }

  activeOrigin = event.headers?.origin || event.headers?.Origin || ALLOWED_ORIGINS[0];
  const method = event.requestContext?.http?.method;
  const path = event.rawPath || '';

  if (method === 'OPTIONS') return response(204, {});
  if (method !== 'POST') return response(405, { error: 'POST only' });

  const auth = await verifyIdToken(event.headers?.authorization || event.headers?.Authorization);
  if (!auth || !auth.email) return response(401, { error: 'Invalid or missing token' });

  const myKey = emailToMemberKey(auth.email);
  if (!myKey) return response(401, { error: 'Token has no email' });

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return response(400, { error: 'Invalid JSON' });
  }

  try {
    if (path.endsWith('/push/test')) {
      // Whichever app asked is the one to answer in — the origin decides
      // both the subscription set and the URL the notification opens.
      const fromRequestsApp = activeOrigin === REQUESTS_APP_URL;
      const payload = buildPayload({
        title: 'Notifications are on',
        body: fromRequestsApp
          ? 'This is how a \u201cyour movie is ready\u201d one will look.'
          : 'This is what a draw notification will look like.',
        tag: 'test',
        appUrl: fromRequestsApp ? REQUESTS_APP_URL : APP_URL
      });
      const delivered = await sendToMember(
        myKey,
        payload,
        fromRequestsApp ? REQUESTS_APP_SUBSCRIPTIONS : MOVIE_HAT_SUBSCRIPTIONS
      );
      return response(200, { delivered });
    }

    if (path.endsWith('/push/drawn')) {
      const { title, hatKey, movieTitle } = body;
      if (!title || !hatKey || typeof movieTitle !== 'string') {
        return response(400, { error: 'title, hatKey and movieTitle required' });
      }

      // Membership check: only someone IN the hat may announce a draw from
      // it. memberEmails is the same index the database rules gate on.
      const memberEmails = await dbGet(
        `hats/${encodeURIComponent(title)}/${encodeURIComponent(hatKey)}/memberEmails`
      );
      if (!memberEmails || !memberEmails[myKey]) {
        return response(403, { error: 'Not a member of that hat' });
      }

      // "mattgrosso drew Heat" — members are known by email; the local part
      // is the closest thing to a name the data has.
      const drawerName = auth.email.split('@')[0];

      const others = Object.keys(memberEmails).filter((key) => key !== myKey);
      let notified = 0;
      await Promise.all(others.map(async (memberKey) => {
        try {
          // Has this member muted THIS hat? (2026-09-20, report
          // -P20Hn9jIGLCIIRyydRL: "I should be able to turn on or off
          // notifications per hat, not just for the whole app.") A mute list
          // rather than an allow list, so a hat nobody has an opinion about —
          // including one created after this shipped — still announces
          // itself. See src/utils/push.js for the other half.
          //
          // Checked here rather than in the drawer's client because the
          // preference is the RECIPIENT's: the person drawing has no business
          // knowing, and shouldn't be trusted to honour, everyone else's
          // notification settings.
          if (await dbGet(`push/${memberKey}/mutedHats/${encodeURIComponent(hatKey)}`)) return;

          // Per-member icon badge: draws this member hasn't seen yet,
          // tracked at push/<memberKey>/badge. The app resets it to 0 on
          // open (utils/push.js clearBadge), so the count is "since you
          // last looked", which is what a badge means.
          const unseen = (Number(await dbGet(`push/${memberKey}/badge`)) || 0) + 1;
          const payload = buildPayload({
            title: `Drawn: ${movieTitle}`,
            body: `${drawerName} drew it from ${title}. Tap to see.`,
            tag: `drawn-${hatKey}`,
            appBadge: unseen
          });
          const delivered = await sendToMember(memberKey, payload);
          if (delivered > 0) await dbSet(`push/${memberKey}/badge`, unseen);
          notified += delivered;
        } catch (error) {
          console.error(`Draw push to ${memberKey} failed:`, error.message);
        }
      }));
      return response(200, { notified });
    }

    return response(404, { error: 'Unknown route' });
  } catch (error) {
    console.error('movie-hat-push error:', error);
    return response(500, { error: 'Internal error' });
  }
};

// Errors to Sentry (2026-10-08, house module sentryLambda.js): a thrown error
// is reported and rethrown, console.error calls are reported once per shape,
// and a timeout gets a warning just before it lands. Same project as the
// app, tagged runtime=lambda, so Bug Desk files it under this repo.
const { createReporter } = require('./sentryLambda.js');
exports.handler = createReporter({
  dsn: 'https://00db30b8e0214b6daa3fe1054e053d12@o4504483013525504.ingest.us.sentry.io/4504483022569472',
  functionName: 'movie-hat-push'
}).wrapHandler(exports.handler);
