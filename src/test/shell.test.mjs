// The iOS shell (ios/) is only Matt's. Everyone else must see no difference.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { isNativeShell, markNativeShell, nativePushAvailable } from '../utils/houseShell.js';
import { emailHash, handBackUrl, isOwner } from '../utils/shellHandoff.js';

const read = (f) => readFileSync(resolve(process.cwd(), f), 'utf8');
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';

describe('the shell changes nothing for anyone else', () => {
  it('every shell style starts with html.native-shell', () => {
    const selectors = read('src/assets/shell.css').replace(/\/\*[\s\S]*?\*\//g, '').split('}').flatMap((r) => r.split('{')[0].split(',')).map((s) => s.trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(10);
    for (const s of selectors) expect(s).toMatch(/^html\.native-shell/);
    expect(read('src/assets/theme.css')).not.toMatch(/native-shell/);
  });
  it('an ordinary browser is not the shell, and the module does nothing there', () => {
    expect(isNativeShell(SAFARI)).toBe(false);
    expect(isNativeShell(`${SAFARI} HouseShell/1`)).toBe(true);
    const added = [];
    expect(markNativeShell({ classList: { add: (c) => added.push(c) } })).toBe(false);
    expect(added).toEqual([]);
    expect(nativePushAvailable()).toBe(false);
  });
  it('the column is mounted only in the shell', () => {
    expect(read('src/App.vue')).toMatch(/<ShellColumn v-if="inShell && /);
  });
});

describe('the sign-in hand-off', () => {
  it('hands tokens back only for the owner', async () => {
    expect(await isOwner('someone@example.com')).toBe(false);
    expect(await isOwner('')).toBe(false);
    expect(await isOwner('A@B.co ', [await emailHash('a@b.co')])).toBe(true);
  });
  it('goes back to the shell through its own scheme', () => {
    expect(handBackUrl({ idToken: 'a b', accessToken: 'c' })).toBe('moviehat://auth#idToken=a+b&accessToken=c');
  });
});

describe('a shell device gets the same notification through Apple', () => {
  const apns = createRequire(import.meta.url)('../../aws-lambda/apnsSend.js');
  it('sends the payload the web subscriptions get', async () => {
    const sent = [];
    const payload = JSON.stringify({ notification: { title: 'Friday Night', body: 'Matt drew Heat', navigate: 'https://movie-hat.com/#/', tag: 'draw-1', app_badge: 2 } });
    const r = await apns.sendToShell({ apns: 'ab12'.repeat(16), sandbox: true }, payload, { env: { APNS_KEY: 'k', APNS_KEY_ID: 'id', APNS_TOPIC: 'com.mattgrosso.moviehat' }, send: async (x) => { sent.push(x); return { status: 200, reason: '' }; } });
    expect(r.delivered).toBe(true);
    expect(sent[0].body.aps.alert).toEqual({ title: 'Friday Night', body: 'Matt drew Heat' });
    expect(sent[0].body.aps.badge).toBe(2);
    expect(sent[0].body.navigate).toBe('https://movie-hat.com/#/');
    expect(apns.isShellRow({ endpoint: 'https://web.push.apple.com/x', keys: {} })).toBe(false);
  });
});

describe('the words under the hat\'s name', () => {
  it('say nothing while the hat is still being read', async () => {
    const { plaqueWords } = await import('../utils/hatPlaque.js');
    expect(plaqueWords(undefined)).toBe(null);
    expect(plaqueWords(null)).toBe(null);
  });
  it('count the hat in plain words', async () => {
    const { plaqueWords } = await import('../utils/hatPlaque.js');
    expect(plaqueWords(0).count).toBe('Nothing in the hat yet');
    expect(plaqueWords(1).count).toBe('1 movie in the hat');
    expect(plaqueWords(12).count).toBe('12 movies in the hat');
  });
  it('the plaque is only in the shell; everyone else keeps the count line', () => {
    const hat = read('src/components/Hat.vue');
    expect(hat).toMatch(/<header v-if="inShell" class="hat-plaque">/);
    expect(hat).toMatch(/<p class="current-count">/);
  });
  it('the plaque and the logo never show together: plaque only beside the column', () => {
    const css = read('src/assets/shell.css');
    expect(css).toMatch(/html\.native-shell:not\(\.shell-column\) \.hat-plaque \{ display: none; \}/);
    expect(css).toMatch(/html\.native-shell\.shell-column \.current-count \{ display: none; \}/);
    expect(css).toMatch(/html\.native-shell\.shell-column \.header-wrapper > \.header \{ display: none; \}/);
  });
});
