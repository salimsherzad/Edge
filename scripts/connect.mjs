// ACCOUNT CONNECTION CHECK (v9.6, Dec 4): proves the robot can reach Salim's Kalshi (demo first) and Coinbase accounts.
// READ-ONLY: it only reads balances. No orders are placed anywhere. Keys live ONLY in GitHub Actions secrets that Salim adds
// himself (KALSHI_DEMO_KEY_ID / KALSHI_DEMO_PRIVATE_KEY, KALSHI_KEY_ID / KALSHI_PRIVATE_KEY, COINBASE_KEY_NAME / COINBASE_PRIVATE_KEY);
// nothing secret is ever written to the repo. Result: data/connect.json -> Robot card ("connected" / "not connected yet").
import crypto from 'crypto'; import { readJSON, writeJSON } from './lib.mjs';
const env = process.env, out = { updated: new Date().toISOString() }, OUT = env.CONNECT_OUT || 'data/connect.json';
// Keys pasted on a phone often lose their line breaks (spaces instead) or the header lines; rebuild a clean PEM.
const pem = s => { let t = String(s || '').replace(/\\n/g, '\n').trim();
  // v13.06: keep only the part from BEGIN to END (a key pasted together with its key ID or other text in front / behind was unreadable)
  { const a = t.search(/[-‐-―−]*\s*BEGIN\s+[A-Z ]*?PRIVATE KEY/), e = t.match(/END\s+[A-Z ]*?PRIVATE KEY\s*[-‐-―−]*/); if (a > 0 || (e && e.index + e[0].length < t.length)) t = t.slice(Math.max(0, a), e ? e.index + e[0].length : undefined); }
  // iPhones turn "-----" into long dashes; find the BEGIN/END labels whatever the dashes look like, then rebuild a clean PEM.
  const lab = (t.match(/BEGIN\s+([A-Z ]*?PRIVATE KEY)/) || [])[1];
  const body = t.replace(/[-‐-―−]*\s*(BEGIN|END)\s+[A-Z ]*?PRIVATE KEY\s*[-‐-―−]*/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
  const wrap = (body.match(/.{1,64}/g) || []).join('\n');
  for (const L of [lab, 'PRIVATE KEY', 'RSA PRIVATE KEY', 'EC PRIVATE KEY'].filter(Boolean)) { const k = `-----BEGIN ${L}-----\n${wrap}\n-----END ${L}-----\n`; try { crypto.createPrivateKey(k); return k; } catch (e) { } }
  return t; };

// Says which half of a key pair is missing, by NAME only (never a value), so a mistyped variable is easy to spot.
const missing = (names, vals) => { const m = names.filter((n, i) => !vals[i]); return m.length === names.length ? 'not connected yet' : 'missing ' + m.join(' + '); };
async function kalshi(base, id, key, names) {
  if (!id || !key) return { status: missing(names, [id, key]) };
  try { crypto.createPrivateKey(pem(key)); } catch (e) { return { status: 'private key not readable (re-paste the whole key)', len: String(key).length, hasBegin: /BEGIN/.test(key) }; }
  try { const path = '/trade-api/v2/portfolio/balance', ts = String(Date.now());
    const sig = crypto.sign('sha256', Buffer.from(ts + 'GET' + path), { key: pem(key), padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST }).toString('base64');
    const r = await fetch(base + path, { headers: { 'KALSHI-ACCESS-KEY': id, 'KALSHI-ACCESS-TIMESTAMP': ts, 'KALSHI-ACCESS-SIGNATURE': sig } });
    const j = await r.json().catch(() => ({})); if (!r.ok) return { status: r.status === 429 ? 'busy: too many requests (429), not a key problem' : 'key rejected (' + r.status + ')' };
    return { status: 'connected', balance: (j.balance || 0) / 100 };
  } catch (e) { return { status: 'error: ' + e.message.slice(0, 80) }; }
}
async function coinbase(name, key) {
  if (!name || !key) return { status: missing(['COINBASE_KEY_NAME', 'COINBASE_PRIVATE_KEY'], [name, key]) };
  try { const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
    const get = async path => { const head = { alg: 'ES256', kid: name, nonce: crypto.randomBytes(16).toString('hex'), typ: 'JWT' }, body = { sub: name, iss: 'cdp', nbf: now, exp: now + 120, uri: 'GET api.coinbase.com' + path };
      const msg = b64(head) + '.' + b64(body); const sig = crypto.sign('sha256', Buffer.from(msg), { key: pem(key), dsaEncoding: 'ieee-p1363' }).toString('base64url');
      const r = await fetch('https://api.coinbase.com' + path, { headers: { Authorization: 'Bearer ' + msg + '.' + sig } }); return { ok: r.ok, code: r.status, j: await r.json().catch(() => ({})) }; };
    const a = await get('/api/v3/brokerage/accounts'); if (!a.ok) return { status: a.code === 429 ? 'busy: too many requests (429), not a key problem' : 'key rejected (' + a.code + ')' };
    const usd = (a.j.accounts || []).filter(x => /USD/.test(x.currency)).reduce((s, x) => s + (+((x.available_balance || {}).value) || 0), 0);
    const f = await get('/api/v3/brokerage/cfm/balance_summary'); const fb = f.ok && f.j.balance_summary ? +(f.j.balance_summary.total_usd_balance || {}).value || 0 : null;
    const coins = (a.j.accounts || []).map(x => ({ c: x.currency, v: +((x.available_balance || {}).value) || 0, h: +((x.hold || {}).value) || 0 })).filter(x => x.v + x.h > 0 && !/USD/.test(x.c)).map(x => x.c + ' ' + +(x.v + x.h).toFixed(6));
    return { status: 'connected', usd: +usd.toFixed(2), coins, futures: f.ok ? (fb == null ? 'futures account found' : '$' + fb.toFixed(2)) : 'futures not turned on yet' };
  } catch (e) { return { status: 'error: ' + e.message.slice(0, 80) }; }
}
out.kalshiDemo = await kalshi('https://demo-api.kalshi.co', env.KALSHI_DEMO_KEY_ID, env.KALSHI_DEMO_PRIVATE_KEY, ['KALSHI_DEMO_KEY_ID', 'KALSHI_DEMO_PRIVATE_KEY']);
out.kalshi = await kalshi('https://api.elections.kalshi.com', env.KALSHI_KEY_ID, env.KALSHI_PRIVATE_KEY, ['KALSHI_KEY_ID', 'KALSHI_PRIVATE_KEY']);
out.coinbase = await coinbase(env.COINBASE_KEY_NAME, env.COINBASE_PRIVATE_KEY);
const prev = readJSON(OUT, {}); const same = ['kalshiDemo', 'kalshi', 'coinbase'].every(k => JSON.stringify(prev[k]) === JSON.stringify(out[k]));
if (!same || !prev.updated || Date.now() - Date.parse(prev.updated) > 6 * 3600e3) writeJSON(OUT, out);
console.log('connect:', JSON.stringify(out));
