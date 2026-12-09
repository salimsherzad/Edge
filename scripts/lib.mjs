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

// PLAYER RULES (Salim, Dec 9, after the "who sinks our tickets" study: star points/PRA lines and role players whose minutes suddenly
// drop caused most losses). For one game in the facts file:
//  STARS = each team's top 2 scorers (season points average among tonight's listed players). Avoided by default; a star is used
//    on a stat only when he is DUE UP on it (bad last game / BOUNCE-BACK) or VERY CONSISTENT on it (9/10+ at the line, swing <= 25%).
//    Due-down stars are never used.
//  MINUTES: players whose minutes jump around are avoided completely: last-5 average under 28, the last game a minutes drop
//    (under 75% of his usual), or 2+ drops in his last 10 games. Steady middle-of-the-list players are the target.
const ptsAvgOf = fp => { const L = new Map((fp.lines || []).map(l => [l.stat, l])), p = L.get('points');
  if (p) return (p.season && p.season.avg) || p.avg10 || 0; const pra = L.get('PRA'), r = L.get('rebounds'), a = L.get('assists');
  return pra ? Math.max(0, pra.avg10 - (r ? r.avg10 : 0) - (a ? a.avg10 : 0)) : 0; };
export function teamRanks(game) { const by = new Map(), out = new Map();
  for (const fp of (game && game.players) || []) { if (/out|doubtful/i.test(fp.status || '')) continue; const t = fp.teamAbbr || fp.team; (by.get(t) || by.set(t, []).get(t)).push(fp); }
  for (const list of by.values()) list.map(fp => [fp, ptsAvgOf(fp)]).sort((x, y) => y[1] - x[1]).forEach(([fp, a], i) => out.set(fp.player, { rank: i + 1, star: i < 2 && a >= 15, pts: +a.toFixed(1) }));
  return out; }
export function minutesSteady(fp) { if (!fp) return { ok: false, why: 'not on the facts sheet' }; const m5 = fp.min5 || 0;
  if (m5 < 28) return { ok: false, why: `only ${m5} min a night (last 5)` };
  const ms = fp.mins10; if (ms && ms.length >= 5) { const s = [...ms].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)], drops = ms.filter(x => x < 0.75 * med).length;
    if (ms[0] < 0.75 * med) return { ok: false, why: `minutes dropped last game (${ms[0]} vs usual ${med})` };
    if (drops >= 2) return { ok: false, why: `minutes dropped in ${drops} of his last ${ms.length} games` }; return { ok: true }; }
  if ((fp.lines || []).some(l => l.pattern && l.pattern.tag === 'LOW MINUTES')) return { ok: false, why: 'low minutes last game' };
  return { ok: true }; }
export function playerRule(game, player, target) { const fp = ((game && game.players) || []).find(x => x.player === player); if (!fp) return { ok: true };
  const mn = minutesSteady(fp); if (!mn.ok) return { ok: false, why: 'unsteady minutes: ' + mn.why };
  const r = teamRanks(game).get(player); if (!r || !r.star) return { ok: true, rank: r && r.rank };
  const m = String(target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/); if (!m) return { ok: false, why: 'star' }; const stat = m[2].trim();
  const d = dueOf(fp.lines, stat); if (d === 'down') return { ok: false, why: 'star due for a low game' }; if (d === 'up') return { ok: true, star: 'due up', rank: r.rank };
  const ln = (fp.lines || []).find(l => l.stat === stat), v = ln && ln.vals10; if (v && v.length >= 6) { const mean = v.reduce((s, x) => s + x, 0) / v.length;
    const cv = mean ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length) / mean : 1, r10 = v.filter(x => x >= +m[1]).length / v.length;
    if (r10 >= 0.9 && cv <= 0.25) return { ok: true, star: 'consistent', rank: r.rank }; }
  return { ok: false, why: `star (No. ${r.rank} scorer): only taken when due up or very consistent` }; }
