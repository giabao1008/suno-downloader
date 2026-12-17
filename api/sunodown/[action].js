// Vercel Serverless Function: forwards the browser's JSON to sunodown.com.
//
// api.sunodown.com answers 403 to CORS preflights from any origin except its
// own and http://localhost, so the page always calls this same-origin proxy.
// The polling loop stays in the browser, which keeps each invocation short.
//
// Each upstream hop gets a fresh public IP + User-Agent. The JSON body field
// `userAgent` (used by queue-song-extractor) is rewritten here too — the
// browser must not send a fixed navigator.userAgent.

import { spoofedClient } from '../../lib/random-ip.js';

const ACTIONS = new Set(['queue-song-extractor', 'queue-song-status', 'song-download']);

export default async function handler(req, res) {
  const { action } = req.query;
  if (!ACTIONS.has(action)) return res.status(404).json({ msg: 'Unknown action' });
  if (req.method !== 'POST') return res.status(405).json({ msg: 'Use POST' });

  res.setHeader('cache-control', 'no-store');
  try {
    const client = spoofedClient();
    const payload = { ...(req.body || {}) };
    // Body field sunodown reads for queue-song-extractor — not the HTTP header.
    if ('userAgent' in payload || action === 'queue-song-extractor') {
      payload.userAgent = client.userAgent;
    }

    const upstream = await fetch(`https://api.sunodown.com/api/open/suno/${action}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': client.userAgent,
        ...client.headers,
      },
      body: JSON.stringify(payload),
    });
    const body = await upstream.text();
    res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
    // Echo what we sent upstream so you can verify in the browser Network tab.
    res.setHeader('x-spoofed-ip', client.ip);
    res.setHeader('x-spoofed-ua', client.userAgent);
    return res.status(upstream.status).send(body);
  } catch {
    return res.status(502).json({ msg: 'Could not reach the sunodown API' });
  }
}
