// After deploy-push-lambda.sh uploads: did the new code's scheduled runs go
// through? Waits for the update to settle, then watches CloudWatch's Errors
// and Invocations for movie-hat-push from the moment of the upload, until a
// run or two has been seen (the sweep fires every two minutes) or about five
// minutes pass. Like check-live.mjs, a failure here means the code is already
// up: it is a "go look", not a rollback.
//
//   node scripts/check-push-lambda.mjs [--minutes=5]

import { execFileSync } from 'child_process';
import { homedir } from 'os';
import { join } from 'path';

const AWS = join(homedir(), 'aws-cli', 'aws');
const BASE = ['--profile', 'personal', '--region', 'us-east-1', '--output', 'json'];
const FUNCTION = 'movie-hat-push';
const minutesArg = process.argv.find((arg) => arg.startsWith('--minutes='));
const budgetMs = (Number(minutesArg?.split('=')[1]) || 5) * 60000;

const aws = (...args) => JSON.parse(execFileSync(AWS, [...args, ...BASE], { encoding: 'utf8' }) || 'null');

execFileSync(AWS, ['lambda', 'wait', 'function-updated', '--function-name', FUNCTION, ...BASE], { stdio: 'inherit' });
const config = aws('lambda', 'get-function-configuration', '--function-name', FUNCTION);
if (config.LastUpdateStatus !== 'Successful') {
  console.error(`✗ ${FUNCTION} update ended ${config.LastUpdateStatus}: ${config.LastUpdateStatusReason || ''}`);
  process.exit(1);
}
// Whole minutes only: CloudWatch counts in one-minute buckets, and the bucket
// holding the upload may include a run of the old code, so start after it.
const since = new Date(Math.ceil(new Date(config.LastModified).getTime() / 60000) * 60000);

const sum = (metric) => {
  const { Datapoints = [] } = aws('cloudwatch', 'get-metric-statistics',
    '--namespace', 'AWS/Lambda', '--metric-name', metric,
    '--dimensions', `Name=FunctionName,Value=${FUNCTION}`,
    '--start-time', since.toISOString(), '--end-time', new Date(Date.now() + 60000).toISOString(),
    '--period', '60', '--statistics', 'Sum');
  return Datapoints.reduce((total, point) => total + point.Sum, 0);
};

const started = Date.now();
console.log(`Watching ${FUNCTION}'s runs since ${since.toISOString()} (up to ${budgetMs / 60000} min)...`);
for (;;) {
  const runs = sum('Invocations');
  const errors = sum('Errors');
  if (errors > 0) {
    console.error(`✗ ${errors} of ${runs} run(s) since the upload failed. Check the function's logs and Sentry.`);
    process.exit(1);
  }
  if (runs >= 2) {
    console.log(`✓ ${runs} runs since the upload, no errors.`);
    process.exit(0);
  }
  if (Date.now() - started > budgetMs) {
    if (runs === 1) {
      console.log('✓ 1 run since the upload, no errors (stopped waiting for a second).');
      process.exit(0);
    }
    console.error('? No runs counted since the upload yet. CloudWatch can lag; look again in a few minutes.');
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 30000));
}
