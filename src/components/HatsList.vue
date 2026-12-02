<template>
  <div class="hats col-12 px-3 mb-5">
    <div v-if="message" class="message px-3">
      <p class="m-0">{{ message }}</p>
    </div>
    <div v-if="loading" class="loading d-flex justify-content-center my-5">
      <div class="spinner-border" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
    </div>
    <div v-if="!loading" class="hats-list">
      <ul v-if="sortedMemberHats.length" class="p-0 m-0">
        <li class="card my-3" v-for="(hat, hatIndex) in sortedMemberHats" :key="hatIndex">
          <!-- The name, and one button that opens it. Deleting or leaving
               used to be a red button right beside it; it is a line of text
               at the foot of the card now, well away from the thing you tap
               every day. -->
          <div class="card-header d-flex justify-content-between align-items-center">
            <h2 class="hat-name m-0">{{hat.title}}</h2>
            <button class="btn btn-primary flex-shrink-0" @click="goToHat(hat)">Open</button>
          </div>
          <div class="card-body p-3">
            <p class="hat-section m-0">Who's in it</p>
            <ul class="list-group list-group-flush mb-3">
              <li class="member list-group-item d-flex" v-for="(member, memberIndex) in hat.members" :key="memberIndex">
                <div class="member-email">{{member}}</div>
                <div class="d-flex justify-content-end flex-shrink-0">
                  <a class="text-decoration-none" target="_blank" :href="`mailto:${member}?subject=Join%20my%20movie%20hat&body=I've%20added%20you%20to%20my%20movie%20hat%20so%20we%20can%20decide%20what%20to%20watch%20together.%20You%20can%20visit%20movie-hat.com%20to%20see%20our%20hat%20and%20to%20add%20movies%20to%20it.`">
                    Send invite
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-envelope" viewBox="0 0 16 16">
                      <path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V4Zm2-1a1 1 0 0 0-1 1v.217l7 4.2 7-4.2V4a1 1 0 0 0-1-1H2Zm13 2.383-4.708 2.825L15 11.105V5.383Zm-.034 6.876-5.64-3.471L8 9.583l-1.326-.795-5.64 3.47A1 1 0 0 0 2 13h12a1 1 0 0 0 .966-.741ZM1 11.105l4.708-2.897L1 5.383v5.722Z"/>
                    </svg>
                  </a>
                </div>
              </li>
            </ul>
            <div class="input-group col-8">
              <input :ref="`newMemberInput${hatIndex}`" type="email" class="form-control" placeholder="Add someone by email" aria-label="Add someone by email" aria-describedby="add-member-button">
              <button class="btn btn-secondary" type="button" id="add-member-button" @click="addNewMemberTo(hat, hatIndex)">Add</button>
            </div>

            <!-- Draw notifications, per hat (2026-09-20). The bell in the
                 header is the device switch — without it nothing arrives at
                 all; this says which of your hats are allowed to use it. Only
                 shown where push exists, and a hat with one member has nobody
                 to be notified BY. -->
            <div v-if="showHatNotifications(hat)" class="hat-notifications mt-3">
              <div class="form-check form-switch m-0">
                <input
                  class="form-check-input"
                  type="checkbox"
                  role="switch"
                  :id="`notify-${hat.subKey}`"
                  :checked="notificationsOnFor(hat)"
                  :disabled="savingNotificationsFor === hat.subKey"
                  @change="toggleHatNotifications(hat, $event)"
                >
                <label class="form-check-label" :for="`notify-${hat.subKey}`">
                  Notify me when someone draws from this hat
                </label>
              </div>
              <p v-if="!deviceSubscribedHere" class="hat-notifications-hint text-muted mt-1 mb-0">
                Turn on Draw notifications in the menu to get them on this device.
              </p>
            </div>

            <!-- Publishes this hat's latest pick for a wall display that
                 cannot sign in. Folded away by default: most hats will never
                 want it. -->
            <div class="mirror-feed mt-3">
              <button class="btn btn-link btn-sm p-0 mirror-feed-toggle" :aria-expanded="String(openMirrorFeedFor === hat.subKey)" @click="toggleMirrorFeed(hat)">
                Magic Mirror feed
              </button>
              <div v-if="openMirrorFeedFor === hat.subKey" class="mirror-feed-body mt-2">
                <p class="mirror-feed-blurb text-muted mb-2">
                  Shares this hat's latest pick (title and poster) so a wall display can show it without signing in. The rest of the hat stays private.
                </p>
                <button v-if="!hat.mirrorFeedKey" class="btn btn-secondary btn-sm" :disabled="enablingMirrorFeed" @click="enableMirrorFeed(hat)">
                  {{ enablingMirrorFeed ? 'Turning it on…' : 'Turn on the mirror feed' }}
                </button>
                <template v-else>
                  <input class="form-control form-control-sm mirror-feed-url mb-2" readonly :value="mirrorFeedUrlFor(hat)" @focus="$event.target.select()">
                  <button class="btn btn-secondary btn-sm" @click="copyMirrorFeedUrl(hat)">Copy link</button>
                  <p class="mirror-feed-hint text-muted mt-2 mb-0">Anyone with this link can see the latest pick. It updates when you draw.</p>
                </template>
              </div>
            </div>

            <div class="hat-leave mt-3">
              <button v-if="canDelete(hat)" class="btn btn-link btn-sm p-0" data-bs-toggle="modal" data-bs-target="#deleteHatModal" @click="deleteHatTarget = hat">
                Delete this hat
              </button>
              <button v-else class="btn btn-link btn-sm p-0" data-bs-toggle="modal" data-bs-target="#leaveHatModal" @click="leaveHatTarget = hat">
                Leave this hat
              </button>
            </div>
          </div>
        </li>
      </ul>
      <div v-else class="card mb-3">
        <div class="card-body">
          <p>You're not in any hats yet.</p>
          <p>Make one, or ask a friend to add you to theirs.</p>
          <button class="btn btn-secondary btn-sm" @click="$router.push('/tutorial')">
            How it works
          </button>
        </div>
      </div>
    </div>
    <div v-if="!loading" class="button-wrapper d-flex justify-content-end">
      <button class="btn btn-secondary d-flex align-items-center" data-bs-toggle="modal" data-bs-target="#newHatModal">
        New hat
      </button>
    </div>

    <!-- Modals -->
    <div class="modal fade" id="newHatModal" tabindex="-1" aria-labelledby="newHatModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered modal-sm">
        <div class="modal-content">
          <div class="modal-header">
            <h1 class="modal-title fs-5" id="newHatModalLabel">New hat</h1>
            <button ref="closeNewHatModal" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"/>
          </div>
          <div class="modal-body" @keyup.enter="clickAddHatModalButton">
            <input
              ref="newHatTitleInput"
              class="form-control"
              placeholder="Name it"
              type="text"
              v-model="newHatTitle"
            />
            <div v-if="message" class="message form-text">
              {{ message }}
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
            <button ref="addHatButton" type="button" class="btn btn-primary" @click="addHat">Create hat</button>
          </div>
        </div>
      </div>
    </div>

    <div class="modal fade" id="leaveHatModal" tabindex="-1" aria-labelledby="leaveHatModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered modal-sm">
        <div class="modal-content">
          <div class="modal-header">
            <h1 class="modal-title fs-5" id="leaveHatModalLabel">Leave {{leaveHatTarget?.title}}?</h1>
            <button ref="closeLeaveHatModal" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"/>
          </div>
          <div class="modal-body">
            <p>The hat and its movies stay with everyone else. You won't see it any more, and anyone in it can add you back.</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-danger" @click="leaveHat(leaveHatTarget)">Leave {{leaveHatTarget?.title}}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="modal fade" id="deleteHatModal" tabindex="-1" aria-labelledby="deleteHatModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered modal-sm">
        <div class="modal-content">
          <div class="modal-header">
            <h1 class="modal-title fs-5" id="deleteHatModalLabel">Delete {{deleteHatTarget?.title}}?</h1>
            <button ref="closeDeleteHatModal" type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"/>
          </div>
          <div class="modal-body" @keyup.enter="clickDeleteHatModalButton">
            <p>This deletes the hat and every movie in it, for everyone. It can't be undone.</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-danger" @click="deleteHat(deleteHatTarget)">Delete {{deleteHatTarget?.title}}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { buildUrl, dbDelete, dbGet, dbPatch, dbPost, dbPut, hatPath } from '../store/db.js';
