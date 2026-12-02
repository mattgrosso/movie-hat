// Emulator-backed tests for the rules that guard the families' hats:
// `hats`, `userHats` (the "which hats are mine" index) and `push`.
//
// These are the rules a slip would hurt most. Too tight and a family opens
// an empty app (August 2026: a member told they weren't in their own hat);
// too loose and anyone signed in reads every hat. src/test/hatRules.test.mjs
// only proves database.rules.json is what the generator writes; this proves
// what those rules actually let people do, against a real database.
//
// `yarn deploy-rules` runs this file (with the siteUsers one) before any
// rules go live.
//
// Run with: yarn test:emulated   (NOT yarn test:run — it needs the emulator)
import {
  describe, it, beforeAll, afterAll, beforeEach,
} from 'vitest';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { ref, get, set, update, push, remove } from 'firebase/database';
import { emailToMemberKey } from '../../store/memberKey.mjs';

const CREATOR = { uid: 'creator', email: 'creator.person@gmail.com' };
const MEMBER = { uid: 'member', email: 'member.person@gmail.com' };
const STRANGER = { uid: 'stranger', email: 'stranger.person@gmail.com' };

const key = (person) => emailToMemberKey(person.email);

const TITLE = 'Family%20Movies';
const HAT_KEY = '-HatKey1';
const HAT = `hats/${TITLE}/${HAT_KEY}`;

let testEnv;

const as = ({ uid, email }) => testEnv.authenticatedContext(uid, { email, email_verified: true }).database();
const signedOut = () => testEnv.unauthenticatedContext().database();

/** A hat the way HatsList.vue creates one, then with a second member added. */
const hat = ({ createdBy = key(CREATOR) } = {}) => ({
  title: 'Family Movies',
  members: [CREATOR.email, MEMBER.email],
  memberEmails: { [key(CREATOR)]: true, [key(MEMBER)]: true },
  ...(createdBy ? { createdBy } : {}),
  createdAt: Date.now(),
  movies: { '-Movie1': { title: 'Inception', tmdbId: 27205 } },
});

const seed = (path, value) => testEnv.withSecurityRulesDisabled(async (admin) => {
  await set(ref(admin.database(), path), value);
});

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'movie-hat-9c418',
    database: {
      rules: readFileSync('database.rules.json', 'utf8'),
      host: '127.0.0.1',
      port: 9000,
    },
  });
});

afterAll(async () => { if (testEnv) await testEnv.cleanup(); });

beforeEach(async () => { await testEnv.clearDatabase(); });

describe('hats: who can see one', () => {
  it('lets every member read the hat', async () => {
    await seed(HAT, hat());
    await assertSucceeds(get(ref(as(CREATOR), HAT)));
    await assertSucceeds(get(ref(as(MEMBER), HAT)));
  });

  it('refuses someone signed in who is not a member', async () => {
    await seed(HAT, hat());
    await assertFails(get(ref(as(STRANGER), HAT)));
    await assertFails(get(ref(as(STRANGER), `${HAT}/movies`)));
  });

  it('refuses anyone signed out', async () => {
    await seed(HAT, hat());
    await assertFails(get(ref(signedOut(), HAT)));
  });

  it('refuses listing hats, by title or all at once', async () => {
    await seed(HAT, hat());
    await assertFails(get(ref(as(MEMBER), `hats/${TITLE}`)));
    await assertFails(get(ref(as(MEMBER), 'hats')));
  });
});

describe('hats: adding and changing movies', () => {
  it('lets a member add a movie and edit it', async () => {
    await seed(HAT, hat());
    const added = await assertSucceeds(push(ref(as(MEMBER), `${HAT}/movies`), { title: 'Dune', tmdbId: 438631 }));
    await assertSucceeds(update(ref(as(MEMBER), `${HAT}/movies/${added.key}`), { watched: true }));
  });

  it('refuses a movie from someone who is not a member', async () => {
    await seed(HAT, hat());
    await assertFails(push(ref(as(STRANGER), `${HAT}/movies`), { title: 'Dune', tmdbId: 438631 }));
    await assertFails(set(ref(as(STRANGER), `${HAT}/movies/-Movie1`), null));
  });

  it('refuses a stranger adding themselves to the member list', async () => {
    await seed(HAT, hat());
    await assertFails(update(ref(as(STRANGER), HAT), { [`memberEmails/${key(STRANGER)}`]: true }));
  });

  it('lets a member invite someone, and the newcomer can then read it', async () => {
    await seed(HAT, hat());
    await assertSucceeds(update(ref(as(MEMBER), HAT), { [`memberEmails/${key(STRANGER)}`]: true }));
    await assertSucceeds(get(ref(as(STRANGER), HAT)));
  });

  it('refuses a write that would drop the member list', async () => {
    await seed(HAT, hat());
    await assertFails(set(ref(as(MEMBER), HAT), { title: 'Family Movies', movies: {} }));
  });
});

