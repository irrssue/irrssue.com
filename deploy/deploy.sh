#!/usr/bin/env bash
# Brings the home server up to date with GitHub. Cron runs it every two
# minutes; it does nothing unless the tracked branch has new commits. The
# running site is replaced only after the tests and the build pass, and it
# is put back if the new version does not answer.
#
#   deploy/deploy.sh            update if GitHub has something new
#   deploy/deploy.sh --force    rebuild and restart even if not
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BRANCH="${DEPLOY_BRANCH:-main}"
PORT="${PORT:-3010}"
export PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH"
export ASTRO_TELEMETRY_DISABLED=1

cd "$APP_DIR"
exec 9>"$APP_DIR/.deploy.lock"
flock -n 9 || exit 0

git fetch -q origin "$BRANCH"
OLD="$(git rev-parse HEAD)"
NEW="$(git rev-parse "origin/$BRANCH")"
if [ "$OLD" = "$NEW" ] && [ "${1:-}" != "--force" ]; then exit 0; fi

echo "[$(date -Is)] deploying ${NEW:0:7} (was ${OLD:0:7})"
git merge -q --ff-only "origin/$BRANCH"

# Reinstall libraries only when they changed.
if [ ! -d node_modules ] || ! git diff --quiet "$OLD" "$NEW" -- package-lock.json; then
    npm ci --no-audit --no-fund --loglevel=error
fi
npm test --silent >/dev/null
rm -rf dist-next
ASTRO_OUT_DIR=./dist-next npm run build --silent >/dev/null

rm -rf dist-old
[ -d dist ] && mv dist dist-old
mv dist-next dist
pm2 reload irrssue --update-env >/dev/null

healthy() {
    for _ in $(seq 1 15); do
        curl -fs -o /dev/null "http://127.0.0.1:$PORT/" && curl -fs -o /dev/null "http://127.0.0.1:$PORT/writing/" && return 0
        sleep 1
    done
    return 1
}
if healthy; then
    echo "[$(date -Is)] deployed ${NEW:0:7}"
else
    echo "[$(date -Is)] ${NEW:0:7} did not answer; putting the previous version back" >&2
    rm -rf dist-failed
    mv dist dist-failed
    mv dist-old dist
    pm2 reload irrssue --update-env >/dev/null
    exit 1
fi
