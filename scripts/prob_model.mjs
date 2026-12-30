// PLAYER-PROBABILITY MODEL (Target T1, Salim Dec 11: "a model in code that, for every player in every game, estimates the chance he
// reaches each target FOR THAT SPECIFIC GAME, using everything logical"). Shared by the live engine (scripts/prob_engine.mjs) and the
// walk-forward test (research/nba_prob/walkforward.mjs), so the robot runs exactly what was tested.
//
// How it works, in plain words:
//  1. For every player it builds, from games BEFORE tonight only: expected minutes, his per-minute production (recent games count
//     more), the opponent's defense vs his position, how fast both teams play, home/away, back-to-back, rest, blowout risk (how far
//     apart the two teams are), teammates out tonight compared with his recent games, his last-3 form, minutes trend, and how he did
//     vs this opponent earlier this season.
//  2. A regression (Poisson, fitted on all earlier games) turns those into ONE expected number per stat for tonight.
//  3. A count distribution around that number (negative binomial, spread fitted on earlier games) gives the chance of every line,
//     then a final correction (fitted on earlier games) makes "80%" mean 80%.
// No data from the game being predicted (or later) is ever used. Free ESPN box scores from the tracker, no key.
export const STAT = { pts: r => r.pts, reb: r => r.reb, ast: r => r.ast, tpm: r => r.tpm, pra: r => r.pts + r.reb + r.ast };
export const KEYS = Object.keys(STAT);
export const LINES = { pts: [5, 8, 10, 12, 15, 18, 20, 25, 30, 35], reb: [2, 3, 4, 5, 6, 8, 10, 12, 14], ast: [2, 3, 4, 5, 6, 8, 10], tpm: [1, 2, 3, 4, 5], pra: [10, 15, 20, 25, 30, 35, 40, 45, 50] };
export const NAMES = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes', pra: 'pts+reb+ast' };
export const FEATS = ['base', 'his level', 'opponent defense vs his position', 'game pace', 'home', 'back-to-back', 'blowout risk', 'teammates out', 'teammates out at his position', 'last-3 form', 'minutes trend', 'starter', 'long rest', 'vs this team (last 5 meetings)'];
export const pg = p => /C/.test(p || '') ? 'C' : /F/.test(p || '') ? 'F' : 'G';
const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Switches the walk-forward test can flip (research/nba_prob/history_test.mjs). The values here are the ones that passed the test.
// vsN: "vs this team" looks at his last N meetings (any season, any team he was on; Salim's head-to-head spec = 5). vsFull: meetings needed
// for full weight. defKeep: how much of last season's "defense vs position" record a team keeps when a new season starts.
// iso: step-by-step final correction (see recal). ON since Dec 12: "90%+" lines said 95.0% and hit 93.4%; with it 94.4% -> 94.2%
// (research/nba_prob/short_test.mjs, 219 days, closer in all 6 periods).
// short: minutes mix, tested Dec 12 and left OFF (false): the plain count curve treats his minutes as known; 'cut' adds cut-short
// nights (under shortCut of his expected minutes), 'full' averages over 8 typical "share of his minutes" nights. Alone it moved the
// top end only from 95.0 -> 93.4 to 94.5 -> 93.5, and with iso on it adds almost nothing. (If it is ever switched on, the engine and
// ticket ledgers must also store each player's expected minutes and M.short, and call pLine.)
// x: extra inputs, each one switchable so research/nba_prob/inputs_test.mjs can test it alone against the model without it (same days, same
// legs, 6 periods). Only the ones that lowered the error in every period are ON here (XTRA lists all of them, in a fixed order):
//   layoff = team games he just missed (back from injury: fewer minutes) | oppOut = the opponent's regulars out tonight vs its last 5 games |
//   blowSt = blowout risk for a starter (starters sit early) | fav = how big a favorite his team is (stand-in for the team total) |
//   last1 = his last game vs his level (due-down / bounce-back) | early = hot/cold last 3 in the first 10 games of a season.
//   Dec 14, from the sportsbook's real lines for the game (data/sports/tracker/odds.json, scripts/game_odds.mjs; when a game has no line the
//   model's own stand-in is used): tot = his team's expected points (game total / 2, moved by half the spread) vs the league's usual |
//   spr = the real spread as blowout risk | sprSt = the real spread for a starter (starters sit early in a blowout).
//   Dec 17, Salim's Dec 16 pattern rules ("his normal day, NOT an average carried by a few big nights"; "low 2+ games in a row is a warning";
//   "skip boom-or-bust players"), all from his last 10 games: med = his middle game vs his level | floor = his 2nd-lowest game vs his level |
//   run2 = his last TWO games both above (or both below) his level | jumpy = how much his minutes jump around |
//   boom = how wide HIS OWN results are spread compared with a usual player at his level. boom is a SPREAD input (SPREADX): it does not
//   move his expected number, it makes his curve wider or narrower (see kOf), so a boom-or-bust player's "90%" is not a steady player's "90%".
//   Dec 24, "back from time out" (layoff was the one real lead: better in 5 of 6 periods, about -18% PRA after 6+ missed games). Both fixed
//   before the first run: lay3 = a plain yes / no, "he just missed 3 or more team games" (one step, like a minutes limit, instead of layoff's
//   slope from 1 to 6 games) | back = his 2nd (1) or 3rd (0.5) game after missing 3+ team games (layoff only sees the FIRST game back;
//   minutes limits often last a few games). Each past game keeps how many team games he had missed before it (row._lay, set in ingest).
//   Dec 27, the model's weak spot (playoffs + the first two weeks of a season: lines it called 80-90% hit 81-84%). Both fixed before the first
//   run (research/nba_prob/third_season_test.mjs): po = a PLAYOFF game for a bench player (how much of his last 5 he did NOT start; coaches
//   shorten the bench in the playoffs) | ss = season start, plain level (1 at his team's first game of a season, 0 from its 10th; 'early' above
//   is about hot / cold form, this one is "everyone is a bit under his old level in the first games").
//   Dec 29, HIS OWN record with / without the teammates who are out tonight (the model's 'teammates out' reads only how many minutes are
//   missing, the same for everyone; Outlier-style "with / without" is per player). Fixed before the first run: wo = for every regular
//   teammate q of his team (State.regulars), [q out tonight (1 / 0) - share of HIS last 5 games for this team that q missed] x his own
//   with / without read for q = log((average without q + 1) / (average with q + 1)) x n / (n + 5), n = his games without q; only his last
//   40 games for this team since q joined it, and only when he has 5+ games with q and 2+ without (else 0). Summed over q, held to -1..+1.
//   So a teammate who has been out all week adds nothing (his level already has it) and a teammate who is BACK tonight counts the other way.
//   Dec 30, ROLE and SCHEDULE (the open idea "role just changed": players who started 1-4 of their last 5 did 83-92% of expected in the weak
//   spots). All three fixed before the first run, do NOT tune (a new number = a new id):
//   mix = in-between role: 1 - |2 x (share of his last 5 games he started) - 1| -> 0 when he started all or none, 0.4 for 1 or 4, 0.8 for 2 or 3
//   (his minutes level is partly from fill-in starts that may not come tonight) |
//   rc = role JUST changed: (he started his last game 1 / 0) - (share started of the up to 9 games before it) -> +1 a bench player who just
//   started, -1 a starter who just came off the bench, 0 = no change (the 'starter' input above is the level, this is the fresh change) |
//   g4 = crowded schedule: his team's games in the 3 days before tonight / 2, at most 1 (0.5 = one game, 1 = tonight is the 3rd game in 4 nights;
//   the model only knew "played yesterday" and "3+ days rest").
//   Dec 30 (2nd), SHOT ATTEMPTS (new data: fg / fga / tpa / fta on every box-score row, scripts/shots_lib.mjs). Until now the model saw only
//   what fell, not how many he tried. Both fixed before the first run, do NOT tune (a new number = a new id); State.shotOf:
//   shot = SHOOTING LUCK in his last 10 games: log((points he scored + 1) / (points his shots would give at HIS OWN usual accuracy + 1)), a game.
//   Usual accuracy = all his earlier games, 2-pointers / threes / free throws apart, each pulled toward the league's with 100 / 200 / 50
//   tries. Needs 5+ of the 10 games with shot data. Threes: the same with threes made (+0.5). PRA: points swapped for the expected points.
//   Rebounds / assists: 0 (not about shooting). + = more fell than usual (the idea: that fades), - = fewer.
//   vol = SHOT VOLUME: log((tries a minute in his last 5 x tonight's minutes + 1) / (his usual tries a minute x minutes + 1)); usual = all
//   earlier games, newer ones count more (0.93 a game, like his level), pulled toward the league's with 60 minutes. Needs 3+ of the 5 games.
//   Threes: tries from three (+0.5). + = he is shooting more than his level says (a bigger role), - = less. Both held to -1..+1.
export const XTRA = ['layoff', 'oppOut', 'blowSt', 'fav', 'last1', 'early', 'tot', 'spr', 'sprSt', 'med', 'floor', 'run2', 'jumpy', 'boom', 'lay3', 'back', 'po', 'ss', 'wo', 'mix', 'rc', 'g4', 'shot', 'vol'];
export const SPREADX = ['boom'];
export const XNAME = { layoff: 'games he just missed', oppOut: 'opponent players out', blowSt: 'blowout risk for a starter', fav: 'his team is the favorite', last1: 'last game vs his level', early: 'early-season form', tot: 'his team\'s expected points (real game total + spread)', spr: 'real spread (blowout risk)', sprSt: 'real spread for a starter', med: 'his middle game (not his average)', floor: 'his low nights', run2: 'two games in a row above / below his level', jumpy: 'minutes that jump around', boom: 'boom-or-bust: how wide his own results are', lay3: 'he just missed 3+ games (yes / no)', back: '2nd / 3rd game back after missing 3+ games', po: 'playoff game for a bench player', ss: 'first games of a season', wo: 'his own record with / without the teammates out tonight', mix: 'in-between role (started some of his last 5)', rc: 'role just changed (bench to starter or back)', g4: 'crowded schedule (games in the last 3 days)', shot: 'shooting luck: more or fewer shots fell than his usual (last 10)', vol: 'shot volume: taking more or fewer shots than his level (last 5)' };
export const OPT = { vsN: 5, vsFull: 2, defKeep: 0.3, short: false, shortCut: 0.5, iso: true, x: {} };
export const xOn = () => XTRA.filter(n => OPT.x[n] && !SPREADX.includes(n)); // inputs that move his expected number (one column each, in XTRA order)
export const xAll = () => XTRA.filter(n => OPT.x[n]);

