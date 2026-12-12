# Post reading page — design handoff for Claude Code

Restyle a single post (`/writing/<year>/<slug>/`) as one quiet centered column. Home, `/writing/` and `/bookmarks/` are already built (commit `feca6c9`); the post page still has the old look (colour band with an ink drawing, sans headings, left-border quote). This handoff replaces that.

Look at `post.png` (1440 wide, light theme) and `post-mobile.png` (375 wide) in this folder first. Exact values are in `reference/post.html` (static HTML, reference only, not served). The rest of the look (Fraunces, accent, tokens) is in `HANDOFF.md`; the hard rules there still apply: tokens only, nothing outside the `@supports (--gate: 0)` block, `legacy.css` kept working, zero external requests, works without JavaScript, root-relative slash-terminated links, `npm test` and `npm run build` before pushing.

## Where the code is

- `src/components/PostPage.astro`: markup for the public post and the admin draft preview. Change the markup here.
- `public/css/stillness.css`: the `/* A post */` block (`.read--post`, `.back`, `.band`, `.post`, `.post__meta`, `.post header h1`, `.post-content …`), its 768px and wide-screen (`--u`) overrides further down, and the `.end` footer.
- `public/css/legacy.css`: the "Reading a post" block, scoped under `html.legacy`. Keep it readable after the markup changes.
- `src/lib/content.js`: `longDate`, `readingMinutes`, `topicName` already give the meta line. No schema change.

## What the design is

One column, centered, `width: min(660px, 100%)`, top padding 152px at 1440 (keep the existing safe-area logic on phones). No side column, no table of contents, no previous/next posts, no colour band, no ink drawing on the post, no ring or sun.

Top to bottom, all centered:
1. **Title**, Fraunces 300, `clamp(38px, 4.2vw, 58px)`, line-height 1.08, letter-spacing −0.02em, `text-wrap: balance`, margin 32px above and 24px below. Replaces the 600-weight sans h1.
2. **Summary line** (italic Fraunces 300, 23px, muted, max-width 520px, 28px below): one sentence about the post. The mockup has it; posts have no summary field today. Either leave it out, or take the opening sentence of the post, or ask Liam. Do not add a schema field without a `MIGRATIONS` entry.
3. **Meta line**, sans 14px, muted, 56px below: `date · Topic · N min read`, using `<time datetime>`. Today the order is topic first; the mockup puts the date first.
4. **Body**.
5. **Footer**: a 1px `--line` rule, 72px above it, then "← All writing" on the left and the social icons on the right (same `Social` component). The existing `.end` footer (`Places`, `Music`, `Social`) can stay at the bottom; do not show the social icons twice.

Cover images: if a post has `cover`, show it as the first figure in the body at 16:9, same style as body images (not a coloured band).

## The floating back button

The "← Writing" link is one `position: fixed` pill, `left: clamp(20px, 3vw, 56px)`, `top: 194px` (level with the title at 1440; compute from the title, not a magic number if you can), `z-index: 10`. 44px tall, padding `0 18px 0 14px`, 1px `--line` border, radius 999px, paper-coloured background, soft shadow `0 4px 16px rgba(34,33,29,.08)`, sans 14px muted, 16px arrow icon, accent border and colour on hover (arrow nudges 2px left like `.back` does now). Keep the `/writing/` link and `draggable="false"`.
- Under 900px: `top: auto; bottom: 20px`, same left offset, so it floats at the bottom-left on phones. Check that it never hides the last lines of text or the footer; add bottom padding to the page if needed.
- It is the only way back above the fold, so keep the footer "All writing" link too.

## Body type (`.post-content`)

Fraunces 400, 20px, line-height 1.72, ink colour, about 70 characters per line. 21px at the wider breakpoint is fine; do not go smaller on phones.

| Element | Spec |
| --- | --- |
| Paragraph | margin `0 0 1.4em` |
| First paragraph | drop cap: accent colour, Fraunces 300, `4.4em`, line-height .85, float left, padding `6px 12px 0 0`. Use `::first-letter` on `.post-content > p:first-child`. Only when the post opens with a paragraph; the mockup's drop cap is a `[` because the text is a placeholder, so also check posts that begin with a quote, number or emoji and skip the drop cap there. |
| h2 | Fraunces 300, 30px, line-height 1.2, letter-spacing −0.01em, margin `2.3em 0 .6em`. h3 and below step down from here in the same serif at weight 400. Replaces the 600-weight sans headings. |
| Link | ink colour, 1px accent underline, offset 4px; accent text on hover |
| Blockquote | no left border. Centered, Fraunces italic 300, 27px, line-height 1.38, accent colour, margin `2.2em 0` |
| Lists | no bullets or discs; a 12px × 1px ink dash at the left, 28px indent, item margin `0 0 .5em`. Ordered lists keep numbers, set in the same serif |
| Inline code | background `--soft`, radius 4px, padding `2px 6px`, JetBrains Mono at .78em, no border |
| Code block | background `--soft`, 1px `--line` border, radius 6px, padding `20px 24px`, JetBrains Mono 14px, line-height 1.6, scrolls sideways |
| Figure / image | full column width, 16:9 slot in the mockup (real images keep their own ratio, `max-width: 100%`, no rounded corners needed), margin `2.2em 0`. Caption: sans 13px, muted, 12px above |
| hr | 1px `--line`, margin `3em 0` |
| Tables | keep the current table rules, restyled with `--line` and `--soft` |
| Selection | accent background, paper-coloured text |

## Colours

The mockup is the **light** theme. Map every colour to a token; the dark theme uses the same layout with the dark token values (accent amber, as on the other pages), so there is no second design to build.

| Mockup | Token |
| --- | --- |
| `#F4EFE4` page | `--paper` |
| `#22211D` text | `--ink` |
| `#5F5C54` meta, captions | `--muted` |
| `#C9C5B9` rules, borders | `--line` |
| `#E2DED3` code and image slots | `--soft` |
| `#A8452B` drop cap, links, quote | `--clay` / `--clay-text` |

The mockup's paper `#F4EFE4` is a warmer cream than the light `--paper` already in `stillness.css` (`#ece9e1`). Liam chose this cream for the post page. Ask him whether to change the light `--paper` (and `--card` / `--veil` to match) for the whole site, or leave the site as is. Do not make a post-only paper colour.

## Header

Same as the other pages: wordmark "Thura Zaw" top-left (absolute, 32px from the top), theme button top-right. No top bar.

## Do not

- Bring back the colour band, the `Ink` drawing, or the left-border blockquote on posts.
- Add a progress bar, a contents list, or previous/next links (the design dropped them on purpose).
- Add a new font or any external request. Fraunces upright and italic, Instrument Sans and JetBrains Mono are already self-hosted.

## Done when

- Screenshots at 1440 and 375 match `post.png` and `post-mobile.png` with a real post, in light and dark.
- The admin draft preview of a post looks the same.
- Long titles, posts with no topic, a cover image, a post that starts with a heading or quote, wide code, tables, and a very long single word all lay out without overflow at 375, 768 and 1440.
- Keyboard: the floating back link is first in tab order after the wordmark, has a visible focus ring (2px accent, 3px offset) and a 44px target.
- `npm test` and `npm run build` pass and the built site loads a post.
- Update the Design Direction section of `CLAUDE.md`: it now says posts keep their hand-drawn ink band, which this design removes. Ask Liam first if you want to keep the band.

## Open questions for Liam

1. Change the light `--paper` site-wide to the warmer cream, or keep the current one?
2. Summary line under the title: leave out, use each post's opening sentence, or add a field?
3. Show the drop cap on every post?
