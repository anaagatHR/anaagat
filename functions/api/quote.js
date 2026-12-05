// The quote form posts here. The enquiry is saved in D1 first, so it is never lost, and then
// handed to RecruitKr OS, where the team works it (the "Anaagat" desk). Anything the OS did not
// take, because it was down or not set up yet, goes again with the next enquiry.
import { json, sameOrigin } from '../../lib/session.js';
import { parseQuote } from '../../lib/quote.js';

const PER_IP = 5; // enquiries one address may send in ten minutes

const hash = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

export async function onRequestPost({ request, env, waitUntil }) {
  if (!sameOrigin(request)) return json({ error: 'Bad origin.' }, 403);
  if (!env.DB) return json({ error: 'The database (D1 binding DB) is not set up yet.' }, 503);
  const body = await request.json().catch(() => null);
  if (body?.website) return json({ ok: true }); // the hidden field only a script fills: it sees success, nothing is kept
  const quote = parseQuote(body);
  if (!quote) return json({ error: 'Some details are missing or not valid.' }, 400);

  const now = new Date();
  const ip = await hash(request.headers.get('cf-connecting-ip') || '');
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM quotes WHERE ip = ? AND created_at > ?')
    .bind(ip, new Date(now - 10 * 60000).toISOString()).first();
  if (recent.n >= PER_IP) return json({ error: 'Too many requests. Please try again in a few minutes.' }, 429);

  await env.DB.prepare('INSERT INTO quotes (id, data, ip, created_at) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), JSON.stringify(quote), ip, now.toISOString()).run();
  waitUntil(sendToOs(env).catch(console.warn)); // the visitor is not kept waiting for the OS
  return json({ ok: true });
}

// Sends every enquiry the OS has not confirmed yet. OS_INTAKE_URL may list more than one address,
// comma-separated (the office server, then its standby); the OS keeps an enquiry it gets twice only once.
export async function sendToOs(env) {
  const urls = String(env.OS_INTAKE_URL || '').split(',').map((u) => u.trim()).filter(Boolean);
  if (!urls.length || !env.OS_INTAKE_SECRET) return;
  const { results } = await env.DB.prepare('SELECT id, data, created_at FROM quotes WHERE synced_at IS NULL ORDER BY created_at DESC LIMIT 20').all();
  for (const row of results || []) {
    const body = JSON.stringify({ ...JSON.parse(row.data), id: row.id, created_at: row.created_at });
    let taken = false;
    for (const url of urls) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-intake-secret': env.OS_INTAKE_SECRET },
        body,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      if (res?.ok) { taken = true; break; }
    }
    if (!taken) return; // the OS is not answering: the rest wait for the next enquiry
    await env.DB.prepare('UPDATE quotes SET synced_at = ? WHERE id = ?').bind(new Date().toISOString(), row.id).run();
  }
}