// ---------- rolling state: everything known BEFORE a given day ----------
export class State {
  constructor() { this.P = new Map(); this.T = new Map(); this.def = new Map(); this.lg = new Map(); this.lgTot = { s: 0, n: 0 }; this.onTeam = new Map(); this.pl = new Map(); this.sh = { m2: 0, a2: 0, m3: 0, a3: 0, fm: 0, fa: 0, fga: 0, min: 0 }; }
  games(p) { return this.P.get(p) || []; }
  expMin(p) { const g = this.games(p); let s = 0, w = 0; for (let i = g.length - 1, k = 0; i >= 0 && k < 10; i--, k++) { const ww = 0.85 ** k; s += ww * g[i].min; w += ww; } return w ? s / w : 0; }
  rate(p, k, pos) { const g = this.games(p), f = STAT[k]; let s = 0, m = 0; for (let i = g.length - 1, j = 0; i >= 0; i--, j++) { const w = 0.93 ** j; s += w * f(g[i]); m += w * g[i].min; }
    const L = this.lg.get(pos + '|' + k); const lr = L && L.m ? L.s / L.m : 0; return (s + lr * 60) / (m + 60); }
  defF(opp, pos, k) { const L = this.lg.get(pos + '|' + k), D = this.def.get(opp + '|' + pos + '|' + k); if (!L || !L.m) return 1; const lr = L.s / L.m; if (!lr) return 1; const s = D ? D.s : 0, m = D ? D.m : 0; return ((s + lr * 1500) / (m + 1500)) / lr; }
  // a new season starts (60+ days without games): team records start again (pace, strength, who the regulars are), defense vs
  // position keeps only a small part of last season; every player's own history stays (level, minutes, games vs each opponent).
  newSeason(d) { this.ss = d; this.T = new Map(); for (const v of this.def.values()) { v.s *= OPT.defKeep; v.m *= OPT.defKeep; } }
  team(t) { return this.T.get(t) || []; }
  pace(t) { const g = this.team(t); const lt = this.lgTot.n ? this.lgTot.s / this.lgTot.n : 225; const s = g.reduce((a, x) => a + x.tot, 0); return ((s + lt * 6) / (g.length + 6)) / lt; }
  rating(t) { const g = this.team(t); return g.reduce((a, x) => a + x.mg, 0) / (g.length + 6); }
  // regulars: players whose latest game was for this team within its last 5 games and who normally play 18+ minutes
  regulars(t) { const g = this.team(t); if (!g.length) return []; const cut = g[Math.max(0, g.length - 5)].d; const out = [];
    for (const [p, last] of (this.onTeam.get(t) || new Map())) { if (last.d < cut) continue; const all = this.games(p); if (all[all.length - 1].tm !== t) continue; const em = this.expMin(p); if (em >= 18) out.push({ p, em, pos: pg(last.pos) }); } return out; }
  // minutes of regulars missing tonight: total and by position group. isOut(name) says who is not playing.
  missing(t, isOut) { const m = { all: 0, G: 0, F: 0, C: 0, names: [] }; for (const r of this.regulars(t)) if (isOut(r.p)) { m.all += r.em; m[r.pos] += r.em; m.names.push(r.p); } return m; }
  // 'wo' input (see XTRA notes): { stat: number }. missNames = regulars out tonight. Only games before today are in the state.
  woOf(p, tm, missNames) { const out = Object.fromEntries(KEYS.map(k => [k, 0])), g = this.games(p), mine = g.filter(x => x.tm === tm).slice(-40), l5 = g.slice(-5).filter(x => x.tm === tm); if (mine.length < 7) return out;
    for (const r of this.regulars(tm)) { const q = r.p; if (q === p) continue; const fq = this.games(q).find(x => x.tm === tm); if (!fq) continue; const inG = x => { const s = this.pl.get(x.g + '|' + tm); return !!(s && s.has(q)); };
      const use = mine.filter(x => x.d >= fq.d), wi = use.filter(inG), wt = use.filter(x => !inG(x)); if (wi.length < 5 || wt.length < 2) continue;
      const l5q = l5.filter(x => x.d >= fq.d), w = (missNames.includes(q) ? 1 : 0) - (l5q.length ? l5q.filter(x => !inG(x)).length / l5q.length : 0); if (!w) continue;
      for (const k of KEYS) { const f = STAT[k], av = a => a.reduce((s, x) => s + f(x), 0) / a.length; out[k] += w * wt.length / (wt.length + 5) * Math.log((av(wt) + 1) / (av(wi) + 1)); } }
    for (const k of KEYS) out[k] = clamp(out[k], -1, 1); return out; }
  // 'shot' and 'vol' inputs (see XTRA notes): { pts, tpm, pra (shooting luck), vol, vol3 (shot volume) }. g = his earlier games, em = expected minutes.
  shotOf(g, em) { const z = { pts: 0, tpm: 0, pra: 0, vol: 0, vol3: 0 }, L = this.sh; if (!L.a2 || !L.a3 || !L.fa || !L.min) return z;
    let m2 = 0, a2 = 0, m3 = 0, a3 = 0, fm = 0, fa = 0, wA = 0, w3 = 0, wM = 0;
    for (let i = g.length - 1, j = 0; i >= 0; i--, j++) { const r = g[i]; if (r.fga == null) continue; a2 += r.fga - r.tpa; m2 += r.fg - r.tpm; a3 += r.tpa; m3 += r.tpm; fa += r.fta; fm += r.pts - 2 * r.fg - r.tpm; const w = 0.93 ** j; wA += w * r.fga; w3 += w * r.tpa; wM += w * r.min; }
    const p2 = (m2 + L.m2 / L.a2 * 100) / (a2 + 100), p3 = (m3 + L.m3 / L.a3 * 200) / (a3 + 200), pf = (fm + L.fm / L.fa * 50) / (fa + 50);
    const t = g.slice(-10).filter(r => r.fga != null); if (t.length >= 5) { const n = t.length; let aP = 0, xP = 0, aT = 0, xT = 0, oth = 0; for (const r of t) { aP += r.pts; xP += 2 * p2 * (r.fga - r.tpa) + 3 * p3 * r.tpa + pf * r.fta; aT += r.tpm; xT += p3 * r.tpa; oth += r.reb + r.ast; }
      z.pts = clamp(Math.log((aP / n + 1) / (xP / n + 1)), -1, 1); z.tpm = clamp(Math.log((aT / n + 0.5) / (xT / n + 0.5)), -1, 1); z.pra = clamp(Math.log(((aP + oth) / n + 1) / ((xP + oth) / n + 1)), -1, 1); }
    const f = g.slice(-5).filter(r => r.fga != null), mn = f.reduce((a, r) => a + r.min, 0); if (f.length >= 3 && mn > 0 && wM > 0) { const uA = (wA + L.fga / L.min * 60) / (wM + 60), u3 = (w3 + L.a3 / L.min * 60) / (wM + 60);
      z.vol = clamp(Math.log((f.reduce((a, r) => a + r.fga, 0) / mn * em + 1) / (uA * em + 1)), -1, 1); z.vol3 = clamp(Math.log((f.reduce((a, r) => a + r.tpa, 0) / mn * em + 0.5) / (u3 * em + 0.5)), -1, 1); }
    return z; }
  // features for one player in one game. Returns null when there is not enough history (5+ games, 10+ expected minutes).
  features(p, tm, opp, home, day, miss, posNow, oppMiss, ln, po) { const g = this.games(p); if (g.length < 5) return null; const em = this.expMin(p); if (em < 10) return null;
    const last = g[g.length - 1], pos = pg(posNow || last.pos), l3 = g.slice(-3), l5 = g.slice(-5);
    const tg = this.team(tm), b2b = tg.length && tg[tg.length - 1].d === dayBefore(day) ? 1 : 0, rest = tg.length ? daysBetween(tg[tg.length - 1].d, day) : 3;
    const expMg = this.rating(tm) - this.rating(opp) + (home ? 2.5 : -2.5);
    const pm = l5.reduce((a, x) => a + (x._miss || 0), 0) / l5.length, pmp = l5.reduce((a, x) => a + (x._missPos || 0), 0) / l5.length;
    const vs = g.filter(x => x.opp === opp).slice(-OPT.vsN), pace = Math.log(this.pace(tm) * this.pace(opp));
    const missed = last.tm === tm ? tg.filter(x => x.d > last.d).length : 0; // team games he just missed (0 = played the last one)
    const back = (last._lay || 0) >= 3 ? 1 : (g[g.length - 2]._lay || 0) >= 3 ? 0.5 : 0; // 2nd / 3rd game after missing 3+ team games
    const common = { em, pos, b2b, rest, expMg, missed, back, missNames: miss.names, l10: g.slice(-10).filter(x => !this.ss || x.d >= this.ss) }; const X = {}, base = {};
    // his own last 10 games per stat: [average, spread (variance)] -> read only by the boom input (kOf)
    const t10 = g.slice(-10), dv = {}; for (const k of KEYS) { const v = t10.map(STAT[k]), m = v.reduce((a, x) => a + x, 0) / v.length; dv[k] = [+m.toFixed(3), +(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)).toFixed(3)]; }
    for (const k of KEYS) { const f = STAT[k], mb = em * this.rate(p, k, pos); base[k] = mb;
      X[k] = [1, Math.log(mb + 0.25), Math.log(this.defF(opp, pos, k)), pace, home ? 1 : 0, b2b, Math.abs(expMg) / 10,
        clamp((miss.all - pm) / 48, -1.5, 1.5), clamp((miss[pos] - pmp) / 48, -1.5, 1.5),
        Math.log((l3.reduce((a, x) => a + f(x), 0) / l3.length + 1) / (mb + 1)), clamp((l3.reduce((a, x) => a + x.min, 0) / l3.length - em) / Math.max(em, 10), -1, 1),
        l5.filter(x => x.st).length / l5.length, rest >= 3 ? 1 : 0,
        vs.length ? Math.min(vs.length, OPT.vsFull) / OPT.vsFull * Math.log((vs.reduce((a, x) => a + f(x), 0) / vs.length + 1) / (mb + 1)) : 0]; }
    // extra inputs (OPT.x), appended in XTRA order
    const on = xOn(); if (on.length) { const stSh = l5.filter(x => x.st).length / l5.length, og = this.team(opp).slice(-5), om = og.length ? og.reduce((a, x) => a + (x.miss || 0), 0) / og.length : 0;
      const tgS = this.ss ? tg.length : 99, wo = on.includes('wo') ? this.woOf(p, tm, miss.names || []) : null, sh = on.includes('shot') || on.includes('vol') ? this.shotOf(g, em) : null;
      // real lines for this game: ln = { sp: his team's spread (minus = favorite), ou: game total }; without a line, the stand-in from team records
      const lt = this.lgTot.n ? this.lgTot.s / this.lgTot.n : 225, hasLn = ln && ln.ou > 0, sp = hasLn ? ln.sp : -expMg, ou = hasLn ? ln.ou : lt * this.pace(tm) * this.pace(opp);
      const xTot = clamp(Math.log(Math.max(lt / 4, ou / 2 - sp / 2) / (lt / 2)), -0.4, 0.4), xSpr = Math.min(Math.abs(sp), 25) / 10;
      const mn10 = t10.map(x => x.min), mAv = mn10.reduce((a, x) => a + x, 0) / mn10.length, xJump = clamp(Math.sqrt(mn10.reduce((a, x) => a + (x - mAv) ** 2, 0) / (mn10.length - 1)) / Math.max(em, 10), 0, 1);
      const pv = g.slice(-10, -1), xMix = 1 - Math.abs(2 * stSh - 1), xRc = (last.st ? 1 : 0) - pv.filter(x => x.st).length / pv.length, xG4 = Math.min(2, tg.filter(x => { const n = daysBetween(x.d, day); return n >= 1 && n <= 3; }).length) / 2;
      for (const k of KEYS) { const f = STAT[k], mb = base[k], sv = t10.map(f).sort((a, b) => a - b), rel = v => Math.log((v + 1) / (mb + 1)), ra = rel(f(last)), rb = rel(f(g[g.length - 2]));
        for (const n of on) X[k].push(
        n === 'med' ? rel((sv[Math.floor((sv.length - 1) / 2)] + sv[Math.ceil((sv.length - 1) / 2)]) / 2) : n === 'floor' ? rel(sv[1]) : n === 'run2' ? (ra < 0 && rb < 0 ? Math.max(ra, rb) : ra > 0 && rb > 0 ? Math.min(ra, rb) : 0) : n === 'jumpy' ? xJump :
        n === 'shot' ? (k === 'pts' ? sh.pts : k === 'tpm' ? sh.tpm : k === 'pra' ? sh.pra : 0) : n === 'vol' ? (k === 'tpm' ? sh.vol3 : sh.vol) : n === 'mix' ? xMix : n === 'rc' ? xRc : n === 'g4' ? xG4 : n === 'wo' ? wo[k] : n === 'po' ? (po ? 1 - stSh : 0) : n === 'ss' ? Math.max(0, 1 - tgS / 10) : n === 'lay3' ? (missed >= 3 ? 1 : 0) : n === 'back' ? back : n === 'tot' ? xTot : n === 'spr' ? xSpr : n === 'sprSt' ? xSpr * stSh : n === 'layoff' ? Math.min(missed, 6) / 6 : n === 'oppOut' ? clamp(((oppMiss ? oppMiss.all : om) - om) / 48, -1.5, 1.5) : n === 'blowSt' ? Math.abs(expMg) / 10 * stSh : n === 'fav' ? clamp(expMg / 10, -2.5, 2.5)
        : n === 'last1' ? Math.log((f(last) + 1) / (mb + 1)) : Math.max(0, 1 - tgS / 10) * Math.log((l3.reduce((a, x) => a + f(x), 0) / l3.length + 1) / (mb + 1))); } }
    return { X, base, dv, ...common }; }
  // add one finished day (all rows of that date, DNP rows included). Call AFTER features for that day were taken.
  ingest(rows) { const byG = new Map(); for (const r of rows) { if (!byG.has(r.g)) byG.set(r.g, []); byG.get(r.g).push(r); }
    for (const [, gr] of byG) { const teams = [...new Set(gr.map(r => r.tm))]; const pts = {}; for (const t of teams) pts[t] = gr.filter(r => r.tm === t && !r.dnp).reduce((a, r) => a + (r.pts || 0), 0);
      const tot = teams.reduce((a, t) => a + pts[t], 0); const missT = {};
      for (const t of teams) { const played = new Set(gr.filter(r => r.tm === t && !r.dnp && r.min > 0).map(r => r.p)); missT[t] = this.missing(t, n => !played.has(n)); this.pl.set(gr[0].g + '|' + t, played); }
      for (const r of gr) { if (r.dnp || !(r.min > 0)) continue; const P = pg(r.pos); r._miss = missT[r.tm].all; r._missPos = missT[r.tm][P];
        { const pl = this.P.get(r.p), lp = pl && pl[pl.length - 1]; r._lay = lp && lp.tm === r.tm ? this.team(r.tm).filter(x => x.d > lp.d).length : 0; } // team games he had missed before this game (same count as 'missed' in features)
        if (r.fga != null) { const L = this.sh; L.a2 += r.fga - r.tpa; L.m2 += r.fg - r.tpm; L.a3 += r.tpa; L.m3 += r.tpm; L.fa += r.fta; L.fm += r.pts - 2 * r.fg - r.tpm; L.fga += r.fga; L.min += r.min; }
        if (!this.P.has(r.p)) this.P.set(r.p, []); this.P.get(r.p).push(r); if (!this.onTeam.has(r.tm)) this.onTeam.set(r.tm, new Map()); this.onTeam.get(r.tm).set(r.p, r);
        for (const k of KEYS) { const v = STAT[k](r); const a = this.lg.get(P + '|' + k) || { s: 0, m: 0 }; a.s += v; a.m += r.min; this.lg.set(P + '|' + k, a); const key = r.opp + '|' + P + '|' + k; const b = this.def.get(key) || { s: 0, m: 0 }; b.s += v; b.m += r.min; this.def.set(key, b); } }
      for (const t of teams) { const any = gr.find(r => r.tm === t); if (!this.T.has(t)) this.T.set(t, []); this.T.get(t).push({ d: any.d, g: any.g, opp: any.opp, mg: any.mg, tot, miss: missT[t].all }); }
      if (teams.length === 2) { this.lgTot.s += tot; this.lgTot.n++; } } }
}

