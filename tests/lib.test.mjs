// Run: npm test   (node --test, no extra packages)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanInline, cleanArticle, safeUrl } from '../lib/sanitize.js';
import { sign, verify, isAllowed } from '../lib/session.js';
import { parseRss, topicFor, TOPICS } from '../lib/feeds.js';
import { pagePath } from '../lib/content.js';
import { parsePost } from '../lib/ai.js';
import { slugify } from '../lib/blog.js';
import { addKeys, simpleInner } from '../tools/add-edit-keys.mjs';
import { parseQuote } from '../lib/quote.js';
import { onRequestPost, sendToOs } from '../functions/api/quote.js';

// A stand-in for the D1 table `quotes`, enough for the three statements quote.js runs.
function fakeDb(rows = []) {
  const run = (sql, args) => {
    if (sql.startsWith('SELECT COUNT')) return { n: rows.filter((r) => r.ip === args[0] && r.created_at > args[1]).length };
    if (sql.startsWith('INSERT')) rows.push({ id: args[0], data: args[1], ip: args[2], created_at: args[3], synced_at: null });
    if (sql.startsWith('UPDATE')) rows.find((r) => r.id === args[1]).synced_at = args[0];
    if (sql.startsWith('SELECT id')) return { results: rows.filter((r) => !r.synced_at) };
    return {};
  };
  return { rows, prepare: (sql) => ({ bind: (...args) => ({ first: async () => run(sql, args), run: async () => run(sql, args) }), all: async () => run(sql, []) }) };
}
const QUOTE = { services: ['staffing', 'nonsense'], company: ' Acme ', name: 'Asha', email: 'Asha@Acme.example', phone: '+91 98765 43210', headcount: '26–100', message: 'x'.repeat(900), consent: 'yes', lang: 'hi' };
const post = (body) => new Request('https://anaagathr.com/api/quote', { method: 'POST', headers: { origin: 'https://anaagathr.com', 'cf-connecting-ip': '1.2.3.4' }, body: JSON.stringify(body) });

test('quote form: the server checks what the page checks, and trims what it keeps', () => {
  const q = parseQuote(QUOTE);
  assert.deepEqual([q.services, q.company, q.email, q.lang, q.message.length], [['staffing'], 'Acme', 'asha@acme.example', 'hi', 500]);
  for (const bad of [{ services: [] }, { company: '' }, { email: 'asha' }, { phone: '12345' }, { consent: undefined }, { name: 7 }]) {
    assert.equal(parseQuote({ ...QUOTE, ...bad }), null);
  }
  assert.equal(parseQuote(null), null);
});

test('quote form: an enquiry is saved first, then handed to the OS, and waits when the OS is down', async (t) => {
  const DB = fakeDb();
  const pending = [];
  const env = { DB, OS_INTAKE_URL: 'https://primary.example/q, https://standby.example/q', OS_INTAKE_SECRET: 's3cret' };
  const ctx = (body) => ({ request: post(body), env, waitUntil: (p) => pending.push(p) });
  const calls = [];
  let up = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([url, init.headers['x-intake-secret'], JSON.parse(init.body)]);
    return new Response('{}', { status: up && url.includes('standby') ? 200 : 503 });
  });

  assert.equal((await onRequestPost(ctx({ ...QUOTE, website: 'http://spam' }))).status, 200); // honeypot: looks fine, keeps nothing
  assert.equal((await onRequestPost(ctx({ ...QUOTE, phone: 'x' }))).status, 400);
  assert.equal(DB.rows.length, 0);

  assert.equal((await onRequestPost(ctx(QUOTE))).status, 200); // the OS is down: the visitor still gets a yes
  await Promise.all(pending);
  assert.equal(DB.rows.length, 1);
  assert.equal(DB.rows[0].synced_at, null);
  assert.deepEqual(calls.map((c) => c[0]), ['https://primary.example/q', 'https://standby.example/q']);

  up = true; // the next run sends what was left, with the row's own id and the secret
  await sendToOs(env);
  assert.ok(DB.rows[0].synced_at);
  assert.deepEqual([calls.at(-1)[1], calls.at(-1)[2].id, calls.at(-1)[2].company], ['s3cret', DB.rows[0].id, 'Acme']);
  const sent = calls.length;
  await sendToOs(env); // nothing left to send
  assert.equal(calls.length, sent);

  for (let i = 0; i < 4; i++) assert.equal((await onRequestPost(ctx(QUOTE))).status, 200);
  assert.equal((await onRequestPost(ctx(QUOTE))).status, 429); // the sixth from one address inside ten minutes
});

test('sanitizer keeps formatting and strips everything dangerous', () => {
  assert.equal(cleanInline('Hi <b onclick="x()">there</b><script>alert(1)</script>'), 'Hi <b>there</b>');
  assert.equal(cleanInline('<img src=x onerror=alert(1)>ok'), 'ok');
  assert.equal(cleanInline('a<span class="visually-hidden"> (new tab)</span>'), 'a<span class="visually-hidden"> (new tab)</span>');
  assert.equal(cleanArticle('<a href="javascript:alert(1)">x</a>'), '<a>x</a>');
  assert.equal(cleanArticle('<a href="https://ex.com/a">x</a>'), '<a href="https://ex.com/a" target="_blank" rel="noopener noreferrer">x</a>');
  assert.equal(cleanArticle('<h2 style="color:red">T</h2><iframe src="x"></iframe>'), '<h2>T</h2>');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('tel:+919001965072'), 'tel:+919001965072');
});

