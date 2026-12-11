// PLAYER SHEET (Salim, Dec 11): one page per slate, built from data/sports/h2h*.json (+ winners*.json for who is likely to win).
// Per game: who is likely to win, then ONE TEAM AT A TIME: the other team's weak spot, the players on this team most likely to go OVER
// because of it (real numbers only), who stood out vs this opponent, who is likely to go UNDER (main players vs a tough defense), and every
// player's stats. Run: node scripts/h2h_sheet.mjs <h2h.json> <winners.json|-> <out.html> "<title>"
import fs from 'fs';
const [, , H2H, WIN, OUT, TITLE] = process.argv;
const J = JSON.parse(fs.readFileSync(H2H, 'utf8')), W = WIN && WIN !== '-' && fs.existsSync(WIN) ? JSON.parse(fs.readFileSync(WIN, 'utf8')).leagues.nba : null;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const C = { pts: 'var(--pts)', reb: 'var(--reb)', ast: 'var(--ast)', tpm: 'var(--tpm)' }, K = { pts: 'PTS', reb: 'REB', ast: 'AST', tpm: '3PM' };
const tm = iso => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' ET';
const lines = c => `<span class="tg"><span class="tl">normal</span> ${c.avg10 ?? c.line}</span> <span class="tg up"><span class="tl">likely</span> ${c.good}+</span> <span class="tg big"><span class="tl">big night</span> ${c.max}+</span>`;
const short = w => w.replace(/^DEFENSE: /, '').replace(/^RECENT: /, 'Lately: ').replace(/^VS ([A-Z]+): /, 'vs $1: ');

function winBox(g) { if (!W) return ''; const ids = g.teams.map(t => t.abbr); const x = (W.games || []).find(w => ids.includes(w.home.abbr) && ids.includes(w.away.abbr)); if (!x || !x.pick) return '';
  const P = x[x.pick], O = x.pick === 'home' ? x.away : x.home;
  return `<div class="win"><b>Likely winner: ${esc(P.abbr)}</b> <span class="pct">${Math.round(x.p * 100)}%</span>${x.marketP != null ? ` <span class="m">(betting market ${Math.round(x.marketP * 100)}%)</span>` : ''}<div class="m">Last 10: ${esc(x.away.abbr)} ${esc(x.away.l10)} (avg margin ${x.away.l10m > 0 ? '+' : ''}${x.away.l10m}) · ${esc(x.home.abbr)} ${esc(x.home.l10)} (${x.home.l10m > 0 ? '+' : ''}${x.home.l10m}) · last meetings: ${esc(x.meetSummary)}</div></div>`; }

