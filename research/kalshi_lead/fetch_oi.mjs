// OPEN INTEREST history for the perp test (T3, v12.38): Binance's public daily "metrics" files for the BTCUSDT perpetual (free, no key).
// One row every 5 minutes: [time (s), open interest (BTC), takers' buy/sell volume ratio, accounts long/short ratio].
// Open interest = how many futures contracts are open. It rises when new leveraged money comes in and falls when positions are closed
// or wiped out. Saves research/kalshi_lead/data/oi5m.json; starts from the committed snapshot (oi5m.json.gz) and adds the missing days.
// Run: node research/kalshi_lead/fetch_oi.mjs [first day, default 2026-09-26]   (needs curl + unzip, like fetch_binance.sh)
import fs from 'fs'; import zlib from 'zlib'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
const H = new URL('./', import.meta.url).pathname, D = H + 'data/'; fs.mkdirSync(D, { recursive: true });
const old = fs.existsSync(D + 'oi5m.json') ? JSON.parse(fs.readFileSync(D + 'oi5m.json')) : fs.existsSync(H + 'oi5m.json.gz') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(H + 'oi5m.json.gz'))) : [];
const rows = new Map(old.map(r => [r[0], r])), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oi-')); let add = 0, miss = [];
const first = old.length ? old.at(-1)[0] * 1000 - 86400e3 : Date.parse((process.argv[2] || '2026-09-26') + 'T00:00:00Z');
for (let t = Math.floor(first / 86400e3) * 86400e3; t < Date.now(); t += 86400e3) { const day = new Date(t).toISOString().slice(0, 10), z = path.join(tmp, day + '.zip');
  try { execFileSync('curl', ['-s', '-f', '-m', '60', '-o', z, `https://data.binance.vision/data/futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-${day}.zip`]);
    const csv = execFileSync('unzip', ['-p', z], { maxBuffer: 1 << 24 }).toString();
    for (const ln of csv.split('\n').slice(1)) { const c = ln.split(','); if (c.length < 8) continue; const ts = Date.parse(c[0].replace(' ', 'T') + 'Z') / 1000, oi = +c[2]; if (!(ts > 0) || !(oi > 0)) continue; if (!rows.has(ts)) add++; rows.set(ts, [ts, +oi.toFixed(1), +(+c[7]).toFixed(4), +(+c[6]).toFixed(4)]); }
  } catch (e) { miss.push(day); } }
fs.rmSync(tmp, { recursive: true, force: true });
const out = [...rows.values()].sort((a, b) => a[0] - b[0]); fs.writeFileSync(D + 'oi5m.json', JSON.stringify(out));
console.log('oi 5m', out.length, 'rows (+' + add + ')', out.length ? new Date(out[0][0] * 1000).toISOString() + ' -> ' + new Date(out.at(-1)[0] * 1000).toISOString() : '', miss.length ? '| no file yet: ' + miss.slice(-3).join(' ') : '');