// ---------- walk through the season once: features for every player-game, using only earlier days ----------
// Returns { samples, state }. Each sample: { d, p, tm, opp, pos, X{stat:[...]}, y{stat}, base{stat}, l10 (this season only, like the board rule) }.
// "Teammates out" in past games = who actually did not play (in the live engine it is the injury report).
// odds (optional) = { gameId: [home spread, game total] } from data/sports/tracker/odds.json, only read by the tot / spr / sprSt inputs.
export function buildSamples(rows, odds) { const days = [...new Set(rows.map(r => r.d))].sort(); const byDay = new Map(); for (const r of rows) { if (!byDay.has(r.d)) byDay.set(r.d, []); byDay.get(r.d).push(r); }
  const S = new State(), samples = []; let prev = null;
  for (const d of days) { if (prev && daysBetween(prev, d) > 60) S.newSeason(d); prev = d; const dr = byDay.get(d); const byG = new Map(); for (const r of dr) { if (!byG.has(r.g)) byG.set(r.g, []); byG.get(r.g).push(r); }
    for (const [, gr] of byG) { const miss = {}; for (const t of new Set(gr.map(r => r.tm))) { const played = new Set(gr.filter(r => r.tm === t && !r.dnp && r.min > 0).map(r => r.p)); miss[t] = S.missing(t, n => !played.has(n)); }
      for (const r of gr) { if (r.dnp || !(r.min > 0)) continue; const o = odds && odds[r.g], f = S.features(r.p, r.tm, r.opp, r.ha === 'H', d, miss[r.tm], r.pos, miss[r.opp], o ? { sp: r.ha === 'H' ? o[0] : -o[0], ou: o[1] } : null, r.po); if (!f) continue;
        const y = {}; for (const k of KEYS) y[k] = STAT[k](r); samples.push({ d, p: r.p, tm: r.tm, opp: r.opp, min: r.min, y, ...f }); } }
    S.ingest(dr); }
  return { samples, state: S }; }

