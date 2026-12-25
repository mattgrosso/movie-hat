#!/bin/sh
set -e

# Ships aws-lambda/push-notify.js to Lambda `movie-hat-push` (profile
# personal, us-east-1, handler index.handler). Env vars — FIREBASE_SA and the
# VAPID pair — live on the function; this only ever replaces code.
#
# Written 2026-09-20, when per-hat notification settings needed the fan-out
# change shipped and this repo had no script to do it: the function had been
# updated by hand each time. Follows Cinema Roll's recipe rather than
# every-street's, i.e. it starts from the BUNDLE THAT IS DEPLOYED and swaps
# our files in, so a redeploy can never quietly bump web-push to whatever npm
# is serving today.
#
# 2026-12-25: checks before and after. It used to upload with none, and a
# function that fails to load never reaches Sentry (the reporter starts only
# once index.js has loaded), so the pushes would just stop. Now:
#   1. the Lambda's own tests run;
#   2. the files to ship come from what index.js actually requires
#      (scripts/lambdaBundle.mjs), not a typed list;
#   3. the finished bundle is loaded with plain Node and dummy keys, so a
#      missing file or syntax error stops here, before anything is uploaded;
#   4. after the upload, scripts/check-push-lambda.mjs waits for the update
#      and watches the next scheduled run or two for errors.
#
#   sh scripts/deploy-push-lambda.sh

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# x86 python dies with "Bad CPU type" on this Mac — the arm64 build is the one.
AWS="$HOME/aws-cli/aws"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT
cd "$ROOT"

echo "Testing the Lambda's code..."
yarn -s vitest run src/test/pushFit.test.js src/test/dbRetry.test.js \
  src/test/hatNotifications.test.mjs src/test/lambdaBundle.test.mjs src/test/shell.test.mjs

URL=$("$AWS" lambda get-function --function-name movie-hat-push --profile personal \
  --region us-east-1 --query 'Code.Location' --output text)
curl -sf -o "$BUILD/current.zip" "$URL"
mkdir -p "$BUILD/bundle"
(cd "$BUILD/bundle" && unzip -q -o ../current.zip)

FILES=$(node scripts/lambdaBundle.mjs files)
for FILE in $FILES; do
  if [ "$FILE" = "aws-lambda/push-notify.js" ]; then
    cp "$FILE" "$BUILD/bundle/index.js"
  else
    cp "$FILE" "$BUILD/bundle/"
  fi
done
echo "Bundle: $(echo $FILES | tr '\n' ' ')"

if ! node scripts/lambdaBundle.mjs load "$BUILD/bundle"; then
  echo "✗ The bundle does not load. Nothing was uploaded."
  exit 1
fi

(cd "$BUILD/bundle" && zip -q -r ../function.zip .)

"$AWS" lambda update-function-code --function-name movie-hat-push \
  --zip-file "fileb://$BUILD/function.zip" --profile personal --region us-east-1 \
  --query 'LastModified' --output text
echo "movie-hat-push updated"

node scripts/check-push-lambda.mjs
