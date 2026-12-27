// Fee ("funding") history for the crowd-fee-extremes test (rules: scripts/funding_ext_lib.mjs). Free public data, no key, read only.
//  - Binance USDT perpetuals: one small public file per coin per month (data.binance.vision). The newest month is published after it ends.
//  - OKX public history fills the weeks after the last Binance month (about 3 months back). A Binance value replaces an OKX one for the same hour.
// Saved in data/funding_ext_cache.json.gz (the nightly workflow keeps data/ only): { coin: { pay: [[time s, rate, 1 if from OKX]], months: [done], none: [months without a file] } }.
// Safe refresh: saved payments are never dropped; a failed request leaves the coin as it was.
import fs from 'fs'; import zlib from 'node:zlib'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { COINS, binanceSym, okxSym } from '../../scripts/funding_ext_lib.mjs';
const F = new URL('../../data/funding_ext_cache.json.gz', import.meta.url), ex = promisify(execFile), sleep = ms => new Promise(r => setTimeout(r, ms));
const C = fs.existsSync(F) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(F))) : {}, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-'));
const months = []; { const now = new Date(), end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1); for (let d = new Date(Date.UTC(2019, 8, 1)); d.getTime() < end; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7)); }
const recent = new Set(months.slice(-3));   // a missing file of the last 3 months is asked again (published late); older ones are remembered as 'none'
async function month(sym, m) { const z = path.join(tmp, sym + m + '.zip'), url = `https://data.binance.vision/data/futures/um/monthly/fundingRate/${sym}/${sym}-fundingRate-${m}.zip`;
  for (let k = 0; k < 3; k++) { try { const { stdout } = await ex('curl', ['-s', '-m', '60', '-o', z, '-w', '%{http_code}', url]); if (stdout.trim() === '404') return 'none'; if (stdout.trim() !== '200') throw new Error(stdout);
      const { stdout: csv } = await ex('unzip', ['-p', z], { maxBuffer: 1 << 24 }), rows = [];
      for (const ln of csv.split('\n').slice(1)) { const c = ln.split(','), ts = Math.round(+c[0] / 3600e3) * 3600, r = +c[2]; if (ts > 0 && Number.isFinite(r) && c[2] !== '' && c[2] != null) rows.push([ts, r]); }
      if (rows.length) return rows; } catch (e) { } await sleep(700 * (k + 1)); }
  return null; }
async function okx(inst, until) { const out = []; let after = Date.now(); for (let p = 0; p < 12 && after / 1000 > until; p++) { let d = null;
    for (let k = 0; k < 4 && !d; k++) { try { const j = await (await fetch(`https://www.okx.com/api/v5/public/funding-rate-history?instId=${inst}&limit=100&after=${after}`, { headers: { 'User-Agent': 'edge-desk-research' } })).json(); if (j.code === '0' && Array.isArray(j.data)) d = j.data; } catch (e) { } if (!d) await sleep(800 * (k + 1)); }
    if (!d) return null; if (!d.length) break; for (const x of d) { const ts = Math.round(+x.fundingTime / 3600e3) * 3600, r = +(x.realizedRate || x.fundingRate); if (ts > 0 && Number.isFinite(r)) out.push([ts, r, 1]); } after = +d.at(-1).fundingTime; await sleep(250); }
  return out; }
let bad = 0;
for (const c of COINS) { const S = C[c] ||= { pay: [], months: [], none: [] }, map = new Map(S.pay.map(x => [x[0], x])), sym = binanceSym(c), todo = months.filter(m => !S.months.includes(m) && !S.none.includes(m)); let fail = 0;
  for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(async m => { const r = await month(sym, m); if (r === 'none') { if (!recent.has(m)) S.none.push(m); } else if (r) { for (const x of r) map.set(x[0], x); S.months.push(m); } else fail++; }));
  S.months.sort(); S.none.sort(); let lastB = 0; for (const x of map.values()) if (!x[2] && x[0] > lastB) lastB = x[0];
  const o = await okx(okxSym(c), lastB || Date.now() / 1000 - 95 * 86400); if (o) { for (const x of o) if (x[0] > lastB && (!map.has(x[0]) || map.get(x[0])[2])) map.set(x[0], x); } else fail++;
  S.pay = [...map.values()].sort((a, b) => a[0] - b[0]); const last = S.pay.at(-1)?.[0] || 0, stale = Date.now() / 1000 - last > 2 * 86400; if (fail || stale) bad++;
  console.log(c, S.pay.length, 'payments', S.pay.length ? new Date(S.pay[0][0] * 1000).toISOString().slice(0, 10) + ' -> ' + new Date(last * 1000).toISOString().slice(0, 16) : 'none', 'Binance months', S.months.length, 'from OKX', S.pay.filter(x => x[2]).length, fail ? 'REQUEST FAILED x' + fail + ' (saved payments kept)' : '', stale ? 'STALE' : ''); }
fs.rmSync(tmp, { recursive: true, force: true }); fs.writeFileSync(F, zlib.gzipSync(JSON.stringify(C)));
if (bad) { console.error(bad + ' coin(s) not fresh'); process.exit(1); }