// LAST 5 MEETINGS (Salim, Dec 11: "show each team's last 5 games against each other"): score, date, winner, and the tally
function seriesBox(g) { const S = g.series || []; if (!S.length) return ''; const w = {}; for (const x of S) w[x.win] = (w[x.win] || 0) + 1;
  const tally = g.teams.map(t => `${esc(t.abbr)} ${w[t.abbr] || 0}`).join(' - ');
  return `<div class="ser"><b>Last ${S.length} meetings:</b> ${tally}<div class="sg">${S.map(x => `<div class="mt"><span class="m">${new Date(x.d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}</span><b>${esc(x.score)}</b><span class="m">${esc(x.win)} won</span></div>`).join('')}</div></div>`; }
function teamBlock(g, T, O) {
  const picks = (g.picks || []).filter(c => c.team === T.abbr), unders = (g.unders || []).filter(c => c.team === T.abbr), so = T.standouts || [];
  const weak = (T.weak || []).map(w => `<b style="color:${C[w.k]}">${esc(w.stat)}</b> <span class="m">(${esc(w.where)})</span>`).join(' · ');
  const pk = c => `<div class="pk"><div><b class="nm">${esc(c.player)}</b> <span class="m">${esc(c.pos)}</span>${c.status ? ` <span class="inj">${esc(c.status)}</span>` : ''} · <b style="color:${C[c.k]}">${esc(c.stat)}</b></div><div class="tgs">${lines(c)}</div><ul>${c.why.map(w => `<li>${esc(short(w))}</li>`).join('')}</ul></div>`;
  const un = c => `<div class="pk"><div><b class="nm">${esc(c.player)}</b> <span class="m">${esc(c.pos)}</span> · <b style="color:${C[c.k]}">${esc(c.stat)}</b></div><div class="tgs"><span class="tg dn"><span class="tl">under</span> ${c.line}</span> <span class="m">(his normal)</span></div><ul>${c.why.map(w => `<li>${esc(short(w))}</li>`).join('')}</ul></div>`;
  const st = c => `<div class="pk"><div><b class="nm">${esc(c.player)}</b> <span class="m">${esc(c.pos)}</span> · <b style="color:${C[c.k]}">${esc(c.stat)}</b> <b>${c.vsAvg}</b> a game vs ${esc(O.abbr)} <span class="m">(normal ${c.nowAvg})</span></div><ul>${c.why.slice(1).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
  const rows = T.players.filter(p => (p.recent || []).length).map(p => { const f = p.form || {}, s = p.sum, r = p.range, l = f.l10 || {};
    const lean = k => { const m = (p.matchup || []).find(x => x.k === k); return m && m.lean !== 'even' ? `<span style="color:${m.lean === 'over' ? 'var(--up)' : 'var(--dn)'}">${m.lean === 'over' ? '▲' : '▼'}</span>` : ''; };
    return `<tr><td class="l"><b>${esc(p.name)}</b> <span class="m">${esc(p.pos)}</span>${p.status ? ` <span class="inj">${esc(p.status)}</span>` : ''}</td>${['pts', 'reb', 'ast'].map(k => `<td>${l[k] ?? '—'}${lean(k)}</td>`).join('')}<td class="sep">${s ? `${s.pts}/${s.reb}/${s.ast}` : '—'}</td><td>${r ? `${r.elev.pts}/${r.elev.reb}/${r.elev.ast}` : '—'}</td><td>${r ? `${r.max.pts}/${r.max.reb}/${r.max.ast}` : '—'}</td><td>${l.min ?? '—'}</td></tr>`; }).join('');
  return `<section class="team"><h3>${esc(T.name)} <span class="m">${T.home ? 'home' : 'away'}</span></h3>
  ${(T.out || []).length ? `<div class="ctx">Injury report: ${T.out.map(esc).join(', ')}</div>` : ''}
  ${lateBox(T)}
  <div class="weak">${weak ? `<b>${esc(O.abbr)} gives up:</b> ${weak}` : `<b>${esc(O.abbr)}</b> has no clear weak spot that ${esc(T.abbr)}'s main players can use`}</div>
  <div class="box over"><div class="bh">▲ Likely to go OVER <span class="m">(uses ${esc(O.abbr)}'s weak spot)</span></div>${picks.length ? picks.map(pk).join('') : `<div class="m">Nobody on ${esc(T.abbr)} with real numbers in a stat ${esc(O.abbr)} gives up.</div>`}</div>
  ${so.length ? `<div class="box star"><div class="bh">★ Stood out vs ${esc(O.abbr)} <span class="m">(last meetings, clearly above his normal)</span></div>${so.map(st).join('')}</div>` : ''}
  <div class="box under"><div class="bh">▼ Likely to go UNDER <span class="m">(${esc(O.abbr)} is tough here)</span></div>${unders.length ? unders.map(un).join('') : `<div class="m">No main player with a clear under tonight.</div>`}</div>
  <details><summary>All ${esc(T.abbr)} players: stats</summary><div class="scroll"><table><tr><th class="l">Player</th><th>PTS</th><th>REB</th><th>AST</th><th class="sep">vs ${esc(O.abbr)} P/R/A</th><th>Likely P/R/A</th><th>Big night P/R/A</th><th>MIN</th></tr>${rows}</table></div><div class="m">PTS/REB/AST = last 10 games (▲▼ = matchup leans over/under). vs ${esc(O.abbr)} = average in his last meetings. Likely = reached about 7 in 10 games; big night = about 3 in 10.</div></details></section>`; }

// LATE SCORERS (Salim, Dec 11): players who score more after halftime (research/nba_quarters/quarters.mjs, ESPN play-by-play this season)
const QD = fs.existsSync('data/sports/quarters.json') ? JSON.parse(fs.readFileSync('data/sports/quarters.json', 'utf8')) : null;
const lateBox = T => { if (!QD) return ''; const L = T.players.filter(p => !/out/i.test(p.status || '')).map(p => [p, QD.players[p.name]]).filter(([, q]) => q && q.n >= 10 && q.pts.avg >= 12 && q.pts.secondHalf >= 0.55).sort((a, b) => b[1].pts.secondHalf - a[1].pts.secondHalf);
  return L.length ? `<div class="late"><b>⏱ Late scorers:</b> ${L.map(([p, q]) => `${esc(p.name)} <span class="m">${Math.round(q.pts.secondHalf * 100)}% of his points after halftime (by quarter ${q.pts.q.join(' / ')})</span>`).join(' · ')}</div>` : ''; };
const games = J.games.slice().sort((a, b) => a.time.localeCompare(b.time));
const winList = W ? `<div class="card"><h2>Who is likely to win</h2><div class="scroll"><table><tr><th class="l">Game</th><th class="l">Pick</th><th>Chance</th><th class="l">Last 10</th><th class="l">Last meetings</th></tr>${(W.games || []).slice().sort((a, b) => b.p - a.p).map(x => x.pick ? `<tr><td class="l">${esc(x.away.abbr)} @ ${esc(x.home.abbr)} <span class="m">${tm(x.time)}</span></td><td class="l"><b>${esc(x[x.pick].abbr)}</b></td><td><b>${Math.round(x.p * 100)}%</b></td><td class="l">${esc(x.away.abbr)} ${esc(x.away.l10)} · ${esc(x.home.abbr)} ${esc(x.home.l10)}</td><td class="l">${esc(x.meetSummary)}</td></tr>` : '').join('')}</table></div><div class="m">From each team's season and last-10 average margin plus home court; tested on ${W.backtest ? W.backtest.n.toLocaleString() : ''} past games: right ${W.backtest ? W.backtest.hit : ''}% of the time (picks shown as 70%+ won about 78%). It does not adjust for injuries: check the injury lines in each game. Last meetings are shown, not mixed in.</div></div>` : '';

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(TITLE)}</title>
<style>
:root{color-scheme:light dark;--bg:#f4f6f9;--card:#fff;--ink:#10223a;--mute:#5b6b80;--line:#e2e7ee;--soft:#f1f4f8;--up:#2b8a3e;--dn:#c92a2a;--pts:#e8590c;--reb:#1971c2;--ast:#7048e8;--tpm:#9c6b00;--big:#d9480f;--star:#7048e8}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0b1424;--card:#13203a;--ink:#eef2f8;--mute:#93a4bd;--line:#233452;--soft:#0f1a2f;--up:#40d47e;--dn:#ff5c6c;--pts:#ff922b;--reb:#4dabf7;--ast:#b197fc;--tpm:#ffd43b;--big:#ff922b;--star:#b197fc}}
:root[data-theme=dark]{--bg:#0b1424;--card:#13203a;--ink:#eef2f8;--mute:#93a4bd;--line:#233452;--soft:#0f1a2f;--up:#40d47e;--dn:#ff5c6c;--pts:#ff922b;--reb:#4dabf7;--ast:#b197fc;--tpm:#ffd43b;--big:#ff922b;--star:#b197fc}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:18px 16px 40px}h1{font-size:clamp(24px,5vw,34px);margin:0 0 4px}h2{font-size:20px;margin:0 0 6px}
.m{color:var(--mute);font-size:13px;font-weight:400}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:12px 0}
.game{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 14px;margin:18px 0}.gh{font-size:20px;font-weight:800}
.win{background:var(--soft);border-radius:10px;padding:8px 10px;margin:8px 0}.pct{font-weight:900;color:var(--up)}
.teams{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:14px}.team{border-top:4px solid var(--line);padding-top:6px}
h3{font-size:18px;margin:4px 0 6px}.ctx{color:var(--mute);font-size:13px;margin:2px 0 6px}.weak{font-size:15px;margin:4px 0 8px}
.box{border:2px solid;border-radius:12px;padding:8px 10px;margin:8px 0}.box.over{border-color:var(--up)}.box.under{border-color:var(--dn)}.box.star{border-color:var(--star)}
.bh{font-weight:800;margin-bottom:2px}.over .bh{color:var(--up)}.under .bh{color:var(--dn)}.star .bh{color:var(--star)}
.pk{padding:6px 0;border-top:1px solid var(--line)}.pk:first-of-type{border-top:0}.nm{font-size:16px}.inj{color:#e67700;font-size:12px;font-weight:800}
.tgs{margin:4px 0}.tg{display:inline-block;border:1px solid var(--line);background:var(--soft);border-radius:7px;padding:1px 8px;font-weight:800;margin:2px 4px 2px 0;white-space:nowrap}.tl{font-weight:500;color:var(--mute);font-size:12px;margin-right:3px}
.tg.up{color:var(--up)}.tg.big{color:var(--big)}.tg.dn{color:var(--dn)}ul{margin:2px 0 0;padding-left:18px;color:var(--mute);font-size:13px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:13px}th{color:var(--mute);font-weight:600;font-size:12px;text-align:right;padding:4px;border-bottom:1px solid var(--line)}td{text-align:right;padding:4px;border-bottom:1px solid var(--line);white-space:nowrap}
th.l,td.l{text-align:left}.sep{border-left:1px solid var(--line)}.scroll{overflow-x:auto}details summary{cursor:pointer;font-weight:700;margin:8px 0 4px}
.ser{margin:6px 0 10px}.sg{display:grid;grid-template-columns:repeat(auto-fit,minmax(7.8em,1fr));gap:6px;margin-top:4px}.mt{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:5px 7px;font-size:13px}.mt b{display:block;white-space:nowrap}
.late{font-size:14px;margin:4px 0 6px}
.note{color:var(--mute);font-size:12px;margin-top:20px}
</style></head><body><div class="wrap">
<h1>${esc(TITLE)}</h1><div class="m">Data as of ${new Date(J.updated).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET · ESPN box scores and injury reports</div>
<div class="card"><b>How to read:</b> each game shows one team at a time. <b>Gives up</b> = the stat the other team allows the most to that position (rank of 30, #1 = allows the most). <b style="color:var(--up)">▲ Over</b> = his team's main players who can use that weak spot: <i>normal</i> is his last-10 average, <i>likely</i> he reached about 7 in 10 games, <i>big night</i> about 3 in 10. <b style="color:var(--dn)">▼ Under</b> = main players facing a defense that is tough on their position and/or who usually play below their normal against this team. Each pick lists the defense, his recent games and his games vs this team.</div>
${winList}
${games.map(g => { const [A, B] = g.teams; return `<div class="game"><div class="gh">${esc(g.teams.find(t => !t.home).abbr)} at ${esc(g.teams.find(t => t.home).abbr)} <span class="m">${tm(g.time)}${g.odds && g.odds.line ? ' · ' + esc(g.odds.line) : ''}${g.odds && g.odds.total ? ' · total ' + g.odds.total : ''}</span></div>${winBox(g)}${seriesBox(g)}<div class="teams">${teamBlock(g, A, B)}${teamBlock(g, B, A)}</div></div>`; }).join('')}
<p class="note">Tested on games Nov 12 - Dec 10 (only games before each date used): vs a weak position defense players beat their average about 46% of the time vs 40% vs the toughest; the likely line hits about 7 in 10, the big-night line about 3 in 10 (up to 4 in 10 when he already hit it 4+ of his last 10). Falling under his average happens about 57% of the time normally, about 60% vs the toughest defenses. More legs on a ticket pay more but each leg multiplies the risk: six 70% legs all hit only about 12% of the time. Reasons to look at, not guarantees.</p>
</div></body></html>`;
fs.writeFileSync(OUT, html); console.log('sheet:', OUT, games.length, 'games', html.length, 'bytes');
