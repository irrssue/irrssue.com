# Saw Thura Zaw's playground

My personal portfolio and writing site. Live at **[irrssue.com](https://irrssue.com)**, served from my home server.

The whole thing is intentionally minimal: fast to load, easy to read, and simple to extend.

## What's here

- **Homepage** — intro, music player, writing, and the rotating ring of projects.
- **Writing** — blog posts, listed by year. Written and published from the admin at `/admin/`.
- **Bookmarks** — a curated list of links, grouped by year.
- **Resume**, **Echoes** and **Solar System** — stand-alone pages.

## Tech

- [Astro](https://astro.build) renders every page on request on the home server (Node 22, PM2), behind a Cloudflare tunnel.
- One SQLite database holds posts, projects, bookmarks, gems and the admin login, backed up nightly.
- The pages themselves are still plain HTML, CSS and vanilla JavaScript: no client-side framework, self-hosted fonts, no analytics, and they work without JavaScript.

## Structure

```
src/pages/        Public pages and the admin (/admin/)
src/components/   Shared pieces of markup (menu, hero, post layout, lists)
src/layouts/      Page frames for the public site and the admin
src/lib/          Database, Markdown, login and the admin's checks
public/           Files served as they are: css/, javascript/, fonts/, images/, previews/,
                  echoes/, solarsystem/, resume/ and the admin's own styles and script
scripts/          seed (import old content), admin-link (password link), backup
deploy/           How the home server runs and updates the site
seed/             The content as it was on GitHub Pages, imported once
test/             Unit tests (npm test)
```

## Design

Minimal and calm — the current design lives in `public/css/stillness.css`, with `public/css/legacy.css` as a plain fallback for older browsers.
All design tokens (colors, fonts, spacing) live as CSS custom properties in `:root`, and the site supports light and dark themes.

## Local development

Needs Node 22.23.4 or newer (22.x).

```bash
npm ci
SITE_DB=./data/site.db node scripts/seed.mjs   # a local copy of the content
npm run dev                                     # http://localhost:4321
npm test
```

For the admin locally, make a password link with `SITE_URL=http://localhost:4321 node scripts/admin-link.mjs`.

## Writing a post

Sign in at `/admin/`, choose **New post**, write in Markdown (drop or paste images to upload them), then **Save draft** or **Publish**. A published post is live immediately.

## Deploying

Pushing to `main` is enough: the server checks GitHub every two minutes, tests and builds the new version, and switches to it only if it works. See [deploy/README.md](deploy/README.md).
