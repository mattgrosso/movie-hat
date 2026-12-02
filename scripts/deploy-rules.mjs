// The one way to put database rules live:
//
//   yarn deploy-rules
//
// 1. Rebuilds database.rules.json from scripts/generate-hat-rules.mjs, so a
//    forgotten re-run can't ship stale rules.
// 2. Runs the emulator rules tests (yarn test:emulated): who can read, join
//    and delete a hat, the userHats index, push settings, siteUsers and
//    requests, all against a real database with these exact rules.
// 3. Only if every one passes, `firebase deploy --only database`.
//
// The rules are what stand between a stranger and every family's hats, and a
// slip the other way shows every user an empty app, so nothing red goes out.
// Still do it with `yarn restore-hats` in reach. The emulator needs Java
// (Homebrew openjdk), which test:emulated puts on the PATH itself.
//
// Rules files are shared with Cinema Roll and Movie Requests, which read and
// write this same database: a change here may need a matching one there.

import { spawnSync } from 'child_process';

const run = (label, command, args) => {
  console.log(`\n→ ${label}`);
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`\n✗ ${label} failed — the rules were NOT deployed.`);
    process.exit(result.status ?? 1);
  }
};

run('Rebuilding database.rules.json', 'node', ['scripts/generate-hat-rules.mjs']);
run('Testing the rules against the emulator', 'yarn', ['test:emulated']);
run('Deploying the rules', 'firebase', ['deploy', '--only', 'database', '--project', 'movie-hat-9c418']);

console.log('\n✓ Rules tested and live.');
