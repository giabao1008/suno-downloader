// Vercel Serverless Function: share code -> song id.
//
// A share link (suno.com/s/XQ5W0B7rVsScQVlP) carries no song id - it 307s to
// /song/<uuid>. Only the redirect reveals the id, and the browser cannot read
// it because suno.com sends no CORS headers, so resolve it here.

import { spoofedClientHeaders } from '../../lib/random-ip.js';

const SHORT_CODE = /^[A-Za-z0-9]{6,32}$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Suno's Cloudflare answers 403 to non-browser User-Agents.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
           'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36';

export default async function handler(req, res) {
  const code = req.query.code || '';
  if (!SHORT_CODE.test(code)) return res.status(400).json({ msg: 'Invalid share code' });

  let location;
  try {
    const r = await fetch(`https://suno.com/s/${code}`, {
      redirect: 'manual',
      headers: spoofedClientHeaders(UA),
    });
    location = r.headers.get('location') || '';
  } catch {
    return res.status(502).json({ msg: 'Could not reach Suno to resolve that share link' });
  }

  const match = location.match(UUID);
  if (!match) return res.status(404).json({ msg: 'That share link does not point to a song' });
  return res.status(200).json({ id: match[0] });
}
