> **Superseded** for the home, /writing, /bookmarks and post pages by `docs/design/tiles/HANDOFF.md`. This file stays as history. `/work` keeps its current design.

# Ring Horizon — design handoff for Claude Code

Redesign of the home page, `/writing/` and `/bookmarks/`, plus the site header, in the "Ring Horizon" direction Liam picked.
Start by looking at the three screenshots in this folder, then read this file.

| File | What it is |
| --- | --- |
| `home.png` | Home, 1440×900 |
| `writing.png` | `/writing/`, 1440×900 |
| `bookmarks.png` | `/bookmarks/`, 1440×900 |
| `post.png`, `post-mobile.png` | A single post, 1440 wide and 375 wide. Specified in `HANDOFF-POST.md`, not here. |
| `reference/*.html` | The same screens (home, writing, bookmarks, post) as plain static HTML. Exact CSS values live here (sizes, gaps, colours, SVG). Reference only: not served, not production code. |

The screenshots use placeholder content (`[Post title]`, `[domain.com]`). Real content comes from the database through `src/lib/content.js`.

## The feel

Dusk, a ring, a low sun on a horizon line. Warm dark paper, a light serif, one amber accent. Calm, minimal, a little philosophical. Navigation is part of the page, not a bar across the top.

## Hard rules from CLAUDE.md that this design must still obey

- Design tokens go in `:root` and `:root[data-theme="dark"]` inside the `@supports (--gate: 0)` block of `public/css/stillness.css`. Reuse existing token names (`--paper`, `--ink`, `--muted`, `--line`, `--clay`…) and change their values rather than adding a parallel set. No hardcoded colours in markup.
- Keep `public/css/legacy.css` working for the new markup (scoped under `html.legacy`).
- Zero external requests. The mockups used Google Fonts for preview only. Self-host every font.
- Every page works without JavaScript. Semantic HTML, keyboard and contrast checks.
- Internal links are root-relative and end with a slash. `src/lib/markdown.js` checks still apply to every link from the database.
- `<script is:inline>` / `<style is:inline>` in `.astro` files. Assets go through `asset()`.
- Test at 375px and 768px. Run `npm test` and `npm run build`, then load the built site.
- This is a visual change, so no schema change and no new dependency.

## Tokens (dark theme = this design)

| Token idea | Value | Use |
| --- | --- | --- |
| paper | `#15120E` | page background |
| ink | `#EFE8DA` | text, ring, icons |
| muted | `#A89F8F` | dates, domains, sub line, inactive icons (4.5:1 on paper) |
| line | `#3A332A` | hairlines between rows, nav rule |
| line-strong | `#4A4236` | outline of the play button |
| accent | `#E3A25F` (amber) | sun, italic emphasis, current-page nav, hover, focus ring |

Light theme: the site keeps its light/dark toggle (`data-theme`, `theme.js`). The mockups are dark only. A proposed light counterpart, **not designed or reviewed yet**: paper `#ECE9E1`, ink `#22211D`, muted `#5F5C54`, line `#C9C5B9`, accent `#A8452B` (amber fails contrast on light paper). Check it by eye before shipping.

Fonts:
- **Fraunces** for titles, headline, nav, names. Weight 300 for big text, 400 for small. Upright and italic. `public/fonts/` already has `fraunces-300/400/500.woff2` upright. Add a self-hosted Latin-subset **italic** (OFL), because the italic carries the headline emphasis and the nav.
- **Sans** for the sub line, dates, domains, track artist. The mockups use DM Sans; Instrument Sans is already self-hosted and close enough. Use Instrument Sans unless Liam asks otherwise.
- Update the `fonts` preload list in `src/layouts/Site.astro` to match what every page draws with.

## Header and navigation (replaces `SiteNav.astro`)

No top nav bar. Remove the `Work / Writing / Bookmarks` row.

