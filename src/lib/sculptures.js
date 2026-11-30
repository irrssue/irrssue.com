// Which sculpture (shape number and colour) each page, topic and project gets.
// The shapes themselves are drawn by public/javascript/sculpt.js.

export const SHAPE = {
    camera: 0, record: 1, server: 2, books: 3, globe: 4, ribbon: 6, envelope: 7,
    bubble: 8, laptop: 9, planet: 10, news: 11, cap: 12, folder: 13,
};

/** The hue the changing sculpture rests on. */
export const REST_HUE = 0.62;

/** Captions under the sculpture; sculpt.js carries the same list. */
export const SHAPE_NAMES = {
    1: 'Record · now playing', 2: 'Server · homelab', 3: 'Books · writing', 4: 'Globe · exploring the world',
    6: 'Ribbon · bookmarks', 7: 'Envelope · Baremail', 8: 'Speech bubble · Snapsher and AI',
    9: 'Laptop · macOS notes', 10: 'Planet · Solar System', 11: 'News tile · Minimal HackerNews',
    12: 'Cap · Thadar.com', 13: 'Folder · projects',
};

const TOPICS = new Map([
    ['ai', { shape: SHAPE.bubble, hue: 0.72 }],
    ['macos', { shape: SHAPE.laptop, hue: 0.08 }],
    ['homelab', { shape: SHAPE.server, hue: 0.42 }],
    ['personal', { shape: SHAPE.globe, hue: 0.9 }],
]);

const PROJECTS = new Map([
    ['snapsher', SHAPE.bubble],
    ['minimal hackernews', SHAPE.news],
    ['homelab', SHAPE.server],
    ['thura zaw', SHAPE.globe],
    ['baremail', SHAPE.envelope],
    ['thadar.com', SHAPE.cap],
    ['solar system', SHAPE.planet],
]);

const key = (value) => String(value ?? '').trim().toLowerCase();

/** A post's sculpture by its topic; no topic or an unknown one gets the books. */
export function topicSculpture(topic) {
    return TOPICS.get(key(topic)) ?? { shape: SHAPE.books, hue: REST_HUE };
}

/** A project's sculpture by its name; any other project gets the folder. */
export function projectShape(name) {
    return PROJECTS.get(key(name)) ?? SHAPE.folder;
}