test('session tokens verify, and tampered or expired ones do not', async () => {
  const t = await sign({ email: 'a@x.com', exp: Date.now() + 60000 }, 'secret');
  assert.equal((await verify(t, 'secret')).email, 'a@x.com');
  assert.equal(await verify(t, 'other-secret'), null);
  assert.equal(await verify(t.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), 'secret'), null);
  assert.equal(await verify(await sign({ email: 'a@x.com', exp: Date.now() - 1 }, 'secret'), 'secret'), null);
});

test('sign-in allows the company domain and listed emails only', () => {
  const env = { ALLOWED_DOMAINS: 'anaagathr.com', ADMIN_EMAILS: 'owner@gmail.com' };
  assert.equal(isAllowed({ email: 'hr@anaagathr.com', hd: 'anaagathr.com', email_verified: true }, env), true);
  assert.equal(isAllowed({ email: 'owner@gmail.com', email_verified: true }, env), true);
  assert.equal(isAllowed({ email: 'someone@gmail.com', email_verified: true }, env), false);
  assert.equal(isAllowed({ email: 'x@anaagathr.com.evil.com', hd: 'anaagathr.com.evil.com', email_verified: true }, env), false);
  assert.equal(isAllowed({ email: 'hr@anaagathr.com', hd: 'anaagathr.com', email_verified: false }, env), false);
});

test('rss parsing, topics, paths, slugs and AI replies', () => {
  const xml = '<rss><channel><item><title><![CDATA[Hiring rises &amp; more]]></title><link>https://news.example/a</link><pubDate>Mon, 24 Nov 2026</pubDate><source url="https://x">Example News</source></item><item><title>No link</title></item></channel></rss>';
  assert.deepEqual(parseRss(xml).map((i) => [i.title, i.link, i.source]), [['Hiring rises & more', 'https://news.example/a', 'Example News']]);
  assert.ok(TOPICS.includes(topicFor(new Date('2026-11-25'))));
  assert.equal(pagePath('/index.html'), '/');
  assert.equal(pagePath('/privacy.html'), '/privacy');
  assert.equal(pagePath('/blog/'), '/blog');
  assert.equal(slugify('PF & ESIC: What changes in 2026?'), 'pf-esic-what-changes-in-2026');
  assert.equal(parsePost('```json\n{"title":"T","summary":"S","tags":["A"],"body_html":"<p>x</p>"}\n```').tags[0], 'a');
  assert.throws(() => parsePost('{"title":""}'));
});

test('Search Console: the service-account JWT verifies with the matching public key, and the submit call is well formed', async () => {
  const { serviceAccountAssertion, submitSitemap } = await import('../cron/gsc.js');
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  const pem = `-----BEGIN PRIVATE KEY-----\\n${der.match(/.{1,64}/g).join('\\n')}\\n-----END PRIVATE KEY-----\\n`; // as pasted into an env var
  const jwt = await serviceAccountAssertion('sa@p.iam.gserviceaccount.com', pem, 'scope-x', 1000);
  const [h, p, s] = jwt.split('.');
  const dec = (x) => Buffer.from(x.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  assert.deepEqual(JSON.parse(dec(p)), { iss: 'sa@p.iam.gserviceaccount.com', scope: 'scope-x', aud: 'https://oauth2.googleapis.com/token', iat: 1000, exp: 4600 });
  assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, dec(s), new TextEncoder().encode(`${h}.${p}`)), true);

  const calls = [];
  const fake = async (url, opts) => { calls.push([url, opts.method]); return url.includes('oauth2') ? new Response(JSON.stringify({ access_token: 't' })) : new Response(null, { status: 204 }); };
  const msg = await submitSitemap({ GSC_CLIENT_EMAIL: 'sa@p.iam.gserviceaccount.com', GSC_PRIVATE_KEY: pem, SITE_URL: 'https://anaagathr.com' }, fake);
  assert.equal(msg, 'sitemap submit 204');
  assert.deepEqual(calls[1], ['https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aanaagathr.com/sitemaps/https%3A%2F%2Fanaagathr.com%2Fsitemap.xml', 'PUT']);
  assert.match(await submitSitemap({}), /^skipped/);
});

test('edit keys go on text and images, never nested, and are stable on re-run', () => {
  assert.equal(simpleInner('Hello <b>you</b>'), true);
  assert.equal(simpleInner('<span class="tile"><svg></svg></span>Manufacturing'), false);
  const src = '<ul><li><a href="/x">Go</a></li><li>Plain</li></ul><p>Text <b>bold</b></p><img src="a.jpg" alt="">';
  const once = addKeys(src, 'pg').html;
  assert.match(once, /<a href="\/x" data-edit="pg\.a\d+">/);
  assert.match(once, /<li data-edit="pg\.li\d+">Plain/);
  assert.match(once, /<p data-edit="pg\.p\d+">/);
  assert.doesNotMatch(once, /<b data-edit/);
  assert.match(once, /<img src="a\.jpg" alt="" data-edit-src="pg\.img\d+">/);
  assert.equal(addKeys(once, 'pg').added, 0);
});