// ---------- fitting ----------
function solve(A, b) { const n = b.length; A = A.map(r => r.slice()); b = b.slice();
  for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; const d = A[i][i] || 1e-12;
    for (let j = i + 1; j < n; j++) { const f = A[j][i] / d; if (!f) continue; for (let c = i; c < n; c++) A[j][c] -= f * A[i][c]; b[j] -= f * b[i]; } }
  const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / (A[i][i] || 1e-12); } return x; }
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export const mean = (beta, x) => Math.exp(clamp(dot(beta, x), -4, 5));
export function poisson(X, y, ridge = 2) { const n = X[0].length; let beta = new Array(n).fill(0); beta[1] = 1;
  for (let it = 0; it < 25; it++) { const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
    for (let i = 0; i < X.length; i++) { const x = X[i], eta = clamp(dot(beta, x), -4, 5), mu = Math.exp(eta), z = eta + (y[i] - mu) / mu; for (let a = 0; a < n; a++) { const wa = mu * x[a]; b[a] += wa * z; for (let c = a; c < n; c++) A[a][c] += wa * x[c]; } }
    for (let a = 0; a < n; a++) { for (let c = 0; c < a; c++) A[a][c] = A[c][a]; if (a > 1) A[a][a] += ridge; }
    const nb = solve(A, b); const ch = Math.max(...nb.map((v, i) => Math.abs(v - beta[i]))); beta = nb; if (ch < 1e-6) break; }
  return beta; }
