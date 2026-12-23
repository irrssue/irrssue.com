// Runs on every request: old addresses, the admin login gate and the
// security headers every response carries.
import { defineMiddleware } from 'astro:middleware';
import { currentSession } from './lib/auth.js';

// Addresses from the GitHub Pages site that now live elsewhere.
const MOVED = new Map([
    ['/index.html', '/'],
    ['/writing/index.html', '/writing/'],
    ['/bookmarks/index.html', '/bookmarks/'],
    ['/html/admin.html', '/admin/'],
    ['/admin.html', '/admin/'],
]);

// Admin pages a signed-out visitor may open.
const OPEN_ADMIN = new Set(['/admin/login/', '/admin/setup/']);

const ADMIN_CSP = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    'upgrade-insecure-requests',
].join('; ');

export const onRequest = defineMiddleware(async (context, next) => {
    const { pathname } = context.url;

    // One address for the site: www.irrssue.com goes to irrssue.com.
    if (context.url.hostname === 'www.irrssue.com') {
        return context.redirect(`https://irrssue.com${pathname}${context.url.search}`, 301);
    }

    const moved = MOVED.get(pathname);
    if (moved) return context.redirect(moved, 301);

    const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
    if (isAdmin) {
        context.locals.session = currentSession(context.cookies);
        if (!context.locals.session && !OPEN_ADMIN.has(pathname)) {
            if (pathname.startsWith('/admin/api/')) {
                return new Response(JSON.stringify({ error: 'Signed out' }), {
                    status: 401,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            return context.redirect('/admin/login/', 303);
        }
    }

    const response = await next();
    const headers = response.headers;
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (isAdmin) {
        headers.set('Content-Security-Policy', ADMIN_CSP);
        headers.set('Cache-Control', 'no-store');
        headers.set('X-Robots-Tag', 'noindex, nofollow');
    } else if (!headers.has('Content-Security-Policy')) {
        // Public pages carry their own policy in a meta tag; this only adds
        // what a meta tag cannot say.
        headers.set('Content-Security-Policy', "frame-ancestors 'none'");
    }
    // Cloudflare may keep a public page for a minute, so an edit in the admin
    // still shows quickly; the browser itself asks again every time.
    if (!isAdmin && context.request.method === 'GET' && response.status === 200 &&
        !headers.has('Set-Cookie') && !headers.has('Cache-Control') &&
        (headers.get('Content-Type') || '').startsWith('text/html')) {
        headers.set('Cache-Control', 'public, max-age=0, s-maxage=60');
    }
    return response;
});