- **Wordmark** "Thura Zaw": plain link to `/`, top-left, Fraunces 21px, 44px tall target, 32px from the top.
- **Theme button**: icon-only (half-filled circle), top-right, 44×44, `aria-label` kept, muted colour. It stays hidden without JS as it is today.
- **Main navigation**: a vertical list in the left column of every page. Four links: **Work** (`/work/`), **Videos** (`https://www.youtube.com/@irrssue`, new tab, `rel="noopener noreferrer"`), **Writing** (`/writing/`), **Bookmarks** (`/bookmarks/`).
  - Fraunces italic 26px, rows at least 44px tall, a 1px `line` rule above the list, max width 280px.
  - Other pages: label left, small `↗` arrow right (inline SVG, 16px). On hover the colour goes to accent and the arrow moves `translate(2px,-2px)` over .2s.
  - Current page: accent colour, a 8px accent dot before the label instead of the arrow, `aria-current="page"`.
  - Home has no current item.
- Home used to say "Projects"; the nav now says "Work" to match the route. Confirm with Liam.
- Pages not designed yet (`/work/` roll, posts, 404, admin is out of scope) must still show the wordmark, the theme button and a way to reach the four links. Simplest: the same left-column list pattern, or a footer list. Do not bring the top bar back. Ask Liam if unsure.

## Page frame

- Page: full-width, `min-height` about one screen, padding-inline `clamp(20px, 5vw, 96px)`.
- Content container: `max-width: 1248px`, centered, top padding 96–120px.
- Two columns that wrap: left `flex: 0 0 300px` (inner pages) or `flex: 1 1 480px` (home), right `flex: 1 1 480px`, column gap 64px, row gap 32–48px. Under about 900px they stack, left column first.

## Home (`src/pages/index.astro`, `home.png`)

Left column, top to bottom (gap 24px):
1. Headline, Fraunces 300, `clamp(34px, 3.8vw, 54px)`, line-height 1.12, letter-spacing −0.02em, `text-wrap: balance`. Existing sentence unchanged. Italic accent on **explore** and **a part of it.**
2. Sub line, sans 18px, muted: "I make videos on YouTube and I'm building snapsher.com." Existing copy and links. snapsher.com is ink-coloured, underlined with an accent underline.
3. A row: the four social icons (existing `Social.astro` content, restyled as 44px square outline icons, muted, accent on hover) and the music control (see below).
4. The main navigation list.

The photo from the old intro (`profile.webp`) is not in this design. Ask Liam whether to keep it.

Right column: the Ring Horizon drawing, `min(620px, 100%)` square, vertically centered. Build it as one inline SVG, decorative (`aria-hidden`), `viewBox="0 0 620 620"`:
- Ring: circle `cx=310 cy=310 r=260`, no fill, stroke `ink` width 2, round caps, `stroke-dasharray="1480 154"`, `transform="rotate(-33 310 310)"`. The gap sits at the upper right.
- Faint second ring: `r=256`, stroke width 0.8, opacity 0.4, `stroke-dasharray="1380 228"`, `rotate(20 310 310)`.
- Horizon: line `x1=70 x2=550 y=330`, stroke `ink`, width 1, opacity 0.5.
- Sun: `<path d="M220 330a90 90 0 0 1 180 0z">` filled accent.
- Reflection: `<path d="M220 330a90 45 0 0 0 180 0z">` filled accent, opacity 0.18 (a real half-ellipse; the reference HTML approximates it with CSS).

Music control: use the existing `Music.astro` and `now-playing.js` behaviour. Restyle as a 44px round outline button with an accent play triangle, then track title (Fraunces 18px) over artist (sans 13px, muted). The old design put the player in the middle of the ring; here it sits in the left column.

`enso.js` (the brush-painted ring with words on it) and the `data-enso` markup become unused on the home page. Retire them cleanly, including the `home` branch in `Site.astro` and the ring rules in `stillness.css`, but check `capability.js` and `pjax.js` for references first. Optional polish: draw the ring once per session with a `stroke-dashoffset` animation, and skip it for `prefers-reduced-motion`.

