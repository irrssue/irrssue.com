// Addresses for the site's own stylesheets and scripts, with a fingerprint of
// their content (see scripts/asset-versions.mjs), so a deploy that changes a
// file never meets a browser still holding the old one.
/* global __ASSET_VERSIONS__, __BUILD_ID__ */

const VERSIONS = typeof __ASSET_VERSIONS__ === 'object' && __ASSET_VERSIONS__ ? __ASSET_VERSIONS__ : {};

/** Changes whenever any stylesheet or script does; javascript/pjax.js
    compares it to tell when a page comes from a newer deploy. */
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '';

/** "/css/styles.css" -> "/css/styles.css?v=a1b2c3d4e5"; anything unknown as it is. */
export function asset(path, versions = VERSIONS) {
    const version = versions[path];
    return version ? `${path}?v=${version}` : path;
}
