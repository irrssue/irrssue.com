# Project: irrssue.com

Personal portfolio and writing site. An Astro app rendered on request on the owner's home server (Node 22, PM2, Cloudflare tunnel), with one SQLite database for posts, projects, bookmarks, gems and the admin login. Design philosophy: minimal, fast, stable, and easy to extend.

## Structure
- `src/pages/`: public pages (`index.astro`, `work/`, `writing/`, `bookmarks/`, `404.astro`) and the admin under `src/pages/admin/`
- `src/layouts/Site.astro`: the frame every public page shares (head, `#pjax-root`, header, hidden YouTube player); `Admin.astro` for the admin
- `src/components/`: header, post layout, ink drawing, social links, music control, the post editor form
- `src/lib/`: `db.js` (SQLite, migrations), `content.js` (what public pages read), `admin.js` (what the admin writes, with checks), `markdown.js` (post rendering and URL safety), `auth.js` (password, sessions, setup links, sign-in limits)
- `src/middleware.js`: old-address redirects, the admin gate, security headers
- `public/`: served as-is — `css/`, `javascript/`, `fonts/`, `images/`, `previews/`, the stand-alone pages `echoes/`, `solarsystem/`, `resume/`, and `admin-assets/`
- `scripts/`: `seed.mjs` (one-time import of `seed/`), `admin-link.mjs` (password link), `backup.mjs`
- `deploy/`: server update script, PM2 config and the runbook
- `test/`: unit tests (`npm test`)

## Tech
- Astro with `@astrojs/node`, `output: 'server'`; Node's built-in `node:sqlite`; `markdown-it` for posts
- No client-side framework: public pages are plain HTML, CSS and vanilla JavaScript loaded by `public/javascript/capability.js`
- Pages are rendered on request, so admin changes are live immediately

## Design Direction
- The design is Tiles (`docs/design/tiles/`), in `public/css/stillness.css`: warm light paper (`#f4efe4`, `--clay` `#a8452b`) for a new visitor, with a dark theme by the header button (remembered by `theme.js`), Fraunces (upright and italic, self-hosted) and Instrument Sans. Four place colours (`--b-clay` Work, `--b-sage` Videos, `--b-sky` Writing, `--b-oat` Bookmarks) and `--tile-ink` for text on them. The homepage tiles have no colour: each is a big hand-drawn icon (drawn in `Tiles.astro`) over its name. The places live in one list, `src/lib/places.js`, used by `Tiles.astro` (the 2x2 tiles on home) and `Places.astro` (the dotted footer row, now only on the missing page). No top bar: the header is the name and the theme button (`SiteNav.astro`). Home is the headline, links and four tiles. The music player (back, play, skip) lives in the header menu on every page, and nowhere else. Writing is posts grouped by year, date and title only; Bookmarks is a narrow centred list of coloured rows. Work, Writing and Bookmarks have no footer. Work is "the roll" (`public/javascript/work.js`, loaded only there; the plain list without scripts) and must stay quick with hundreds of projects: only rows near the choice exist and pictures load when the roll pauses. The missing page is "Wrong turn." beside a hand-drawn signpost whose arms link to Home, Work, Writing and Bookmarks (`404.astro`, no scripts); a post (`PostPage.astro`) is a centred 720px column set like an essay page: Source Serif 4 text (16 to 17px, line height 1.53, 20px between paragraphs) with bold Inter title and headings (`--read-serif`, `--read-sans`), a sage pen band when it has no cover, a floating "Writing" pill (bottom-left under 900px) and a rule, All writing and the social links at its end. `sky.js`, `Horizon.astro` and their CSS are no longer on the home page and are kept until the owner decides to delete them. `site.js` runs the page behaviour, `now-playing.js` the music
- Everything in `public/css/stillness.css` except the fonts sits inside one `@supports (--gate: 0)` block — never add rules outside it
- Browsers without CSS custom properties skip that file and get `public/css/legacy.css` instead (every rule scoped under `html.legacy`) — keep it working when changing markup

## CSS Rules
- Use CSS custom properties (variables) for all design tokens — they're defined in `:root {}` at the top of `public/css/stillness.css`
- Themes are two sets of token values, switched by `data-theme` on `<html>` (stamped by `public/javascript/theme.js`) — never write a second stylesheet for a theme
- Reuse existing tokens (`--paper`, `--ink`, `--muted`, `--line`, `--soft`, `--clay`, …) before adding new ones
- Reference variables everywhere; never hardcode colors, fonts, or spacing values inline
- Keep CSS minimal and hand-written; no utility class patterns
- Mobile-responsive: test at 375px and 768px breakpoints

## Code Rules
- In `.astro` files, write `<script is:inline>` and `<style is:inline>`: the site's scripts and styles are served from `public/` unchanged
- Link the site's own stylesheets and scripts through `asset()` in `src/lib/assets.js` (the layouts already do): it adds a content fingerprint (`?v=`) so a deploy never meets an old cached copy
- Every link or image address that comes from the database goes through the checks in `src/lib/markdown.js`
- Every admin form is checked in `src/lib/admin.js` before it is saved; database access uses prepared statements only
- Semantic HTML, accessible (alt text, contrast, keyboard), and every public page must work without JavaScript
- No new dependencies unless truly needed

## Performance
- Target sub-1-second load time. No heavy assets.
- Zero external requests on initial load (no Google Fonts CDN, no analytics scripts, no icon libraries)
- Optimize all images (compress, use modern formats like WebP) before committing

## Testing and Deployment
- Before pushing: `npm test` and `npm run build` must pass; for page changes, run the built site (`npm start` with `SITE_DB` set) and load the pages
- Push to `main` = live within about two minutes: the server's `deploy/deploy.sh` pulls, tests, builds into a new folder, swaps it in and puts the old build back if the site does not answer
- Content (posts, projects, bookmarks, gems) lives in the server's database, not in Git; `seed/` is only the one-time import

## Commit & Push After Every Change
After every change: `git add` the changed files, commit with a readable message that says what changed for a visitor (not which file), and push to `main`. Each task is its own commit.

## Important
- Never commit `.env` files, databases (`data/`), or tokens
- Internal links use root-relative, slash-terminated URLs (e.g., `/writing/`)
- Never change the database schema without a new entry in `MIGRATIONS` in `src/lib/db.js`
