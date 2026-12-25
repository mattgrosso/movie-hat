// What the push Lambda's bundle needs, and whether it loads (2026-12-25).
//
// scripts/deploy-push-lambda.sh used to copy a hand-typed list of five files
// into the deployed bundle and upload it with no check at all. A new helper
// left off that list, or a syntax error, would stop the function loading, and
// Sentry would never hear: the reporter only starts once index.js has loaded.
// Draw alerts, "ready to watch" and "somebody wants in" would just stop.
//
//   node scripts/lambdaBundle.mjs files            # local files to ship, one per line
//   node scripts/lambdaBundle.mjs load <bundleDir> # require index.js there, with dummy settings

import { readFileSync } from 'fs';
import { dirname, join, normalize } from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ENTRY = 'aws-lambda/push-notify.js';

// require('./x') and require('./x.js') only: packages (web-push) come from the
// deployed bundle's own node_modules and Node's built-ins need nothing.
export function localRequires (source) {
  const found = [];
  for (const match of source.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
    const spec = match[1].endsWith('.js') ? match[1] : `${match[1]}.js`;
    if (!found.includes(spec)) found.push(spec);
  }
  return found;
}

// Every local file the entry pulls in, following requires through helpers.
// Paths are relative to the repo; the entry itself comes first.
export function bundleFiles (entry = ENTRY, read = (path) => readFileSync(join(ROOT, path), 'utf8')) {
  const files = [];
  const visit = (path) => {
    if (files.includes(path)) return;
    files.push(path);
    for (const spec of localRequires(read(path))) visit(normalize(join(dirname(path), spec)));
  };
  visit(entry);
  return files;
}

// Settings the function reads at the top of the file. Only the VAPID pair is
// used at load (webpush.setVapidDetails throws on a missing or malformed key);
// FIREBASE_SA and the Apple key are read inside the handlers.
const LOAD_CHECK = `
  const { generateVAPIDKeys } = require('web-push');
  const keys = generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  const fn = require('./index.js');
  if (typeof fn.handler !== 'function') { console.error('index.js loaded but exports no handler'); process.exit(1); }
  console.log('index.js loads and exports a handler');
`;

export function loadCheck (bundleDir) {
  // A clean environment so nothing from this shell (a real key) leaks in.
  const result = spawnSync(process.execPath, ['-e', LOAD_CHECK], {
    cwd: bundleDir,
    env: { PATH: process.env.PATH },
    encoding: 'utf8',
    timeout: 20000
  });
  return { ok: result.status === 0, output: `${result.stdout || ''}${result.stderr || ''}`.trim() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, dir] = process.argv.slice(2);
  if (command === 'files') {
    console.log(bundleFiles().join('\n'));
  } else if (command === 'load' && dir) {
    const { ok, output } = loadCheck(dir);
    console[ok ? 'log' : 'error'](output);
    process.exit(ok ? 0 : 1);
  } else {
    console.error('usage: node scripts/lambdaBundle.mjs files | load <bundleDir>');
    process.exit(2);
  }
}
