// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { fileURLToPath } from 'node:url';
import { assetVersions, buildId } from './scripts/asset-versions.mjs';

// Fingerprints of every stylesheet and script in public/, taken when the
// build starts and baked into the pages (src/lib/assets.js).
const versions = assetVersions(fileURLToPath(new URL('./public/', import.meta.url)));

// Every page is rendered on request, so a post saved in the admin is live
// the moment it is saved. The files in public/ (styles, scripts, fonts,
// images and the stand-alone pages such as /echoes/) are served as they are.
export default defineConfig({
    site: 'https://irrssue.com',
    output: 'server',
    adapter: node({ mode: 'standalone' }),
    // The old GitHub Pages addresses all end in a slash; keep them exactly.
    trailingSlash: 'always',
    // The homepage's inline intro script is allowed by a hash in its
    // Content-Security-Policy, so its text must reach the browser unchanged.
    compressHTML: false,
    // Deploys build into a fresh folder and swap it in only once it works.
    outDir: process.env.ASTRO_OUT_DIR || './dist',
    server: { host: '127.0.0.1', port: 4321 },
    devToolbar: { enabled: false },
    // Forms in the admin are only accepted from this site's own pages. The
    // Cloudflare tunnel passes the visitor's https address on in
    // X-Forwarded-* headers, trusted for these names only.
    security: {
        checkOrigin: true,
        allowedDomains: [
            { hostname: 'irrssue.com', protocol: 'https' },
            { hostname: 'www.irrssue.com', protocol: 'https' },
        ],
    },
    build: { format: 'directory' },
    vite: {
        define: {
            __ASSET_VERSIONS__: JSON.stringify(versions),
            __BUILD_ID__: JSON.stringify(buildId(versions)),
        },
    },
});