import { emailToMemberKey } from '../store/memberKey.mjs';
import { hasSeenTutorial, shouldOfferTutorial } from '../assets/javascript/tutorial.js';
import { deviceSubscribed, mutedHatKeys, pushApiConfigured, setHatNotifications } from '../utils/push.js';

export default {
  data () {
    return {
      loading: false,
      newHatTitle: null,
      deleteHatTarget: null,
      leaveHatTarget: null,
      memberHats: [],
      message: null,
      openMirrorFeedFor: null,
      enablingMirrorFeed: false,
      // Hat keys this member has muted. Replaced wholesale on every change
      // rather than mutated, so the switches re-render without relying on
      // Set reactivity.
      mutedHats: new Set(),
      deviceSubscribedHere: false,
      savingNotificationsFor: null
    }
  },
  async mounted () {
    this.loading = true;
    await this.getMemberHats();
    this.loading = false;

    this.loadNotificationPreferences();

    // A stranger's first moment in the app used to be this screen's lone
    // "Add New Hat" button with nothing explaining what a hat is — which is
    // where the junk hats came from. Explain first, once.
    if (shouldOfferTutorial({ hatCount: this.memberHats.length, seen: hasSeenTutorial() })) {
      this.$router.replace('/tutorial');
    }
  },
  computed: {
    sortedMemberHats () {
      const sorted = [...this.memberHats];

      sorted.sort((a, b) => {
        if (this.mostRecentTimeStamp(a.history) < this.mostRecentTimeStamp(b.history)) {
          return 1;
        } else if (this.mostRecentTimeStamp(a.history) > this.mostRecentTimeStamp(b.history)) {
          return -1;
        } else {
          return 0;
        }
      });

      return sorted;
    }
  },
  methods: {
    /**
     * Which hats are muted, and is this device even subscribed. Both are
     * best-effort: a failure leaves the switches showing the default (on),
     * which is what the app did before per-hat settings existed.
     */
    async loadNotificationPreferences () {
      if (!pushApiConfigured()) return;
      this.mutedHats = await mutedHatKeys();
      this.deviceSubscribedHere = await deviceSubscribed();
    },
    // A hat you are alone in never generates a draw notification — the Lambda
    // only ever tells the OTHER members — so offering the switch would be
    // offering a setting that does nothing.
    showHatNotifications (hat) {
      if (!pushApiConfigured() || !this.$store.state.email) return false;
      const members = Array.isArray(hat.members) ? hat.members : Object.values(hat.members || {});
      return members.length > 1;
    },
    notificationsOnFor (hat) {
      return !this.mutedHats.has(hat.subKey);
    },
    async toggleHatNotifications (hat, event) {
      const on = event.target.checked;
      this.savingNotificationsFor = hat.subKey;

      try {
        await setHatNotifications(hat.subKey, on);
        const next = new Set(this.mutedHats);
        if (on) next.delete(hat.subKey);
        else next.add(hat.subKey);
        this.mutedHats = next;
      } catch (error) {
        console.error('Could not save the notification setting', error);
        // The switch moved in the DOM before we knew it would fail, and the
        // data behind it hasn't changed — put it back by hand, or it would
        // sit there claiming a preference that was never saved.
        event.target.checked = this.notificationsOnFor(hat);
        this.showMessage("Couldn't save that notification setting. Please try again.", 6000);
      } finally {
        this.savingNotificationsFor = null;
      }
    },
    toggleMirrorFeed (hat) {
      this.openMirrorFeedFor = this.openMirrorFeedFor === hat.subKey ? null : hat.subKey;
    },
    mirrorFeedUrlFor (hat) {
      if (!hat?.mirrorFeedKey) return '';
      return buildUrl(`mirrorFeed/${encodeURIComponent(hat.title)}/${hat.subKey}/${hat.mirrorFeedKey}`);
    },
    // Mint the secret, then publish through it. Two steps, in this order —
    // publishing before the key exists would write to `mirrorFeed/.../null`.
    async enableMirrorFeed (hat) {
      this.message = null;
      this.enablingMirrorFeed = true;

      try {
        const key = await this.$store.dispatch('ensureMirrorFeedKey', {
          title: hat.title,
          hatKey: hat.subKey,
          existingKey: hat.mirrorFeedKey
        });

        await this.$store.dispatch('publishMirrorFeed', {
          title: hat.title,
          hatKey: hat.subKey,
          secret: key,
          history: hat.history
        });

        // The card is a plain object from getMemberHats, so it needs telling.
        hat.mirrorFeedKey = key;
      } catch (error) {
        console.error('Could not turn the mirror feed on', error);
        this.showMessage('Could not turn the mirror feed on. Please try again.', 6000);
      } finally {
        this.enablingMirrorFeed = false;
      }
    },
    copyMirrorFeedUrl (hat) {
      navigator.clipboard?.writeText(this.mirrorFeedUrlFor(hat));
      this.showMessage('Mirror feed URL copied.', 3000);
    },
    async getMemberHats () {
      // Was: download every hat in the app and filter client-side. That stops
      // working the moment you can't read hats you don't belong to, which is
      // the whole point of the lockdown — so ask for your own index instead.
      const memberKey = emailToMemberKey(this.$store.state.email);
      if (!memberKey) return;

      let mine = null;
      try {
        mine = await dbGet(`userHats/${memberKey}`);
      } catch {
        this.$store.commit('setAppError', "Couldn't load your hats. You may need to sign in again.");
        this.memberHats = [];
        return;
      }

      if (!mine) {
        this.memberHats = [];
        return;
      }

      const hats = await Promise.all(
        Object.entries(mine).map(async ([entryKey, { title, hatKey }]) => {
          try {
            const hat = await dbGet(hatPath(title, hatKey));
            if (!hat) return null;

            // Entries used to be keyed by a safe form of the TITLE, which
            // collides the moment two hats share one. The hatKey IS the
            // identity, so a legacy entry gets re-keyed in place — our own
            // index is ours to rewrite. (Cinema Roll reads these entries by
            // VALUE, never by key, so this is invisible to it.)
            if (entryKey !== hatKey) {
              try {
                await dbPut(`userHats/${memberKey}/${hatKey}`, { title, hatKey });
                await dbDelete(`userHats/${memberKey}/${entryKey}`);
              } catch { /* still readable under the old key; retried next load */ }
            }

            return { ...hat, title, subKey: hatKey };
          } catch (error) {
            // A refusal means the hat is gone or we were removed from it —
            // either way the entry opens nothing, so clean it out of our own
            // index rather than let it break this list forever. Anything
            // else (network trouble) leaves the entry alone.
            if (error.status === 401 || error.status === 403) {
              try {
                await dbDelete(`userHats/${memberKey}/${entryKey}`);
              } catch { /* the entry survives to try again */ }
            }
            return null;
          }
        })
      );

      // A hat mid-rekey can appear under both its old and new entry for one
      // load; the key dedupes it.
      const byKey = new Map();
      hats.filter(Boolean).forEach((hat) => byKey.set(hat.subKey, hat));
      this.memberHats = [...byKey.values()];
    },
    async addHat () {
      this.message = null;

      // Read the box itself, not just v-model: an Android keyboard holds the
      // word it is still composing back from v-model, so a tap on Add Hat
      // can find newHatTitle null while the box shows a name. A blank title
      // used to save a hat called "null" whose index entry the rules then
      // refused (no title), leaving it on nobody's list.
      const title = String(this.$refs.newHatTitleInput?.value ?? this.newHatTitle ?? '').trim();
      if (!title) {
        this.showMessage('Give your hat a name.', 5000);
        return;
      }
      this.newHatTitle = title;

      const webSafe = encodeURIComponent(this.newHatTitle);
      const email = this.$store.state.email;
      const memberKey = emailToMemberKey(email);
      const newHat = {
        title: this.newHatTitle,
        members: [email],
        // The rules read this, not the list above. Without it the creator
        // can't read back the hat they just made.
        memberEmails: { [memberKey]: true },
        // Deleting the whole hat is the creator's call (hats from before
        // this field stay deletable by any member).
        createdBy: memberKey,
        // So an abandoned empty hat can be pruned by AGE — without this,
        // the prune can't tell a hat made five minutes ago from one that
        // has been empty since 2023, so it can only be run by hand.
        createdAt: Date.now()
      }

      // No duplicate-title check anymore: the rules deny the title-level
      // read it needed, and the hatKey is the identity now — two hats
      // sharing a title is confusing but harmless, exactly like two people
      // sharing a name.
      let created = null;
      try {
        created = await dbPost(`hats/${webSafe}`, newHat);
      } catch {
        this.showMessage("Couldn't create that hat just now — try again.", 6000);
        return;
      }

      // "Which hats are mine", the other half of the index — keyed by the
      // hat's KEY, its actual identity.
      if (created?.name) {
        try {
          await dbPut(`userHats/${memberKey}/${created.name}`, {
            title: this.newHatTitle,
            hatKey: created.name
          });
        } catch {
          // The list is the only way back to a hat, so one that missed it
          // would be lost for good — take it back out rather than leave it.
          try {
            await dbDelete(hatPath(this.newHatTitle, created.name));
          } catch { /* an empty orphan; the empty-hat prune removes it */ }
          this.showMessage("Couldn't create that hat just now — try again.", 6000);
          return;
        }
      }

      this.getMemberHats();
      this.message = null;
      this.$refs.closeNewHatModal.click();

      this.newHatTitle = null;
    },
    async addNewMemberTo (hat, index) {
      const input = this.$refs[`newMemberInput${index}`][0];

      if (!this.validateEmail(input.value)) {
        this.showMessage("Please use an email address to add members.", 10000);

        input.value = null;
        return;
      }

      const newMember = input.value;
      const newMemberKey = emailToMemberKey(newMember);

      // Work from a FRESH read, not this page's copy of the hat. An installed
      // PWA can hold a page-load snapshot for days, and a PATCH replaces each
      // key it names wholesale — so writing `members` from a stale snapshot
      // silently erases anyone added since this page loaded, and with them
      // their access. (The movies/history half of this lesson is the comment
      // below; this is the membership half.)
      let fresh = null;
      try {
        fresh = await dbGet(hatPath(hat.title, hat.subKey));
      } catch {
        this.showMessage(`Couldn't reach ${hat.title} just now — try again.`, 5000);
        input.value = null;
        return;
      }
      // Hats made before the app existed as it is now store members as a
      // push-key map; newer ones as an array. Spreading the map would throw.
      const members = Array.isArray(fresh?.members) ? fresh.members : Object.values(fresh?.members || {});
      const alreadyListed = members.some((email) => emailToMemberKey(email) === newMemberKey);

      // Patch ONLY what changed, and write the index entry path-targeted so
      // nobody else's concurrent membership rides along. An already-listed
      // member still gets the index writes below — re-adding someone is the
      // one repair a member can perform when an index write once failed and
      // left them listed but locked out.
      await dbPatch(hatPath(hat.title, hat.subKey), {
        ...(alreadyListed ? {} : { members: [...members, newMember] }),
        [`memberEmails/${newMemberKey}`]: true
      });

      // So the hat shows up for them without them having to find it. If this
      // half is refused, their membership above still stands.
      try {
        await dbPut(`userHats/${newMemberKey}/${hat.subKey}`, {
          title: hat.title,
          hatKey: hat.subKey
        });
      } catch (error) {
        console.warn("Couldn't write the new member's hat index", error);
      }

      if (alreadyListed) {
        this.showMessage(`${newMember} was already a member of ${hat.title} — refreshed their access anyway.`, 5000);
      }

      input.value = null;
      this.getMemberHats();
    },
    goToHat (hat) {
      this.$store.commit("setCurrentHat", { title: hat.title, hatKey: hat.subKey });
      // This list read the whole hat a moment ago — hand that over rather
      // than read it again (Sentry N+1 on /hat-list, 2026-10-18).
      this.$store.dispatch("getHat", { snapshot: hat });

      window.scroll({
        top: 0,
        behavior: 'smooth'
      });

      this.$router.push("/");
    },
    async deleteHat (hat) {
      if (!hat) return;

      // Delete the RECORD, not the title node. Access is granted per hat, so
      // once the rules are on, a write at `hats/<title>` sits at a level
      // nobody is allowed to write and the delete would simply be refused.
      // dbDelete throws if the database refuses, so reaching the next line
      // means it went through — the old axios status check could never fail.
      await dbDelete(hatPath(hat.title, hat.subKey));

      // Our own index entry goes now. Other members' entries clean themselves
      // up the next time they load this list and find the hat unreadable
      // (see getMemberHats) — which also means this works once the rules stop
      // letting us write other people's indexes.
      const myKey = emailToMemberKey(this.$store.state.email);
      try {
        await dbDelete(`userHats/${myKey}/${hat.subKey}`);
      } catch (error) {
        console.warn("Couldn't remove the hat from your index", error);
      }

      // A default pointing at a hat that no longer exists would error on
      // every load until it self-healed.
      if (this.$store.state.dbKeyForHatTitle === hat.subKey) {
        this.$store.commit('setCurrentHat', null);
      }

      this.getMemberHats();
      this.$refs.closeDeleteHatModal.click();
      this.deleteHatTarget = null;
    },
    // Deleting a hat is the creator's call; anyone else gets "leave". Hats
    // from before createdBy existed have no creator on record, so they keep
    // the old anyone-may-delete behavior — and the last member standing may
    // always delete, since leaving would only orphan the hat.
    canDelete (hat) {
      const myKey = emailToMemberKey(this.$store.state.email);
      const members = Array.isArray(hat.members) ? hat.members : Object.values(hat.members || {});
      return !hat.createdBy || hat.createdBy === myKey || members.length <= 1;
    },
    async leaveHat (hat) {
      if (!hat) return;

      const myKey = emailToMemberKey(this.$store.state.email);
      // Fresh read for the same reason addNewMemberTo takes one: `members`
      // has to be written whole (it's an array), and writing it from a stale
      // page-load snapshot erases anyone added since. Failing the read fails
      // the leave — better than leaving with side effects.
      const fresh = await dbGet(hatPath(hat.title, hat.subKey));
      const members = (Array.isArray(fresh?.members) ? fresh.members : Object.values(fresh?.members || {}))
        .filter((email) => emailToMemberKey(email) !== myKey);

      // One atomic write, while we are still a member and allowed to make
      // it. The memberEmails removal is path-targeted so nobody else's
      // concurrent changes ride along.
      await dbPatch(hatPath(hat.title, hat.subKey), {
        members,
        [`memberEmails/${myKey}`]: null
      });

      try {
        await dbDelete(`userHats/${myKey}/${hat.subKey}`);
      } catch (error) {
        console.warn("Couldn't remove the hat from your index", error);
      }

      if (this.$store.state.dbKeyForHatTitle === hat.subKey) {
        this.$store.commit('setCurrentHat', null);
      }

      this.getMemberHats();
      this.$refs.closeLeaveHatModal.click();
      this.leaveHatTarget = null;
    },
    validateEmail (email) {
      const valid = String(email)
        .toLowerCase()
        .match(
          /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
        );

      return Boolean(valid);
    },
    clickAddHatModalButton () {
      this.$refs.addHatButton.click();
    },
    showMessage (message, delay, callBack) {
      delay = delay || 30000;

      this.message = message;

      setTimeout(() => {
        this.message = null;
        if (callBack) {
          callBack();
        }
      }, delay);
    },
    mostRecentTimeStamp (historyObj) {
      if (!historyObj) {
        return Date.now();
      }

      const history = Object.keys(historyObj).map((key) => {
        return historyObj[key];
      });

      let mostRecent;

      history.forEach((item) => {
        if (!mostRecent) {
          mostRecent = item.dateDrawn;
        } else if (item.dateDrawn > mostRecent) {
          mostRecent = item.dateDrawn;
        }
      });

      return mostRecent;
    }
  },
}
</script>

