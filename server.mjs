import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spoofedClient } from './lib/random-ip.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const ACTIONS = new Set(['queue-song-extractor', 'queue-song-status', 'song-download']);
const SHORT_CODE = /^[A-Za-z0-9]{6,32}$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
  });
  res.end(payload);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function proxySunodown(action, req, res) {
  if (!ACTIONS.has(action)) return sendJson(res, 404, { msg: 'Unknown action' });
  if (req.method !== 'POST') return sendJson(res, 405, { msg: 'Use POST' });

  try {
    const client = spoofedClient();
    const body = await readJson(req);
    if ('userAgent' in body || action === 'queue-song-extractor') {
      body.userAgent = client.userAgent;
    }
    const upstream = await fetch(`https://api.sunodown.com/api/open/suno/${action}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': client.userAgent,
        ...client.headers,
      },
      body: JSON.stringify(body),
    });
    const text = await upstream.text();
    res.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') || 'application/json',
      'cache-control': 'no-store',
      'x-spoofed-ip': client.ip,
      'x-spoofed-ua': client.userAgent,
    });
    res.end(text);
  } catch {
    sendJson(res, 502, { msg: 'Could not reach the sunodown API' });
  }
}

async function resolveShare(code, res) {
  if (!SHORT_CODE.test(code)) return sendJson(res, 400, { msg: 'Invalid share code' });

  let location;
  try {
    const client = spoofedClient();
    const r = await fetch(`https://suno.com/s/${code}`, {
      redirect: 'manual',
      headers: {
        'user-agent': client.userAgent,
        ...client.headers,
      },
    });
    location = r.headers.get('location') || '';
  } catch {
    return sendJson(res, 502, { msg: 'Could not reach Suno to resolve that share link' });
  }

  const match = location.match(UUID);
  if (!match) return sendJson(res, 404, { msg: 'That share link does not point to a song' });
  return sendJson(res, 200, { id: match[0] });
}

async function proxyDownload(rawUrl, req, res) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return sendJson(res, 400, { msg: 'Invalid url' });
  }
  if (url.origin !== 'https://resource.sunodown.com') {
    return sendJson(res, 400, { msg: 'Host not allowed' });
  }

  let upstream;
  try {
    const client = spoofedClient();
    upstream = await fetch(url, {
      redirect: 'error',
      headers: {
        'user-agent': client.userAgent,
        ...client.headers,
      },
    });
  } catch {
    return sendJson(res, 502, { msg: 'Could not reach the download host' });
  }
  if (!upstream.ok || !upstream.body) {
    return sendJson(res, 502, { msg: `Download host answered ${upstream.status}` });
  }

  const headers = { 'content-type': 'audio/mpeg' };
  const length = upstream.headers.get('content-length');
  if (length && !upstream.headers.get('content-encoding')) headers['content-length'] = length;
  res.writeHead(200, headers);

  try {
    await pipeline(Readable.fromWeb(upstream.body), res);
  } catch {
    res.destroy();
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    const sunodown = url.pathname.match(/^\/api\/sunodown\/([^/]+)\/?$/);
    if (sunodown) return await proxySunodown(decodeURIComponent(sunodown[1]), req, res);

    const resolve = url.pathname.match(/^\/api\/resolve\/([^/]+)\/?$/);
    if (resolve) return await resolveShare(decodeURIComponent(resolve[1]), res);

    if (url.pathname === '/api/download') {
      return await proxyDownload(url.searchParams.get('url') || '', req, res);
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      const html = await readFile(join(__dirname, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    sendJson(res, 404, { msg: 'Not found' });
  } catch (e) {
    if (!res.headersSent) sendJson(res, 500, { msg: e.message || 'Server error' });
    else res.destroy();
  }
});

server.listen(PORT, () => {
  console.log(`Suno downloader running at http://localhost:${PORT}`);
});
