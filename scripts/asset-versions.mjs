// Content fingerprints for the site's own stylesheets and scripts.
//
// Files in public/ are served at fixed addresses, and Cloudflare tells
// browsers to keep them for four hours. A deploy that changed the HTML and
// the CSS together then reached returning visitors as new HTML on top of
// their old cached CSS. So every page links each file as `path?v=<hash of
// its content>`: a file that changes gets a new address and is fetched
// fresh, while one that did not change keeps its address and its cache.
//
// astro.config.mjs runs this once per build and hands the result to the
// pages (src/lib/assets.js).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FOLDERS = ['css', 'javascript', 'admin-assets'];
const EXTENSIONS = /\.(css|js)$/;

function hash(content, length = 10) {
    return createHash('sha256').update(content).digest('hex').slice(0, length);
}

/** { '/css/styles.css': 'a1b2c3d4e5', ... } for every stylesheet and script. */
export function assetVersions(publicDir) {
    const versions = {};
    for (const folder of FOLDERS) {
        const dir = join(publicDir, folder);
        let names = [];
        try {
            names = readdirSync(dir);
        } catch {
            continue;
        }
        for (const name of names.sort()) {
            const file = join(dir, name);
            if (!EXTENSIONS.test(name) || !statSync(file).isFile()) continue;
            versions[`/${folder}/${name}`] = hash(readFileSync(file));
        }
    }
    return versions;
}

/** One name for the whole set: it changes whenever any file does. */
export function buildId(versions) {
    return hash(JSON.stringify(Object.entries(versions)), 12);
}
