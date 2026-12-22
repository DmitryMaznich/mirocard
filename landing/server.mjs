import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]+$/, '');
const PORT = process.env.PORT || 8080;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

// The legal documents live in the app (backend/legal/, one text for every page that links to
// them). The landing's old /terms.html and /refund-policy.html were placeholder drafts; their
// URLs stay valid (payment providers may have them on file) and now lead to the real documents.
const LEGAL_REDIRECTS = {
  '/terms.html': 'https://app.mironium.com/terms',
  '/refund-policy.html': 'https://app.mironium.com/refunds',
};

// While the landing page is unfinished, every other path temporarily redirects to the app.
// 302, not 301: browsers cache a 301 for a long time, which would keep sending people away
// once the landing is back. To open the landing, set the LANDING_REDIRECT environment
// variable to an empty string on the Railway service (no code change needed).
const LANDING_REDIRECT = process.env.LANDING_REDIRECT ?? 'https://app.mironium.com/';

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

createServer(async (req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return notFound(res);
  }
  if (LEGAL_REDIRECTS[urlPath]) {
    res.writeHead(302, { Location: LEGAL_REDIRECTS[urlPath], 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (LANDING_REDIRECT) {
    res.writeHead(302, { Location: LANDING_REDIRECT, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  // /pay is the payment page Paddle's default payment link points at (pay.html).
  const pagePath = urlPath === '/' ? '/index.html' : urlPath === '/pay' ? '/pay.html' : urlPath;
  const relative = normalize(pagePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = join(ROOT, relative);

  const isInsideRoot = filePath.startsWith(ROOT + sep);
  const name = relative.replace(/^[\\/]+/, '');
  const isPrivate = name === 'server.mjs' || name === 'Dockerfile' || name.startsWith('.');
  if (!isInsideRoot || isPrivate) return notFound(res);

  let stats;
  try {
    stats = await stat(filePath);
    if (!stats.isFile()) return notFound(res);
  } catch {
    return notFound(res);
  }

  const ext = extname(filePath);
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
  };

  // Safari (iPhone/iPad) only plays <video> from a server that answers Range requests.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    const size = stats.size;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    if (start < 0) start = 0;
    if (end >= size) end = size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      res.end();
      return;
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': stats.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
}).listen(PORT, () => {
  console.log(`landing listening on :${PORT}`);
});