<style lang="scss">
  .hats {
    padding-top: 12px;

    // Reading a members list across a whole desktop screen is a chore;
    // phones keep the full width they always had.
    @media (min-width: 768px) {
      max-width: 720px;
      margin: 0 auto;
    }

    .message {
      color: var(--mh-ink);
    }

    .hats-list {
      .card-header {
        border-bottom-color: var(--mh-line);
        gap: 12px;
        padding: 14px 16px;
      }

      .hat-name {
        font-size: 1.2rem;
        font-weight: 800;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .hat-section {
        color: var(--mh-soft);
        font-size: 0.85rem;
        font-weight: 700;
      }

      .member {
        align-items: center;
        gap: 12px;
        justify-content: space-between;
        padding-left: 0;
        padding-right: 0;

        .member-email {
          min-width: 0;
          overflow-wrap: anywhere;
        }

        a {
          font-size: 0.85rem;
          font-weight: 700;
          white-space: nowrap;
        }
      }

      .hat-notifications {
        border-top: 1px solid var(--mh-line);
        padding-top: 0.75rem;

        .form-check-label {
          font-size: 0.9rem;
        }

        .hat-notifications-hint {
          font-size: 0.8rem;
        }
      }

      .mirror-feed {
        border-top: 1px solid var(--mh-line);
        padding-top: 0.75rem;

        .mirror-feed-toggle {
          font-size: 0.9rem;
          text-decoration: none;
        }

        .mirror-feed-blurb,
        .mirror-feed-hint {
          font-size: 0.8rem;
        }

        // The link is long and has no break opportunities; a phone gets a
        // field it can scroll rather than a card that overflows.
        .mirror-feed-url {
          font-size: 0.75rem;
        }
      }

      // The way out of a hat: last thing on the card, in the red only
      // deleting uses, and no bigger than a line of text.
      .hat-leave {
        border-top: 1px solid var(--mh-line);
        padding-top: 0.75rem;

        .btn-link {
          --bs-btn-color: var(--mh-red);
          --bs-btn-hover-color: var(--mh-red-dark);
          --bs-btn-active-color: var(--mh-red-dark);
          font-size: 0.9rem;
          text-decoration: none;
        }
      }
    }
  }

  ul {
    list-style: none;
  }
</style>
