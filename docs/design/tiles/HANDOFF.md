# Tiles: handoff for the home, /writing, /bookmarks and post pages

**This replaces Ring Horizon** (`docs/design/ring-horizon/`) on those four pages. **Leave `/work` alone** (markup, `work.js`, layout). The 404 page is not redesigned either; it only gets the new header and footer pattern.

Pictures here are renders of the design, with placeholder text in `[brackets]`:

| Page | Desktop 1440 | Phone 375 | Static reference |
| --- | --- | --- | --- |
| Home, dark (default) | `home-dark.png` | `home-dark-mobile.png` | `reference/home-dark.html` |
| Home, light | `home-light.png` | `home-light-mobile.png` | `reference/home-light.html` |
| /writing (dark) | `writing.png` | `writing-mobile.png` | `reference/writing.html` |
| /bookmarks (dark) | `bookmarks.png` | `bookmarks-mobile.png` | `reference/bookmarks.html` |
| Post (light) | `post.png` | `post-mobile.png` | `reference/post.html` |

Open the reference HTML files for exact sizes, spacing and colours. They are pictures of the design, not code to copy: build with the site's own tokens and components.

## The idea

One dark, warm page with four coloured tiles as the way around. No top bar. Fraunces light for big words, Instrument Sans for small ones. Every page has the same frame: name top-left, theme button top-right, content, and at the bottom the four places (as coloured dots) plus the social icons.

## Tokens (`public/css/stillness.css`)

Keep the single `@supports (--gate: 0)` block. Reuse the existing tokens; the dark values already match. Changes:

- Dark `--paper` stays `#15120e` for the real site (the design's `#171612` is within a shade of it). Keep `--ink`, `--muted`, `--line`, `--clay` as they are.
- Tile colours are the existing `--b-clay`, `--b-sage`, `--b-sky`, `--b-oat`. In dark they are `#c46a4c`, `#8aa89e`, `#7b98b8`, `#b9ad9a`. In light the design uses `#d97757`, `#bcd1ca`, `#a8c0da`, `#ddd0ba`, which are the light values already in the file. Tile text is always near-black: add one token, `--tile-ink: #171612`.
- Light paper stays the cream `#f4efe4` decided earlier. The Tiles reference files show `#F6F4EE`; use `#f4efe4`.
- Light accent stays `--clay: #a8452b` (the design's `#C0573A` on the light home is only 4.4:1 on paper, so do not use it for small text).
- Each place has a colour: Work clay, Videos sage, Writing sky, Bookmarks oat. Topic dots on /writing and category dots on /bookmarks use the same four, in turn.

## Home (`src/pages/index.astro`)

- Left: headline "Hi, I am Thura. I like making *small, good things.*" (Fraunces 300, `clamp(40px, 4.8vw, 68px)`, the last phrase italic in `--clay`), then "I make videos on YouTube and I am building snapsher.com." (link underlined in `--clay`), then a row with the four social icons (44px targets) and the music player (round play button, track over artist). Keep `Social.astro` and `Music.astro`.
- Right: a 2×2 grid of square tiles, `min(560px, 100%)`, gap 16, radius 20, padding 24. Each tile is a link: a 52px outline icon top-left (Work briefcase, Videos play-in-rounded-box, Writing pen, Bookmarks bookmark), the name bottom-left (Fraunces 300, `clamp(24px, 2.2vw, 32px)`), an arrow bottom-right. Hover: lift 4px. Videos opens YouTube in a new tab (it already does in `Places.astro`).
- Under 900px the tiles go below the text and stay 2×2.
- Remove the ring (`Horizon.astro`) from the home. **Ask Liam before deleting `sky.js`, the moon and `.home__sky`**: they are not part of the Tiles design, so take them off the home page but leave the files until he says.

## Shared frame and footer

- `SiteNav.astro` stays (name + theme button), laid out as in the pictures.
- The footer on /writing, /bookmarks and the post, and the 404, is: a hairline, then the four places as a row (a coloured dot then the name in Fraunces 300 20px; the current page's dot has a ring with a 3px gap), then the social icons on the right. On a phone the places wrap and the icons go underneath. Build it as `Places.astro` with dots, replacing the plain list. `/work` already calls `<Places current="Work" />`, so it picks up the new look; check it still reads well there and change nothing else on that page.
- `Aside.astro` (the left column with the emblem) is no longer used by Writing or Bookmarks. Delete it only if nothing else uses it.

## /writing (`src/pages/writing/index.astro`)

- Header: "Writing." (Fraunces 300, `clamp(56px, 8vw, 112px)`, the full stop in `--clay`) and the line "Notes and essays on building things and what I learn." in `--muted`.
- Body: one block per year, newest first (`byYear` already does this). Each block is a two-column row: a sticky year on the left (Fraunces 300, 40px, `--muted`, 160px column), and the posts on the right. Each post row is a grid `110px 1fr auto`, min-height 92, hairline on top: the date (small, muted), the title (Fraunces 300, `clamp(24px, 2.2vw, 32px)`, `--clay` on hover), the topic with a coloured dot on the right. Last row of a year has a hairline below.
- Phone: one column; year on its own line, then date, title, topic stacked.
- Use `topicLook()` in `src/lib/design.js` for the dot colour of a topic. The old topic columns and ink drawings are not used here.

## /bookmarks (`src/pages/bookmarks/index.astro`)

- Header: "Bookmarks." and "Links worth keeping."
- A row of category pills (44px high, radius 999): "All" selected (paper-coloured fill with ink text), the others outlined with a coloured dot and the tag name. Real `<button aria-pressed>`s. Filtering needs scripts, so without scripts hide the pills and show every bookmark. The `bookmarks` table already has `tag` and `note` columns, so **no schema change**. Pills come from the distinct `tag` values.
- Rows (min-height 104, hairline between): a 44px coloured circle with a link icon (colour by tag, same four in turn), the title (Fraunces 300, 22–28px), the note in 15px muted (skip the line if `note` is empty), and on the right the host with an arrow. The whole row is one link (`target="_blank" rel="noopener noreferrer"`). Titles, notes and URLs go through the checks in `src/lib/markdown.js`.
- Phone: circle on top, then title, note, host stacked.

## Post (`src/components/PostPage.astro`, `public/css/post.css`)

The post design was kept as it is, plus one new element:

- Add a rounded sage band (`--b-sage`, 180px high, radius 20, a centred pen icon) between the meta line and the first paragraph. If a post has a cover image, the cover replaces the band. No summary line anywhere.
- Everything else is already built (centred column, drop cap on every post, floating "Writing" pill, `All writing` + social at the end). Check it against `post.png` and fix only real differences.
- The design exists only in light. For dark, map to the dark tokens (paper, ink, muted, line, `--clay` accent) and check the drop cap, links, code tiles and the pill have enough contrast.

## Do not

- Do not touch `/work` or `public/javascript/work.js`.
- Do not add rules outside the `@supports (--gate: 0)` block, hardcode colours, or add a dependency or an external request. Fonts are already self-hosted.
- Keep `legacy.css` working: the pages must still read in a browser without CSS variables.
- Every page must work without JavaScript.
- No database change.

## How to do it

One commit per page, in this order: tokens + footer/Places, home, /writing, /bookmarks, post band. For each: `npm test`, `npm run build`, run the built site and load the page at 375, 768 and 1440 in dark and light, compare with the pictures, then push to `main`.

## Open questions for Liam

1. Remove the sky and moon from the home page? (The Tiles home has no ring to hang it on.)
2. Light /writing and /bookmarks were not drawn; the plan is the same layout on the light tokens above. OK?
