// Shared challenge links and their score pictures (FB-123). Fake Google keys and Firestore.
// Run: node tools/worker-test/share-links.test.mjs [folder to save the pictures in]
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { webcrypto as wc } from 'node:crypto';
const tmp = `${tmpdir()}/ai-proxy-share.mjs`; copyFileSync(new URL('../../workers/ai-proxy.js', import.meta.url), tmp);
const worker = (await import(`file://${tmp}?${Date.now()}`)).default, OUT = process.argv[2];
const kp = await wc.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await wc.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----\n`;
const DOCS = 'projects/clasp-revision/databases/(default)/documents/';
const db = {};
const enc = v => typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { nullValue: null };
const dec = v => 'integerValue' in v ? Number(v.integerValue) : 'stringValue' in v ? v.stringValue : 'timestampValue' in v ? v.timestampValue : 'booleanValue' in v ? v.booleanValue : null;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
globalThis.fetch = async (u, o = {}) => {
  u = decodeURIComponent(String(u));
  if (u.includes('oauth2')) return J({ access_token: 't', expires_in: 3600 });
  if (u.endsWith(':commit')) { for (const w of JSON.parse(o.body).writes) { const d = db[w.update.name.replace(DOCS, '')] ||= {}; Object.entries(w.update.fields || {}).forEach(([f, v]) => { d[f] = dec(v); }); (w.updateTransforms || []).forEach(t => { d[t.fieldPath] = (d[t.fieldPath] || 0) + 1; }); } return J({}); }
  if (u.endsWith(':runQuery')) return J(Object.entries(db).filter(([k]) => k.startsWith('challengePlays/')).map(([k, d]) => ({ document: { name: DOCS + k, fields: enc(d).mapValue.fields } })));
  const d = db[(u.match(/documents\/(.+)$/) || [])[1]?.split('?')[0]]; return d ? J({ fields: enc(d).mapValue.fields }) : J({}, 404);
};
const env = { FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'a@b', private_key: pem }) };
const W = 'https://curly-recipe-8b84.clasp-hub-app.workers.dev', DEV = 'abcdefghijklmnop12345678';
const play = async (x, origin = 'https://lobelimpet.com') => { const r = await worker.fetch(new Request(W, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ action: 'challengePlay', code: 'XMAS26', device: DEV, ms: 60000, ...x }) }), env, {}); return { s: r.status, ...(await r.json()) }; };
const get = async (p, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1', method = 'GET') => { const r = await worker.fetch(new Request(W + p, { method, headers: { 'User-Agent': ua } }), env, {}); return { s: r.status, to: r.headers.get('Location') || '', type: r.headers.get('Content-Type') || '', body: Buffer.from(await r.arrayBuffer()) }; };
const WA = 'WhatsApp/2.24.6.77 A', IM = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
let bad = 0; const ok = (c, t, x) => { console.log((c ? '  ✓ ' : '  ✗ ') + t + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
const isPng = b => b.length > 1000 && b.subarray(1, 4).toString() === 'PNG' && b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630;
const right = [1, 2, 0, 3, 0, 2, 2, 1, 3, 0, 1, 2], two = right.map((a, i) => (i === 3 || i === 8 ? (a + 1) % 4 : a));

let r = await play({ nick: 'Cary', answers: two, look: 'christmas' }); const id = r.share;
ok(r.s === 200 && r.score === 10 && /^[A-Za-z0-9]{9}$/.test(id), 'a round gets its own link', r);
let g = await get('/s/' + id); const to = new URL(g.to);
ok(g.s === 302 && to.origin + to.pathname === 'https://lobelimpet.com/christmas-quiz.html' && to.searchParams.get('from') === 'Cary' && to.searchParams.get('s') === '10' && to.searchParams.get('r') === DEV && to.searchParams.get('by') === DEV, 'a person goes straight to the quiz with the dare', g.to);
for (const [n, ua] of [['WhatsApp', WA], ['iMessage', IM]]) { g = await get('/s/' + id, ua); const h = g.body.toString(); ok(g.s === 200 && h.includes('Cary scored 10/12. Can you beat that?') && h.includes(`${W}/s/${id}.png`) && !/refresh|<script/i.test(h), `${n} gets the preview`, h); }
g = await get('/s/' + id + '.png', WA); ok(g.type === 'image/png' && isPng(g.body) && g.body.length < 300000, `the picture is a PNG (${Math.round(g.body.length / 1024)} KB)`); if (OUT) writeFileSync(`${OUT}/christmas.png`, g.body);
{ let at = 8, idat = []; while (at < g.body.length) { const n = g.body.readUInt32BE(at); if (g.body.toString('latin1', at + 4, at + 8) === 'IDAT') idat.push(g.body.subarray(at + 8, at + 8 + n)); at += n + 12; } ok(inflateSync(Buffer.concat(idat)).length === 1201 * 630, 'its pixels unpack to the right size'); }
ok((await get('/s/' + id + '.png', WA, 'HEAD')).s === 200, 'HEAD works');
r = await play({ nick: 'Cary', answers: right.map(a => (a + 1) % 4), look: 'christmas' }); ok(r.score === 0 && (await get('/s/' + r.share, WA)).body.toString().includes('scored 0/12'), 'a worse round shares its own score');
ok((await get('/s/' + id, WA)).body.toString().includes('10/12'), 'and the first link keeps its score');
ok((await play({ nick: 'Shithead', answers: two })).s === 400, 'a rude nickname is still refused');
r = await play({ nick: 'Abi', answers: right, score: 12, rename: true }, 'https://carygibbs.com'); ok((await get('/s/' + r.share)).to.startsWith('https://carygibbs.com/hub/christmas-quiz.html'), 'a link made on dev goes to dev');
db[`challengePlays/XMAS26_${DEV}`].hidden = true;
g = await get('/s/' + id, WA); ok(!/Abi|Cary|10\/12/.test(g.body.toString()) && g.body.toString().includes('og-christmas.png'), 'a hidden player: no name or score'); ok((await get('/s/' + id + '.png', WA)).to.includes('og-christmas.png'), 'and the ordinary picture'); ok(!/from=|[?&]s=/.test((await get('/s/' + id)).to), 'and no dare');

const mk = (code, title, n, extra = {}) => { db[`challenges/${code}`] = { code, title, status: 'live', active: true, questions: Array.from({ length: n }, () => ({ q: 'q', opts: ['a', 'b'], a: 0, why: '' })), ...extra }; };
const go = async (code, title, n, look, nick, wrong = [1]) => { mk(code, title, n); const d = await play({ code, nick, look, answers: Array.from({ length: n }, (_, i) => (wrong.includes(i) ? 1 : 0)) }); const p = await get('/s/' + d.share + '.png', WA); ok(isPng(p.body), `picture: ${title.slice(0, 40)} (${n})`, d); if (OUT) writeFileSync(`${OUT}/${code}.png`, p.body); return d; };
r = await go('ABCDE2', 'Capital chaos', 10, 'geography', 'Rhys', [2, 5, 6]);
ok(new URL((await get('/s/' + r.share)).to).searchParams.get('c') === 'ABCDE2', 'a made challenge goes to its own page');
await go('ABCDE3', 'Pokémon, Beyoncé & the “really very long title that never seems to end” quiz – part 2 😀', 14, 'pop', 'WWWWWWWWWWWWWW');
await go('ABCDE4', 'Tiny one', 5, 'nonsense', 'Jo', [0, 1, 2, 3, 4]); await go('ABCDE5', 'All right', 20, 'maths', 'Eliza', []);
db['challengePlays/ABCDE2_' + DEV].uid = 'u1'; db['challengePlays/ABCDE2_' + DEV].name = 'Emily G'; g = (await get('/s/' + r.share, WA)).body.toString(); ok(g.includes('Emily scored') && !g.includes('Emily G'), 'signed in: first name only');
db['challenges/ABCDE2'].title = '<script>"x"'; g = (await get('/s/' + r.share, WA)).body.toString(); ok(!g.includes('<script>'), 'titles are escaped');
db['challenges/ABCDE2'].adminOff = true; g = (await get('/s/' + r.share, WA)).body.toString(); ok(g.includes('og-challenge.png') && !/Emily/.test(g), 'a paused challenge: ordinary picture');
for (const p of ['/s/nope', '/s/AAAAAAAAA', '/s/', '/s/../x', '/s/AAAAAAAAA.png']) { g = await get(p); ok([302, 405].includes(g.s) && (g.s !== 302 || g.to.startsWith('https://lobelimpet.com/')), `${p} is handled`, g); }
{ const t = []; for (let i = 0; i < 12; i++) { const c = process.cpuUsage(); await get('/s/' + id.replace(/^/, '') + '.png', WA); db[`challengePlays/XMAS26_${DEV}`].hidden = false; const e = process.cpuUsage(c); t.push((e.user + e.system) / 1000); } console.log('    CPU per picture, ms:', t.map(x => x.toFixed(1)).join(' ')); }
console.log(bad ? `${bad} failed` : 'All passed'); process.exit(bad ? 1 : 0);
