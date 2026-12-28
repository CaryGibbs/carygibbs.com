// AI allowances in the Worker (28 Dec 2026): making, learning and the welcome extra.
// Fake Google keys, Firestore and Anthropic. Run: node tools/worker-test/allowance.test.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { webcrypto as wc } from 'node:crypto';
const src = new URL('../../workers/ai-proxy.js', import.meta.url), tmp = `${tmpdir()}/ai-proxy-test.mjs`;
writeFileSync(tmp, readFileSync(src));
const worker = (await import(`file://${tmp}?${Date.now()}`)).default;
const b64u = b => Buffer.from(b).toString('base64url');
const alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const kp = await wc.subtle.generateKey(alg, true, ['sign', 'verify']);
const jwk = { ...(await wc.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1' };
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await wc.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
const P = 'clasp-revision', DOCS = `projects/${P}/databases/(default)/documents/`;
const idToken = async uid => {
  const n = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64u(JSON.stringify({ aud: P, iss: `https://securetoken.google.com/${P}`, sub: uid, iat: n, exp: n + 3600 }));
  return h + '.' + b64u(await wc.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, Buffer.from(h)));
};
let db = {};
const enc = v => typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const dec = v => 'integerValue' in v ? Number(v.integerValue) : 'stringValue' in v ? v.stringValue : 'timestampValue' in v ? v.timestampValue : 'booleanValue' in v ? v.booleanValue : 'doubleValue' in v ? v.doubleValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : null;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
let usage = 10000, calls = 0;
globalThis.fetch = async (u, o = {}) => {
  u = decodeURIComponent(String(u));
  if (u.includes('/jwk/')) return J({ keys: [jwk] });
  if (u.includes('oauth2')) return J({ access_token: 't', expires_in: 3600 });
  if (u.includes('api.anthropic.com')) { calls++; return J({ model: JSON.parse(o.body).model, content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: usage - 1000, output_tokens: 1000 } }); }
  if (u.endsWith(':commit')) {
    const ws = JSON.parse(o.body).writes;
    for (const w of ws) if (w.currentDocument?.exists === false && db[w.update.name.replace(DOCS, '')]) return J({}, 409);
    for (const w of ws) {
      const k = (w.update?.name || w.transform?.document).replace(DOCS, ''), d = db[k] ||= {};
      Object.entries(w.update?.fields || {}).forEach(([f, v]) => { d[f] = dec(v); });
      for (const t of w.updateTransforms || w.transform?.fieldTransforms || []) {
        const parts = t.fieldPath.match(/`[^`]+`|[^.]+/g).map(x => x.replace(/`/g, '')); let q = d;
        parts.slice(0, -1).forEach(x => { q = q[x] ||= {}; }); if (t.increment) q[parts.at(-1)] = (q[parts.at(-1)] || 0) + dec(t.increment);
      }
    }
    return J({});
  }
  const m = u.match(/documents\/(.+)$/);
  if (m) { const d = db[m[1].split('?')[0]]; return d ? J({ fields: enc(d).mapValue.fields }) : J({}, 404); }
  if (u.includes('accounts:lookup')) return J({ users: [{ emailVerified: true }] });
  return J({}, 404);
};
const env = { ANTHROPIC_API_KEY: 'x', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'a@b', private_key: pem, token_uri: 'https://oauth2.googleapis.com/token', project_id: P }) };
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), month = day.slice(0, 7);
const [Y, M] = month.split('-').map(Number), prev = new Date(Date.UTC(Y, M - 2, 1)).toISOString().slice(0, 7);
async function ask(uid, task, model = 'claude-haiku-5-5') {
  const waits = [];
  const r = await worker.fetch(new Request('https://w/', { method: 'POST', headers: { Origin: 'https://lobelimpet.com', 'Content-Type': 'application/json', 'X-Task': task, Authorization: `Bearer ${await idToken(uid)}` }, body: JSON.stringify({ model, max_tokens: 1000, messages: [{ role: 'user', content: 'hi' }] }) }), env, { waitUntil: p => waits.push(p) });
  await Promise.all(waits); const j = await r.json(); return { s: r.status, m: j.error?.message || '' };
}
let bad = 0; const ok = (c, t, x) => { console.log((c ? '  ✓ ' : '  ✗ ') + t + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
const old = Date.now() - 90 * 864e5, now = Date.now(), S = 'claude-sonnet-5-5';
const day_ = u => db[`aiUsage/${u}_${day}`], mon = u => db[`aiUsageMonth/${u}_${month}`], fam = u => db[`aiUsageFamily/${u}_${month}`], wel = u => db[`aiWelcome/${u}`];
const plus = (createdAt, x = {}) => ({ role: 'parent', roles: ['parent'], tier: 'plus', name: 'P', createdAt, ...x });
const used = (u, n) => { db[`aiUsage/${u}_${day}`] = { uid: u, tokens: n }; db[`aiUsageMonth/${u}_${month}`] = { uid: u, tokens: n }; };
let r;
console.log('Igor: over his day, new account');
db = { 'users/ig': plus(now - 864e5, { aiLimit: 300000 }), 'settings/aiLimits': { plus: 300000 } }; used('ig', 301000);
r = await ask('ig', 'learning'); ok(r.s === 200, 'cheat sheet still works', r);
ok(day_('ig').learnTokens === 10000 && mon('ig').learnTokens === 10000 && mon('ig').tokens === 311000 && !fam('ig') && !wel('ig'), 'counted as learning, not in the family pot', db);
r = await ask('ig', 'generation', S); ok(r.s === 200 && wel('ig').used === 10000 && wel('ig').cap === 400000, 'making carries on from the welcome extra', [r, wel('ig')]);
ok(mon('ig').welcomeTokens === 10000 && !fam('ig').tokens && fam('ig').welcomeLeft === 390000, 'extra kept out of month and family pot; left shown', [mon('ig'), fam('ig')]);
wel('ig').used = 400000; r = await ask('ig', 'generation', S); ok(r.s === 429 && /midnight.*still work/.test(r.m), 'refused once the extra is gone', r);
wel('ig').used = 0; wel('ig').endMs = now - 1; r = await ask('ig', 'generation', S); ok(r.s === 429, 'refused once the 30 days are over', r);
r = await ask('ig', 'learning', S); ok(r.s === 429 && !/still work/.test(r.m), 'learning on Sonnet counts as making', r);
mon('ig').learnTokens = 500000; r = await ask('ig', 'marking'); ok(r.s === 429 && /cheat sheets, explanations and marking. It starts again on/.test(r.m), 'learning has its own monthly limit', r);
console.log('New family, nothing used');
db = { 'users/n': plus(old), 'users/k': { role: 'student', roles: ['student'], parentUid: 'n', plusFrom: 'n', name: 'K' } };
r = await ask('n', 'generation', S); ok(r.s === 200 && wel('n').cap === 400000 && wel('n').used === 0 && fam('n').tokens === 10000 && fam('n').members.n === 10000, 'normal use first; extra starts (old account, new to Plus)', [wel('n'), fam('n')]);
fam('n').tokens = 600000; r = await ask('k', 'generation', S); ok(r.s === 200 && wel('n').used === 10000 && !wel('k'), 'student shares the family extra when the pot is used up', [r, wel('n')]);
console.log('Not new');
db = { 'users/c': plus(old), [`aiUsageFamily/c_${prev}`]: { tokens: 5000 } }; used('c', 400000);
r = await ask('c', 'generation', S); ok(r.s === 429 && wel('c').cap === 0 && /month/.test(r.m), 'existing family: no extra', [r, wel('c')]);
db = { 'users/o': plus(now, { aiLimitMonth: 100000 }) }; used('o', 100000);
r = await ask('o', 'generation', S); ok(r.s === 429 && !wel('o'), 'own monthly limit is respected', r);
db = { 'users/h': plus(now, { aiLimit: 20000 }) }; used('h', 20000);
r = await ask('h', 'generation', S); ok(r.s === 429, 'held to a lower daily limit: no extra', r);
console.log('Free');
db = { 'users/f': { role: 'student', roles: ['student'], name: 'F', createdAt: now } }; used('f', 50000);
r = await ask('f', 'learning'); ok(r.s === 200 && mon('f').learnTokens === 10000, 'learning works past the daily making limit', r);
mon('f').learnTokens = 150000; const c0 = calls; r = await ask('f', 'learning'); ok(r.s === 429 && calls === c0, 'free learning limit holds', r);
console.log('Welcome off, admin');
db = { 'users/w': plus(now), 'settings/aiLimits': { welcome: 0 } }; used('w', 400000);
r = await ask('w', 'generation', S); ok(r.s === 429 && !wel('w'), 'welcome 0 = off', r);
db = { 'users/a': { roles: ['admin'], role: 'admin', name: 'A' } }; used('a', 9e6);
r = await ask('a', 'generation', S); ok(r.s === 200 && !wel('a'), 'admin unlimited', r);
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
