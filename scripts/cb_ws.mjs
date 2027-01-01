// FRESH COINBASE FEED (v13.70, Jan 1, Fable builder, T3): Coinbase's newest Bitcoin trade, pushed to us the moment it happens.
// Why: the lead lab reads Coinbase's price page once a second, and that page is a saved copy (measured Dec 31: every read came from the
// copy, the newest trade on it was 1.25 s old at the median, up to 2.3 s). So part of what the lab calls "the big exchange is ahead of
// Coinbase" may only be Coinbase's own move that the saved copy had not shown yet. This feed is Coinbase's public live stream (no key, no
// account, read only): wss://ws-feed.exchange.coinbase.com, channel 'ticker' (one message per trade) + 'heartbeat' (one a second, so a
// quiet market is never mistaken for a dead line). Measured from here on Jan 1: a trade arrives 12 ms after it happened (median).
// Used ONLY by the true gap check in scripts/lead_lab.mjs (rules in scripts/rest_lab.mjs). It never feeds a signal, a call or an order.
// Safe by design: nothing opens until the first read(); every error is swallowed; a dead line reconnects by itself with longer and
// longer waits (2 s ... 60 s); without a live line read() returns null and the check simply counts nothing (never a guess).
import tls from 'node:tls';
import crypto from 'node:crypto';
export const CBWS_URL = 'wss://ws-feed.exchange.coinbase.com', CBWS_QUIET = 15; // seconds of silence before the line is reopened

// v13.71: the server runs Node 20, which has no built-in WebSocket (seen on 'live' right after v13.70: gap.feed ok false, node v20.20.2).
// So here is a very small one of our own on Node's own TLS socket: just enough for a public read-only stream (text messages in, one
// subscribe message out, answers pings, closes cleanly). No package to install, no change to the server's Node version.
// Frame rules (RFC 6455): byte 0 = FIN bit + opcode (1 text, 0 continuation, 8 close, 9 ping, 10 pong); byte 1 = MASK bit + length
// (126 = next 2 bytes, 127 = next 8 bytes); a client must mask what it sends, a server does not.
export const WS_MAX = 1 << 20; // a frame over 1 MB is not a price message: the line is dropped
export function wsFrame(op, payload, mask) { const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload == null ? '' : payload), 'utf8'), n = body.length, m = mask ? 0x80 : 0;
  const head = n < 126 ? Buffer.from([0x80 | op, m | n]) : n < 65536 ? Buffer.from([0x80 | op, m | 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = m | 127; h.writeBigUInt64BE(BigInt(n), 2); return h; })();
  if (!mask) return Buffer.concat([head, body]); const out = Buffer.from(body); for (let i = 0; i < n; i++) out[i] ^= mask[i & 3]; return Buffer.concat([head, Buffer.from(mask), out]); }
// Takes every complete frame off the front of buf. Returns { frames: [{ fin, op, data }], rest, bad } (bad = a frame too big to be ours).
export function wsFrames(buf) { const frames = []; let o = 0;
  for (;;) { if (buf.length - o < 2) break; const b0 = buf[o], b1 = buf[o + 1], masked = !!(b1 & 0x80); let n = b1 & 0x7f, h = 2;
    if (n === 126) { if (buf.length - o < 4) break; n = buf.readUInt16BE(o + 2); h = 4; } else if (n === 127) { if (buf.length - o < 10) break; const big = buf.readBigUInt64BE(o + 2); if (big > BigInt(WS_MAX)) return { frames, rest: Buffer.alloc(0), bad: true }; n = Number(big); h = 10; }
    if (n > WS_MAX) return { frames, rest: Buffer.alloc(0), bad: true }; const need = h + (masked ? 4 : 0) + n; if (buf.length - o < need) break;
    let data = buf.subarray(o + h + (masked ? 4 : 0), o + need); if (masked) { const k = buf.subarray(o + h, o + h + 4); data = Buffer.from(data); for (let i = 0; i < n; i++) data[i] ^= k[i & 3]; }
    frames.push({ fin: !!(b0 & 0x80), op: b0 & 0x0f, data }); o += need; }
  return { frames, rest: buf.subarray(o), bad: false }; }
// Same shape as the built-in WebSocket as far as this file uses it: onopen / onmessage({ data }) / onerror / onclose, send(text), close().
export class MiniWS {
  constructor(url, opts = {}) { const u = new URL(url), key = crypto.randomBytes(16).toString('base64'); this._buf = Buffer.alloc(0); this._up = false; this._parts = []; this._dead = false;
    const sock = this._s = (opts.connect || tls.connect)({ host: u.hostname, port: +u.port || 443, servername: u.hostname }, () => { try { sock.write(`GET ${u.pathname || '/'}${u.search || ''} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: edge-robot\r\n\r\n`); } catch (e) { this._end(e); } });
    if (sock.setTimeout) sock.setTimeout(30000, () => this._end(new Error('no data for 30 s')));
    sock.on('data', d => { try { this._data(d); } catch (e) { this._end(e); } }); sock.on('error', e => this._end(e)); sock.on('close', () => this._end(null)); }
  _fire(name, ev) { try { if (typeof this[name] === 'function') this[name](ev); } catch (e) { } }
  _end(e) { if (this._dead) return; this._dead = true; try { this._s.destroy(); } catch (x) { } if (e) this._fire('onerror', { message: String(e.message || e) }); this._fire('onclose', {}); }
  _data(d) { this._buf = this._buf.length ? Buffer.concat([this._buf, d]) : d;
    if (!this._up) { const i = this._buf.indexOf('\r\n\r\n'); if (i < 0) { if (this._buf.length > 8192) this._end(new Error('no upgrade answer')); return; }
      const head = this._buf.subarray(0, i).toString('latin1'); if (!/^HTTP\/1\.1 101/.test(head)) return this._end(new Error('upgrade refused: ' + head.split('\r\n')[0].slice(0, 60)));
      this._up = true; this._buf = this._buf.subarray(i + 4); this._fire('onopen', {}); }
    const r = wsFrames(this._buf); this._buf = r.rest;
    for (const f of r.frames) { if (this._dead) return;
      if (f.op === 1 || f.op === 0) { this._parts.push(f.data); if (f.fin) { const text = Buffer.concat(this._parts).toString('utf8'); this._parts = []; this._fire('onmessage', { data: text }); } else if (this._parts.reduce((a, x) => a + x.length, 0) > WS_MAX) return this._end(new Error('message too big')); }
      else if (f.op === 9) this._raw(10, f.data); else if (f.op === 8) return this._end(null); }
    if (r.bad) this._end(new Error('frame too big')); }
  _raw(op, data) { if (this._dead || !this._up) return; this._s.write(wsFrame(op, data, crypto.randomBytes(4))); }
  send(text) { if (this._dead || !this._up) throw new Error('line not open'); this._raw(1, text); }
  close() { try { this._raw(8, Buffer.alloc(0)); } catch (e) { } this._end(null); } }