// negative binomial: chance of each count 0..max for mean mu and spread k (k large = Poisson)
export function pmf(mu, k, max) { const out = new Array(max + 1); const q = mu / (k + mu); let p = Math.exp(k * Math.log(k / (k + mu))); for (let y = 0; y <= max; y++) { out[y] = p; p = p * (y + k) / (y + 1) * q; } return out; }
export function chance(mu, k, line) { const pr = pmf(mu, k, Math.max(0, line - 1)); let c = 0; for (let y = 0; y < line; y++) c += pr[y]; return clamp(1 - c, 0, 1); }
// spread: how wide the curve is around the expected number. Measured on the season: the variance grows about in line with the
// expected number (points: about 3x it for a 20-point scorer, 4x for a 6-point one), so k = c * mu^e (c and e fitted on earlier games).
// boom input (K.g, fitted on earlier games; 0 or missing = off): dv = [his last-10 average, his last-10 variance] for this stat. His own
// variance is compared with what the usual curve expects at that average (zOf, 0 = a usual player after taking off the league's middle
// value K.zb); a wider-than-usual player gets a wider curve (smaller k), a steady one a narrower curve. Without dv the usual curve is used.
const kBase = (K, mu) => Math.max(0.5, K.c * Math.pow(Math.max(mu, 0.2), K.e));
export const zRaw = (K, dv) => Math.log((dv[1] + 1) / (dv[0] + dv[0] * dv[0] / kBase(K, dv[0]) + 1));
export const kOf = (K, mu, dv) => K.g && dv ? Math.max(0.5, kBase(K, mu) * Math.exp(-K.g * clamp(zRaw(K, dv) - K.zb, -1.5, 1.5))) : kBase(K, mu);
// minutes mix: S = one list per minutes group (under 18 / 18-26 / 26+ expected minutes) of [weight, share of his expected minutes].
// 'cut' = normal night + 3 typical cut-short nights (under shortCut of his minutes); 'full' = 8 equally likely nights from the whole
// spread of "minutes played / minutes expected" seen in earlier games (so a 60%-minutes night has its real weight too).
const EMB = [18, 26], NAT = 8;
const sGroup = em => em < EMB[0] ? 0 : em < EMB[1] ? 1 : 2;
function fitShort(samples) { const R = [[], [], []]; for (const x of samples) R[sGroup(x.em)].push(x.min / x.em); if (samples.length < 1500) return null; const all = [].concat(...R).sort((a, b) => a - b);
  const qs = (a, lo, hi, n) => Array.from({ length: n }, (_, j) => a[Math.min(hi - 1, lo + Math.floor((j + 0.5) / n * (hi - lo)))]);
  if (OPT.short === 'cut') { const cutAll = all.filter(r => r < OPT.shortCut); if (cutAll.length < 60) return null; const base = cutAll.length / all.length, r3 = qs(cutAll, 0, cutAll.length, 3);
    return R.map(a => { const e = (a.filter(r => r < OPT.shortCut).length + 40 * base) / (a.length + 40); return [[1 - e, 1], ...r3.map(r => [e / 3, r])]; }); }
  return R.map(a => { const v = (a.length >= 400 ? a : all).slice().sort((x, y) => x - y); return qs(v, 0, v.length, NAT).map(r => [1 / NAT, Math.max(r, 0.03)]); }); }
