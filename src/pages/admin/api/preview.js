// Live preview for the editor: Markdown in, the post's HTML out, rendered
// by the same code as the public pages.
import { renderMarkdown } from '../../../lib/markdown.js';

export async function POST({ request }) {
    const body = await request.text();
    if (body.length > 1_000_000) return new Response('Too long', { status: 413 });
    return new Response(renderMarkdown(body), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
}
