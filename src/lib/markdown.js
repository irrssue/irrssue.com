// Markdown for posts, and the URL checks every user-supplied link goes
// through. A port of the old scripts/build_site.py, so posts render exactly
// as they did on GitHub Pages.
import MarkdownIt from 'markdown-it';

export const EXCERPT_LIMIT = 160;
export const SLUG_RE = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const LIST_MARKER_RE = /^(?:[-*+]|\d{1,9}[.)])\s+/;
const SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;

function cleanUrl(value) {
    const raw = String(value ?? '').trim();
    if (!raw || raw.includes('\\') || /[\x00-\x1f]/.test(raw)) return '';
    return raw;
}

/** Only ordinary absolute web addresses, never with a user name or password in them. */
export function safeHttpUrl(value) {
    const raw = cleanUrl(value);
    if (!raw) return null;
    let url;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.host && !url.username && !url.password) {
        return raw;
    }
    return null;
}

/** A path, fragment or query on this site; never a scheme or another host. */
export function safeRelativeUrl(value) {
    const raw = cleanUrl(value);
    if (!raw || raw.startsWith('//') || SCHEME_RE.test(raw)) return null;
    return raw;
}

export function safeAssetUrl(value) {
    return safeHttpUrl(value) || safeRelativeUrl(value);
}

export function safeLinkUrl(value) {
    const raw = cleanUrl(value);
    if (!raw) return null;
    if (/^mailto:./i.test(raw)) return raw;
    return safeHttpUrl(raw) || safeRelativeUrl(raw);
}

// HTML written in a post is shown as text, not run as page markup.
const md = new MarkdownIt('default', { html: false, linkify: true, typographer: true, breaks: true });
// Bare addresses such as irrssue.com become links too, as they did before.
md.linkify.set({ fuzzyLink: true });

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const href = safeLinkUrl(token.attrGet('href') || '');
    if (!href) {
        token.attrSet('href', '#');
        return self.renderToken(tokens, idx, options);
    }
    token.attrSet('href', href);
    if (/^https?:\/\//.test(href)) {
        token.attrSet('target', '_blank');
        token.attrSet('rel', 'noopener noreferrer');
    }
    return self.renderToken(tokens, idx, options);
};

function closesFence(line, fence) {
    const opener = FENCE_RE.exec(line);
    if (!opener) return false;
    const mark = fence[0];
    const rest = line.trim().split(mark).join('');
    return opener[1][0] === mark && opener[1].length >= fence.length && !rest;
}

/**
 * Drop <!-- authoring notes --> that start a line outside fenced code. Each
 * removed comment leaves a blank line, and an unclosed one is kept.
 */
export function stripComments(body) {
    const lines = body.split('\n');
    const out = [];
    let fence = '';
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        const opener = FENCE_RE.exec(line);
        if (fence) {
            if (closesFence(line, fence)) fence = '';
        } else if (opener) {
            fence = opener[1];
        } else {
            const stripped = line.replace(/^ +/, '');
            if (line.length - stripped.length <= 3 && stripped.startsWith('<!--')) {
                let end = index;
                let rest = stripped.slice(4);
                while (!rest.includes('-->') && end + 1 < lines.length) {
                    end++;
                    rest = lines[end];
                }
                if (rest.includes('-->')) {
                    const tail = rest.split('-->').slice(1).join('-->');
                    out.push('');
                    if (tail.trim()) out.push(tail);
                    index = end;
                    continue;
                }
            }
        }
        out.push(line);
    }
    return out.join('\n');
}

/** The first line of prose, without Markdown: the page's meta description. */
export function firstParagraph(body) {
    let fence = '';
    for (const line of stripComments(body).split('\n')) {
        if (fence) {
            if (closesFence(line, fence)) fence = '';
            continue;
        }
        const opener = FENCE_RE.exec(line);
        if (opener) {
            fence = opener[1];
            continue;
        }
        let t = line.trim();
        if (t && !/^(#|!|---|>|<|\|)/.test(t)) {
            t = t.replace(LIST_MARKER_RE, '');
            t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
            t = t.replace(/[*_`]/g, '').trim();
            if (!t) continue;
            return t.length > EXCERPT_LIMIT ? t.slice(0, EXCERPT_LIMIT - 3) + '…' : t;
        }
    }
    return '';
}

export function renderMarkdown(body) {
    return md.render(stripComments(String(body ?? '').replace(/\r\n?/g, '\n')));
}
