// Vercel Serverless Function: streams an mp3 from resource.sunodown.com, which
// sends no Access-Control-Allow-Origin to the deployed origin.
//
// Streamed, not buffered: Vercel caps buffered responses at 4.5 MB and a
// typical song is larger than that.

import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spoofedClient } from '../lib/random-ip.js';

export default async function handler(req, res) {
  let url;
  try {
    url = new URL(req.query.url);
  } catch {
    return res.status(400).json({ msg: 'Invalid url' });
  }
  // Pinned to one host so this cannot be used as an open proxy.
  if (url.origin !== 'https://resource.sunodown.com') {
    return res.status(400).json({ msg: 'Host not allowed' });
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
    return res.status(502).json({ msg: 'Could not reach the download host' });
  }
  if (!upstream.ok || !upstream.body) {
    return res.status(502).json({ msg: `Download host answered ${upstream.status}` });
  }

  res.statusCode = 200;
  res.setHeader('content-type', 'audio/mpeg');
  const length = upstream.headers.get('content-length');
  if (length && !upstream.headers.get('content-encoding')) res.setHeader('content-length', length);

  try {
    await pipeline(Readable.fromWeb(upstream.body), res);
  } catch {
    // Headers are already sent; dropping the connection is the only signal left.
    res.destroy();
  }
}
