// Binance BTCUSDT perpetual open interest, hourly, 2023-05-20 -> now, from the free public daily "metrics" files (no key).
// For research/crowd_oi_test.mjs. Run: node research/fetch_oi_years.mjs -> research/data_oi_years.json (not committed; rerun to reproduce)
import fs from 'fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import os from 'node:os'; import path from 'node:path';
const ex = promisify(execFile), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oiy-')), rows = new Map(), miss = [], days = [];
for (let t = Date.parse('2023-05-20T00:00:00Z'); t < Date.now() - 86400e3; t += 86400e3) days.push(new Date(t).toISOString().slice(0, 10));
async function one(day) { const z = path.join(tmp, day + '.zip');
  for (let k = 0; k < 3; k++) { try { await ex('curl', ['-s', '-f', '-m', '60', '-o', z, `https://data.binance.vision/data/futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-${day}.zip`]);
    const { stdout } = await ex('unzip', ['-p', z], { maxBuffer: 1 << 24 });
    for (const ln of stdout.split('\n').slice(1)) { const c = ln.split(','); if (c.length < 3) continue; const ts = Date.parse(c[0].replace(' ', 'T') + 'Z') / 1000, oi = +c[2]; if (ts > 0 && oi > 0 && ts % 3600 === 0) rows.set(ts, +oi.toFixed(1)); } return; } catch (e) { } }
  miss.push(day); }
for (let i = 0; i < days.length; i += 12) await Promise.all(days.slice(i, i + 12).map(one));
fs.rmSync(tmp, { recursive: true, force: true }); const out = [...rows.entries()].sort((a, b) => a[0] - b[0]);
fs.writeFileSync(new URL('data_oi_years.json', import.meta.url), JSON.stringify(out));
console.log('oi 1h', out.length, new Date(out[0][0] * 1000).toISOString(), '->', new Date(out.at(-1)[0] * 1000).toISOString(), '| missing days', miss.length, miss.slice(0, 5).join(' '));