## Inner pages: shared left column (`writing.png`, `bookmarks.png`)

Top to bottom, 28px gap:
1. Emblem: the same drawing as home at 112×112, linked to `/` (`aria-label="Home"`). Use thicker strokes so it reads small: ring 12, horizon 6, ring `rotate(-33)`. Same sun and reflection paths. No second ring.
2. Page title, Fraunces 300: "Writing" at `clamp(44px, 4.6vw, 64px)`, "Bookmarks" at `clamp(38px, 3.8vw, 54px)`, line-height 1.05.
3. The main navigation list with the current page marked.
4. The four social icons.

## `/writing/` list (`src/pages/writing/index.astro`)

Right column, a list of `publishedPosts()`, newest first (keep `<ol>`, `<time datetime>`). Each row is one link:
- Grid `132px 1fr auto`, column gap 16px, `min-height: 96px`, 1px `line` rule on top, and a closing rule under the last row.
- Date: sans 13px, muted, `post.dateLabel`.
- Title: Fraunces 300, 28px, letter-spacing −0.01em.
- Arrow `↗` on the right; the whole row turns accent on hover.
- Empty state: "Nothing written yet." muted, same position.

Decisions to confirm with Liam (the mockup drops these existing features):
- The topic filter buttons and the hand-drawn ink blocks (`Ink.astro`, `topicColumns`): keep, restyle, or drop. If kept, show the topic as a small muted label.
- The existing long headline ("Things I found in life…") versus the plain title "Writing".
- Year routes (`writing/[year]`) and post pages need the same tokens, fonts and left column. They are not mocked up.

## `/bookmarks/` list (`src/pages/bookmarks/index.astro`)

Right column, a grid of `bookmarks()` entries, newest first: `grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr))`, column gap 48px, a closing rule under the grid.
- Each item is one link, `min-height: 104px`, 1px `line` rule on top, grid `1fr auto`.
- Host in sans 13px muted above the title in Fraunces 300, 24px, line-height 1.2. Arrow `↗` at the right.
- Links open in a new tab with `rel="noopener noreferrer"`. Keep the URL safety checks. Keep the "(untitled)" fallback.
- The mockup omits the date. The old cards show `host · date`; keep the date in the muted line unless Liam says otherwise.
- Empty state: "Nothing kept yet."

## Hover, focus, motion

- Links, rows and icons: colour change to accent only. No underline changes except the sub-line link.
- `:focus-visible`: 2px accent outline, 3px offset.
- Motion limited to the arrow nudge and the optional ring draw; honour `prefers-reduced-motion`.

## Suggested order

1. Tokens and fonts (including the Fraunces italic), preload list.
2. New header and the shared left column component (wordmark, theme button, emblem, nav list, social icons). One component so every page gets it.
3. Home.
4. `/writing/` and `/bookmarks/`.
5. Light theme values; `legacy.css`; 375 and 768 widths.
6. Pages not mocked up (work, posts, year pages, 404) inherit the frame and nav. Ask before redesigning them.
7. Update the "Design Direction" section of `CLAUDE.md` once it ships.

## Done when

- Screenshots at 1440×900 match `home.png`, `writing.png`, `bookmarks.png` with real content.
- No external requests, works with JavaScript off, keyboard-usable, 44px targets, contrast at least 4.5:1.
- `npm test` and `npm run build` pass, and the built site loads on every public page.

## Open questions for Liam

1. Default theme: dark (this design) or keep light for new visitors?
2. "Projects" renamed to "Work" in the nav?
3. Keep the profile photo on home?
4. Topic filter and ink drawings on `/writing/`: keep, restyle or drop?
5. Header for pages not mocked up (`/work/`, posts, 404): same left-column pattern?
