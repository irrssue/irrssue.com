# Running irrssue.com on the home server

The site is an Astro app run by PM2 as `irrssue` on `127.0.0.1:3010`, reached
from the internet through the Cloudflare tunnel. Posts, projects, bookmarks,
gems and the admin login live in one SQLite file, `~/data/irrssue/site.db`.

| What | Where |
|---|---|
| Code | `~/projects/irrssue.com` (a clone of this repo) |
| Database | `~/data/irrssue/site.db` |
| Backups | `~/irrssue-backups/site-*.db`, nightly at 03:40, newest 30 kept |
| Logs | `pm2 logs irrssue`, `~/logs/irrssue-deploy.log`, `~/logs/irrssue-backup.log` |
| Node | 22.23.5 from nvm (`~/.nvm/versions/node/v22.23.5`) |
| Uploads | passed on to the media service on port 8088 with `~/.media-upload-token` |

## Updating

Cron runs `deploy/deploy.sh` every two minutes. It pulls new commits from the
tracked branch, runs the tests, builds into `dist-next/`, swaps it in, reloads
PM2 and checks the site answers; if it does not, the previous build goes back.
Run it by hand with `deploy/deploy.sh --force`.

## Admin password

There is one admin password. To set or reset it, make a one-time link (it
works once, for an hour) and open it:

```sh
cd ~/projects/irrssue.com
SITE_DB=~/data/irrssue/site.db ~/.nvm/versions/node/v22.23.5/bin/node scripts/admin-link.mjs
```

## Restoring a backup

```sh
pm2 stop irrssue
cp ~/data/irrssue/site.db ~/data/irrssue/site.db.before-restore
cp ~/irrssue-backups/site-YYYYMMDDTHHMMSSZ.db ~/data/irrssue/site.db
rm -f ~/data/irrssue/site.db-wal ~/data/irrssue/site.db-shm
pm2 start irrssue
```

## Setting up from nothing

```sh
nvm install 22.23.5
git clone https://github.com/irrssue/irrssue.github.io.git ~/projects/irrssue.com
cd ~/projects/irrssue.com
export PATH=~/.nvm/versions/node/v22.23.5/bin:$PATH
npm ci && npm run build
SITE_DB=~/data/irrssue/site.db node scripts/seed.mjs   # only into an empty database
pm2 start deploy/ecosystem.config.cjs && pm2 save
```

Crontab lines:

```
*/2 * * * * $HOME/projects/irrssue.com/deploy/deploy.sh >> $HOME/logs/irrssue-deploy.log 2>&1
40 3 * * * cd $HOME/projects/irrssue.com && SITE_DB=$HOME/data/irrssue/site.db BACKUP_DIR=$HOME/irrssue-backups $HOME/.nvm/versions/node/v22.23.5/bin/node --disable-warning=ExperimentalWarning scripts/backup.mjs >> $HOME/logs/irrssue-backup.log 2>&1
```

The tunnel (`/etc/cloudflared/config.yml`) needs these two entries above the
final catch-all rule, then `sudo systemctl restart cloudflared`:

```yaml
  - hostname: irrssue.com
    service: http://localhost:3010
  - hostname: www.irrssue.com
    service: http://localhost:3010
```
