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

/** The colours bookmark cards take in turn. */
export const MARK_COLOURS = ['sage', 'clay', 'sky', 'heather'];

const key = (value) => String(value ?? '').trim().toLowerCase();

/** A topic's drawing and colour in any letter case; no topic or an unknown
    one gets the books on oat. */
export function topicLook(topic) {
    return TOPIC_LOOKS.get(key(topic)) ?? OTHER;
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

/** The most stones the Work page lays out at once. */
export const STONES = 9;

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Words up to twelve, figures beyond. */
export function countWord(n) {
    return WORDS[n] ?? String(n);
}

const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

/** "Seven stones, seven projects." Past nine projects the stones show only
    some of them, so the line counts projects alone. */
export function workSubline(n) {
    if (!n) return 'No projects here yet.';
    const word = countWord(n);
    const s = n === 1 ? '' : 's';
    if (n > STONES) return `${capital(word)} projects.`;
    return `${capital(word)} stone${s}, ${word} project${s}.`;
}
