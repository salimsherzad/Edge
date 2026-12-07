// Shared helpers for the Edge robots (run on GitHub Actions with Node 20+).
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function readJSON(rel, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; }
}
export function writeJSON(rel, data) {
  const p = path.join(ROOT, rel); fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 1) + '\n');
}

export async function getJSON(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', accept: 'application/json, text/plain, */*' } }); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return await r.json(); }
    catch (e) { last = e; await sleep(800 * (i + 1)); }
  }
  throw last;
}

// ---------- Ban list (data/sports/banned.json) ----------
// Drops picks for banned players. An entry with "stats" bans only those prop types;
// "points" also covers combos that include points (PRA, pts+reb, pts+ast).
// An entry with "noElevate": true is not a ban: it only drops the player's ELEVATED picks (kind === 'elevated').
const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').replace(/\s+(jr|sr|ii|iii|iv)$/, '').trim();
const STAT_RX = { points: /point|pts|pra|p\+r|p\+a/i, rebounds: /reb|pra|r\+a|p\+r/i, assists: /assist|ast|pra|r\+a|p\+a/i, threes: /three|3pm|3-pt/i };
export function banFilter(list, banned, kind) {
  const today = new Date().toISOString().slice(0, 10);
  const B = ((banned && banned.players) || []).filter(b => !b.until || b.until >= today); // rumor entries expire
  const out = [], dropped = [];
  for (const p of list || []) {
    const hit = B.find(b => (!b.noElevate || kind === 'elevated') && normName(b.player) === normName(p.player) && (!b.stats || !b.stats.length || b.stats.some(s => (STAT_RX[s] || new RegExp(s, 'i')).test(p.target || ''))));
    (hit ? dropped : out).push(p);
  }
  return { list: out, dropped };
}

const nyDF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const nyDate = (ms = Date.now()) => nyDF.format(new Date(ms));

// ---------- Claude API ----------
export async function claude({ system, user, model, search = true, maxUses = 6, maxTokens = 6000 }) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error('ANTHROPIC_API_KEY secret is missing');
  let messages = [{ role: 'user', content: user }];
  let tools = search ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses }] : undefined;
  for (let round = 0; round < 6; round++) {
    const body = { model, max_tokens: maxTokens, system, messages }; if (tools) body.tools = tools;
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 || r.status === 529) { await sleep(15000); continue; }
    if (!r.ok) { const m = (j.error && j.error.message) || 'HTTP ' + r.status; if (tools && /web.?search|tool/i.test(m)) { tools = undefined; continue; } throw new Error(m); }
    if (j.stop_reason === 'pause_turn') { messages = [...messages, { role: 'assistant', content: j.content }]; continue; }
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    const srcs = [];
    for (const b of j.content || []) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x.url && srcs.length < 10 && !srcs.some(s => s.url === x.url)) srcs.push({ url: x.url, title: x.title });
    return { text, srcs, usage: j.usage };
  }
  throw new Error('Claude did not finish');
}
export function parseJSON(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('No JSON in reply'); return JSON.parse(t.slice(a, b + 1)); }

// ---------- market candles (Coinbase, with Kraken fallback for 1m) ----------
export async function candles(prod, g, need) {
  let all = []; let end = Date.now(); const pages = Math.ceil(need / 300);
  for (let p = 0; p < pages; p++) {
    const start = end - g * 300 * 1000;
    const j = await getJSON(`https://api.exchange.coinbase.com/products/${prod}-USD/candles?granularity=${g}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`);
    all = all.concat(j.map(r => ({ t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] })));
    end = start; await sleep(150);
  }
  const m = new Map(); for (const b of all) m.set(b.t, b);
  return [...m.values()].sort((a, b) => a.t - b.t);
}

// PLAYER PATTERN (Dec 7, Salim: "follow the player's pattern: due to go up or due to go down"). For a stat (and, for a combo,
// each part of it): 'down' = HOT tag, last game 15%+ above his 10-game average, or his last 3 games all above it (avoid);
// 'up' = BOUNCE-BACK tag or last game 15%+ below his average (take first). lines = a facts player's lines (vals10 newest first).
const DUE_PARTS = { PRA: ['points', 'rebounds', 'assists'], 'pts+reb': ['points', 'rebounds'], 'pts+ast': ['points', 'assists'], 'reb+ast': ['rebounds', 'assists'] };
export function dueOf(lines, stat) { const L = new Map((lines || []).map(l => [l.stat, l])), ln = L.get(stat); if (!ln) return null;
  const v = ln.vals10 || [], a = ln.avg10; const tags = [stat, ...(DUE_PARTS[stat] || [])].map(s => L.get(s) && L.get(s).pattern && L.get(s).pattern.tag).filter(Boolean);
  if (tags.includes('HOT') || (v.length && a && v[0] >= a * 1.15) || (v.length >= 3 && a && v.slice(0, 3).every(x => x > a))) return 'down';
  if (tags.includes('BOUNCE-BACK') || (v.length && a && v[0] <= a * 0.85)) return 'up'; return null; }