describe('hats: making a new one', () => {
  it('lets anyone signed in create a hat that lists themselves', async () => {
    await assertSucceeds(set(ref(as(STRANGER), 'hats/New%20Hat/-New1'), {
      title: 'New Hat',
      members: [STRANGER.email],
      memberEmails: { [key(STRANGER)]: true },
      createdBy: key(STRANGER),
      createdAt: Date.now(),
    }));
  });

  it('refuses a new hat that lists only someone else', async () => {
    await assertFails(set(ref(as(STRANGER), 'hats/New%20Hat/-New1'), {
      title: 'New Hat',
      members: [MEMBER.email],
      memberEmails: { [key(MEMBER)]: true },
      createdAt: Date.now(),
    }));
  });

  it('refuses a new hat with no member list at all', async () => {
    await assertFails(set(ref(as(STRANGER), 'hats/New%20Hat/-New1'), { title: 'New Hat' }));
  });

  it("refuses taking over someone else's hat by writing over it", async () => {
    await seed(HAT, hat());
    await assertFails(set(ref(as(STRANGER), HAT), {
      title: 'Mine Now',
      memberEmails: { [key(STRANGER)]: true },
    }));
  });
});

describe('hats: deleting one', () => {
  it('lets the creator delete the hat', async () => {
    await seed(HAT, hat());
    await assertSucceeds(remove(ref(as(CREATOR), HAT)));
  });

  it('refuses any other member deleting it', async () => {
    await seed(HAT, hat());
    await assertFails(remove(ref(as(MEMBER), HAT)));
  });

  it('refuses a stranger deleting it', async () => {
    await seed(HAT, hat());
    await assertFails(remove(ref(as(STRANGER), HAT)));
  });

  it('lets a member leave without deleting the hat', async () => {
    await seed(HAT, hat());
    await assertSucceeds(update(ref(as(MEMBER), HAT), { [`memberEmails/${key(MEMBER)}`]: null }));
    await assertFails(get(ref(as(MEMBER), HAT)));
    await assertSucceeds(get(ref(as(CREATOR), HAT)));
  });

  // A DELIBERATE choice, pinned so it stays one: hats made before
  // `createdBy` existed (before August 2026) have no creator on record, so
  // any member may delete them — the power every member had before the
  // creator rule. HatsList.vue's canDelete says the same. If that changes,
  // change scripts/generate-hat-rules.mjs, HatsList.vue and this test
  // together.
  it('lets any member delete an older hat with no creator on record', async () => {
    await seed(HAT, hat({ createdBy: null }));
    await assertSucceeds(remove(ref(as(MEMBER), HAT)));
  });

  it('still refuses a stranger deleting an older hat', async () => {
    await seed(HAT, hat({ createdBy: null }));
    await assertFails(remove(ref(as(STRANGER), HAT)));
  });
});

describe('userHats: the list of your hats', () => {
  const entry = { title: 'Family Movies', hatKey: HAT_KEY };

  it('lets you read and change your own list, and nobody else', async () => {
    await seed(`userHats/${key(MEMBER)}/${HAT_KEY}`, entry);
    await assertSucceeds(get(ref(as(MEMBER), `userHats/${key(MEMBER)}`)));
    await assertFails(get(ref(as(STRANGER), `userHats/${key(MEMBER)}`)));
    await assertSucceeds(remove(ref(as(MEMBER), `userHats/${key(MEMBER)}/${HAT_KEY}`)));
  });

  it("lets an invite drop a new entry into someone else's list", async () => {
    await assertSucceeds(set(ref(as(CREATOR), `userHats/${key(STRANGER)}/${HAT_KEY}`), entry));
  });

  it("refuses changing or removing an entry in someone else's list", async () => {
    await seed(`userHats/${key(MEMBER)}/${HAT_KEY}`, entry);
    await assertFails(remove(ref(as(STRANGER), `userHats/${key(MEMBER)}/${HAT_KEY}`)));
    await assertFails(set(ref(as(STRANGER), `userHats/${key(MEMBER)}/${HAT_KEY}`), { title: 'Other', hatKey: '-Other' }));
    await assertFails(remove(ref(as(STRANGER), `userHats/${key(MEMBER)}`)));
  });

  it('refuses an entry without a title and hat key', async () => {
    await assertFails(set(ref(as(CREATOR), `userHats/${key(STRANGER)}/${HAT_KEY}`), { title: 'Family Movies' }));
  });

  it('refuses an invite from someone signed out', async () => {
    await assertFails(set(ref(signedOut(), `userHats/${key(STRANGER)}/${HAT_KEY}`), entry));
  });
});

describe('push: your notification settings', () => {
  const settings = { subscriptions: { phone: { endpoint: 'https://push.example/abc' } } };

  it('lets you read and write your own', async () => {
    await assertSucceeds(set(ref(as(MEMBER), `push/${key(MEMBER)}`), settings));
    await assertSucceeds(get(ref(as(MEMBER), `push/${key(MEMBER)}`)));
  });

  it("refuses reading or changing someone else's", async () => {
    await seed(`push/${key(MEMBER)}`, settings);
    await assertFails(get(ref(as(STRANGER), `push/${key(MEMBER)}`)));
    await assertFails(set(ref(as(STRANGER), `push/${key(MEMBER)}`), null));
    await assertFails(get(ref(as(STRANGER), 'push')));
    await assertFails(get(ref(signedOut(), `push/${key(MEMBER)}`)));
  });
});