export function createCbFeed(opts = {}) {
  const WS = 'WebSocket' in opts ? opts.WebSocket : (globalThis.WebSocket || MiniWS), kind = WS === MiniWS ? 'own' : WS ? 'built-in' : null, now = opts.now || (() => Date.now() / 1000), product = opts.product || 'BTC-USD';
  let ws = null, last = null, alive = 0, openedAt = 0, opens = 0, fails = 0, nextTry = 0, msgs = 0, err = '';
  const drop = sock => { if (ws === sock) { ws = null; fails++; nextTry = now() + Math.min(60, 2 * 2 ** Math.min(5, fails - 1)); } try { sock.close(); } catch (e) { } };
  function open() { const t = now(); let sock; opens++; openedAt = t;
    try { sock = new WS(CBWS_URL); } catch (e) { err = String(e && e.message || e).slice(0, 80); fails++; nextTry = t + Math.min(60, 2 * 2 ** Math.min(5, fails - 1)); return; }
    ws = sock;
    sock.onopen = () => { try { sock.send(JSON.stringify({ type: 'subscribe', product_ids: [product], channels: ['ticker', 'heartbeat'] })); alive = now(); } catch (e) { drop(sock); } };
    sock.onmessage = ev => { try { const m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); if (ws !== sock) return; alive = now(); msgs++;
      if (m.type === 'ticker' && m.product_id === product && +m.price > 0) { const tt = Date.parse(m.time) / 1000; last = { p: +m.price, tt: tt > 0 ? tt : alive, at: alive }; fails = 0; }
      else if (m.type === 'error') { err = String(m.message || 'error').slice(0, 80); } } catch (e) { } };
    sock.onerror = e => { err = String(e && (e.message || (e.error && e.error.message)) || 'socket error').slice(0, 80); drop(sock); };
    sock.onclose = () => drop(sock); }
  // Keep the line up: reopen after CBWS_QUIET seconds without any message (or when it never answered), never more often than the wait allows.
  function ensure() { if (!WS) return; const t = now(); if (ws && t - Math.max(alive, openedAt) > CBWS_QUIET) drop(ws); if (!ws && t >= nextTry) open(); }
  return {
    ok: !!WS,
    // Newest trade { p = price, age = seconds since that trade, heard = seconds since the line last spoke } or null when the line is not live.
    // maxQuiet = how long the line may have been silent (the heartbeat speaks every second, so a live line is never silent for long).
    read(maxQuiet = 3) { try { ensure(); } catch (e) { } const t = now(); if (!last || t - alive > maxQuiet) return null; return { p: last.p, age: Math.max(0, t - last.tt), heard: Math.max(0, t - alive) }; },
    status() { const t = now(); return { ok: !!WS, kind, node: typeof process !== 'undefined' ? process.version : null, live: !!last && t - alive <= 3, opens, msgs, heardAgo: alive ? Math.round(t - alive) : null, err: err || null }; },
    close() { const s = ws; ws = null; nextTry = Infinity; if (s) try { s.close(); } catch (e) { } } };
}

// Run by hand: node scripts/cb_ws.mjs [seconds] [own]  ('own' = use the small client even where Node has a built-in one; prints how fresh the pushed price is next to the once-a-second page; saves nothing)
if (process.argv[1] && process.argv[1].endsWith('cb_ws.mjs')) { const secs = +(process.argv[2] || 20), F = createCbFeed(process.argv[3] === 'own' ? { WebSocket: MiniWS } : {}), end = Date.now() + secs * 1000, ages = [], lag = []; let same = 0, n = 0;
  while (Date.now() < end) { const t0 = Date.now(); let page = null; try { const r = await fetch('https://api.exchange.coinbase.com/products/BTC-USD/ticker', { signal: AbortSignal.timeout(2500) }); if (r.ok) page = await r.json(); } catch (e) { }
    const f = F.read(); if (f && page && +page.price > 0) { n++; ages.push(f.age); const bp = Math.abs(Math.log(+page.price / f.p)) * 1e4; lag.push(bp); if (bp < 0.05) same++; }
    await new Promise(r => setTimeout(r, Math.max(100, 1000 - (Date.now() - t0)))); }
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
  console.log(JSON.stringify({ status: F.status(), reads: n, lastTradeAgeMedian: med(ages), pageVsLiveMedian_1in10000: med(lag), pageVsLiveMax_1in10000: lag.length ? Math.max(...lag) : null, pageShowedTheSamePrice: n ? +(same / n).toFixed(3) : null })); F.close(); process.exit(0); }
