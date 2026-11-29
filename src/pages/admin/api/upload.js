// Image and video uploads from the admin, passed on to the media service
// behind upload.irrssue.com. The service's token stays on the server.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';

const MAX_BYTES = 200 * 1024 * 1024;
const ALLOWED = /\.(jpe?g|png|webp|gif|avif|mp4|webm|mov|m4v)$/i;

const endpoint = () => process.env.UPLOAD_ENDPOINT || 'http://127.0.0.1:8088/upload';
const tokenFile = () => process.env.UPLOAD_TOKEN_FILE || `${homedir()}/.media-upload-token`;

const json = (status, data) => new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
});

export async function POST({ request, url }) {
    // Only the admin's own pages may send files here.
    if (request.headers.get('origin') !== url.origin) return json(403, { error: 'Not allowed.' });
    if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) {
        return json(413, { error: 'That file is larger than 200 MB.' });
    }
    let file;
    try {
        file = (await request.formData()).get('file');
    } catch {
        return json(400, { error: 'No file was sent.' });
    }
    if (!file || typeof file === 'string') return json(400, { error: 'No file was sent.' });
    if (!ALLOWED.test(file.name)) return json(400, { error: 'Use a JPG, PNG, WebP, GIF, AVIF image or an MP4, WebM or MOV video.' });

    let token;
    try {
        token = (await readFile(tokenFile(), 'utf8')).trim();
    } catch {
        return json(503, { error: 'Uploads are not set up on this server.' });
    }
    const out = new FormData();
    out.append('file', file, file.name);
    try {
        const res = await fetch(endpoint(), { method: 'POST', headers: { 'X-Upload-Token': token }, body: out });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) return json(502, { error: data.error || 'The upload service did not accept the file.' });
        return json(200, { url: data.url });
    } catch {
        return json(502, { error: 'The upload service is not answering.' });
    }
}