const atoms = (S, em, mu) => { const A = S[sGroup(em)]; let m = 0; for (const [w, r] of A) m += w * r; return [A, mu / m]; };
// chance of reaching a line with the minutes mix (S null = plain curve). mu stays his overall expected number.
export function chanceS(mu, K, line, S, em, dv) { if (!S) return chance(mu, kOf(K, mu, dv), line); const [A, mn] = atoms(S, em, mu); let p = 0; for (const [w, r] of A) p += w * chance(mn * r, kOf(K, mn * r), line); return clamp(p, 0, 1); }
function likeS(mu, K, y, S, em, dv) { if (!S) return pmf(mu, kOf(K, mu, dv), y)[y]; const [A, mn] = atoms(S, em, mu); let p = 0; for (const [w, r] of A) p += w * pmf(mn * r, kOf(K, mn * r), y)[y]; return p; }
const CG = [0.04, 0.07, 0.1, 0.15, 0.25, 0.4, 0.6, 0.9, 1.3, 2, 3, 4.5, 7, 10, 15, 25, 40], EG = [0, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
export function fitK(mus, ys, S, ems) { let best = { c: 4, e: 0 }, bl = -Infinity; for (const e of EG) for (const c of CG) { let ll = 0; for (let i = 0; i < mus.length; i++) { ll += Math.log(Math.max(likeS(mus[i], { c, e }, ys[i], S, ems[i]), 1e-300)); } if (ll > bl) { bl = ll; best = { c, e }; } } return best; }
// boom: with c and e fixed, the strength g is picked the same way (best fit on earlier games; 0 = no effect is one of the choices)
const GG = [0, 0.1, 0.2, 0.3, 0.4, 0.55, 0.7, 0.85, 1];
function fitBoom(K, mus, ys, dvs) { let zb = 0; for (const d of dvs) zb += zRaw(K, d); zb /= dvs.length || 1; let best = 0, bl = -Infinity;
  for (const g of GG) { const Kg = { ...K, g, zb }; let ll = 0; for (let i = 0; i < mus.length; i++) ll += Math.log(Math.max(pmf(mus[i], kOf(Kg, mus[i], dvs[i]), ys[i])[ys[i]], 1e-300)); if (ll > bl) { bl = ll; best = g; } }
  return { ...K, g: best, zb: +zb.toFixed(4) }; }
// recalibration per stat: p' = sigmoid(a + b * logit(p)), fitted on the same earlier games (the count curve alone is a bit too wide
// for points and PRA: "85%" legs really hit about 90%). Lines far from his level (under 0.35x or over 1.9x) are left out of the fit.
const logit = p => Math.log(clamp(p, 1e-4, 1 - 1e-4) / (1 - clamp(p, 1e-4, 1 - 1e-4))), sig = z => 1 / (1 + Math.exp(-z));
export function platt(ps, ys) { let a = 0, b = 1; const z = ps.map(logit);
  for (let it = 0; it < 30; it++) { let ga = 0, gb = 0, haa = 1e-6, hab = 0, hbb = 1e-6; for (let i = 0; i < z.length; i++) { const q = sig(a + b * z[i]), e = q - ys[i], w = q * (1 - q); ga += e; gb += e * z[i]; haa += w; hab += w * z[i]; hbb += w * z[i] * z[i]; }
    const det = haa * hbb - hab * hab; if (!det) break; const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det; a -= da; b -= db; if (Math.abs(da) + Math.abs(db) < 1e-7) break; }
  return [a, b]; }
// final step (OPT.iso): the two-number correction above cannot bend the top end on its own (said 95% -> hit 94% even on the games
// it was fitted on), so a step-by-step correction follows: earlier legs are grouped by the chance the model gave (finer groups at
// both ends), each group's real hit rate is read off, kept in rising order, and joined by straight lines.
const IB = [0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.925, 0.95, 0.975, 0.99, 1.001];
export function fitIso(ps, ys) { const B = IB.slice(1).map(() => [0, 0, 0]); for (let i = 0; i < ps.length; i++) { let j = 0; while (ps[i] >= IB[j + 1]) j++; B[j][0]++; B[j][1] += ps[i]; B[j][2] += ys[i]; }
  let pts = B.filter(b => b[0] >= 300).map(b => ({ n: b[0], x: b[1] / b[0], y: b[2] / b[0] })); if (pts.length < 5) return null;
  for (let i = 0; i < pts.length - 1;) { if (pts[i].y > pts[i + 1].y) { const a = pts[i], b = pts[i + 1], n = a.n + b.n; pts.splice(i, 2, { n, x: (a.x * a.n + b.x * b.n) / n, y: (a.y * a.n + b.y * b.n) / n }); if (i) i--; } else i++; }
  return [pts.map(p => +p.x.toFixed(5)), pts.map(p => +clamp(p.y, 1e-4, 1 - 1e-4).toFixed(5))]; }
function iso(xs, ys, p) { const n = xs.length; if (p <= xs[0]) return p * ys[0] / xs[0]; if (p >= xs[n - 1]) return 1 - (1 - p) * (1 - ys[n - 1]) / (1 - xs[n - 1]); let j = 1; while (xs[j] < p) j++; return ys[j - 1] + (ys[j] - ys[j - 1]) * (p - xs[j - 1]) / ((xs[j] - xs[j - 1]) || 1e-9); }
export const recal = (c, p) => { if (!c) return p; const q = sig(c[0] + c[1] * logit(p)); return c.length > 2 ? iso(c[2], c[3], q) : q; };
// fit on a list of samples (all earlier than whatever will be predicted). Returns { beta{stat}, k{stat}, cal{stat}, n }.
export function fit(samples) { const M = { beta: {}, k: {}, cal: {}, n: samples.length, short: OPT.short ? fitShort(samples) : null }; const ems = samples.map(x => x.em);
  for (const s of KEYS) { const X = samples.map(x => x.X[s]), y = samples.map(x => x.y[s]); const beta = poisson(X, y); M.beta[s] = beta; const mus = X.map(x => mean(beta, x)); M.k[s] = fitK(mus, y, M.short, ems); if (OPT.x.boom && !M.short) M.k[s] = fitBoom(M.k[s], mus, y, samples.map(x => x.dv[s]));
    const ps = [], ys = []; samples.forEach((x, i) => { for (const L of LINES[s]) { if (L < 0.35 * x.base[s] || L > 1.9 * x.base[s]) continue; ps.push(chanceS(mus[i], M.k[s], L, M.short, x.em, x.dv[s])); ys.push(y[i] >= L ? 1 : 0); } }); M.cal[s] = ps.length > 200 ? platt(ps, ys) : null; if (M.cal[s] && OPT.iso) { const c = M.cal[s], f = fitIso(ps.map(p => recal(c, p)), ys); if (f) M.cal[s] = [c[0], c[1], f[0], f[1]]; } }
  return M; }
// chance of one line when his expected number (mu) and expected minutes (em) are known: the ONE place every script gets a chance from
export const pLine = (M, s, mu, em, L, dv) => recal(M.cal[s], chanceS(mu, M.k[s], L, M.short, em, dv));
// chance of one line for one sample (any whole-number line)
export const lineChance = (M, f, s, L) => pLine(M, s, mean(M.beta[s], f.X[s]), f.em, L, f.dv && f.dv[s]);
// chances for one sample: { stat: { mu, lines: { line: chance } } }
export function predict(M, f) { const out = {}; for (const s of KEYS) { const mu = mean(M.beta[s], f.X[s]); const lines = {}; for (const L of LINES[s]) lines[L] = pLine(M, s, mu, f.em, L, f.dv && f.dv[s]); out[s] = { mu, lines }; } return out; }
