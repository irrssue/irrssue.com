// The four ways around the site, shared by the footer (Places.astro) and the
// tiles on the homepage (Tiles.astro). Each place has a colour (a --b-* token
// in stillness.css) and an outline icon drawn on a 56 x 56 grid.
export const PLACES = [
    { name: 'Work', href: '/work/', colour: 'clay', icon: '<rect x="8" y="16" width="40" height="30" rx="4"/><path d="M8 28h40M21 16v-5h14v5"/>' },
    { name: 'Videos', href: 'https://www.youtube.com/@irrssue', away: true, colour: 'sage', icon: '<rect x="6" y="12" width="44" height="32" rx="8"/><path d="M23 21v14l12-7z"/>' },
    { name: 'Writing', href: '/writing/', colour: 'sky', icon: '<path d="M10 46l4-12L38 10l8 8-24 24z"/><path d="M32 16l8 8"/>' },
    { name: 'Bookmarks', href: '/bookmarks/', colour: 'oat', icon: '<path d="M16 8h24v40l-12-9-12 9z"/>' },
];
