// Vercel Serverless Function: forwards the browser's JSON to sunodown.com.
//
// api.sunodown.com answers 403 to CORS preflights from any origin except its
// own and http://localhost, so the page always calls this same-origin proxy.
// The polling loop stays in the browser, which keeps each invocation short.

import { spoofedClientHeaders } from '../../lib/random-ip.js';

const ACTIONS = new Set(['queue-song-extractor', 'queue-song-status', 'song-download']);

export default async function handler(req, res) {
  const { action } = req.query;
  if (!ACTIONS.has(action)) return res.status(404).json({ msg: 'Unknown action' });
  if (req.method !== 'POST') return res.status(405).json({ msg: 'Use POST' });

  res.setHeader('cache-control', 'no-store');
  try {
    const upstream = await fetch(`https://api.sunodown.com/api/open/suno/${action}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...spoofedClientHeaders(req.headers['user-agent'] || ''),
      },
      body: JSON.stringify(req.body),
    });
    const body = await upstream.text();
    res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
    return res.status(upstream.status).send(body);
  } catch {
    return res.status(502).json({ msg: 'Could not reach the sunodown API' });
  }
}
