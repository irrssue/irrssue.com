// One web-sized copy of a saved gem photo. See src/lib/gem-images.js.
import { gemCopy, gemSource, isWidth } from '../../../../lib/gem-images.js';

const notFound = () => new Response('Not found', { status: 404 });

export async function GET({ params }) {
    const { key, width } = params;
    if (!isWidth(width)) return notFound();
    const src = gemSource(key);
    if (!src) return notFound();
    try {
        return new Response(await gemCopy(src, width), {
            headers: {
                'Content-Type': 'image/webp',
                'Cache-Control': 'public, max-age=31536000, immutable',
            },
        });
    } catch (error) {
        console.error(`gem photo ${src}: ${error.message}`);
        // The page still gets its picture, only the big one.
        return new Response(null, { status: 302, headers: { Location: src, 'Cache-Control': 'no-store' } });
    }
}
