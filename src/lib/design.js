// What the design derives from the content: which drawing and colour a topic
// gets, the topic columns on Writing, and the words that count projects.

/** The ink drawings; the colour names are the --b-* tokens in stillness.css. */
const TOPIC_LOOKS = new Map([
    ['ai', { art: 'spiral', colour: 'clay' }],
    ['macos', { art: 'window', colour: 'sky' }],
    ['homelab', { art: 'rack', colour: 'sage' }],
    ['personal', { art: 'sprout', colour: 'heather' }],
]);

const OTHER = { art: 'books', colour: 'oat' };

/** The colours of bookmark categories, in turn: the four of the places. */
export const MARK_COLOURS = ['clay', 'sage', 'sky', 'oat'];

const key = (value) => String(value ?? '').trim().toLowerCase();

/** A topic's drawing and colour in any letter case; no topic or an unknown
    one gets the books on oat. */
export function topicLook(topic) {
    return TOPIC_LOOKS.get(key(topic)) ?? OTHER;
}

/** The colour of a topic's dot on Writing: its own colour, kept to the four
    of the places (the heather of "personal" becomes oat). */
export function topicDot(topic) {
    const { colour } = topicLook(topic);
    return colour === 'heather' ? 'oat' : colour;
}

/** One column per topic that has posts, with its count: the four drawn topics
    first in their set order, any others after them in the order they appear.
    Posts without a topic belong to no column. */
export function topicColumns(posts) {
    const found = new Map();
    for (const post of posts) {
        const id = key(post.topic);
        if (!id) continue;
        const column = found.get(id);
        if (column) column.count++;
        else found.set(id, { id, name: String(post.topic).trim(), count: 1, ...topicLook(id) });
    }
    const known = [...TOPIC_LOOKS.keys()].flatMap((id) => (found.has(id) ? [found.get(id)] : []));
    return [...known, ...[...found.values()].filter((column) => !TOPIC_LOOKS.has(column.id))];
}

export { key as topicKey };

/** The categories of the bookmarks (their distinct tags, in the order they first
    appear), each with the colour its dot and its bookmarks' circles take. A
    bookmark without a tag gets oat. */
export function markTags(entries) {
    const found = new Map();
    for (const entry of entries) {
        const id = key(entry.tag);
        if (id && !found.has(id)) found.set(id, { id, name: String(entry.tag).trim(), colour: MARK_COLOURS[found.size % MARK_COLOURS.length] });
    }
    return { tags: [...found.values()], colourOf: (tag) => found.get(key(tag))?.colour ?? 'oat' };
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Words up to twelve, figures beyond. */
export function countWord(n) {
    return WORDS[n] ?? String(n);
}

const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

/** "Seven so far." under the Work headline. */
export function workSubline(n) {
    return `${capital(countWord(n))} so far.`;
}
