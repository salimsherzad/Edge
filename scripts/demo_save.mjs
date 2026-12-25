// DEMO ORDER SAVE (v13.22). A Kalshi demo order that went out must reach GitHub at once, not at the next 15-minute save.
// Why: the server keeps robot.json on its own disk and a restart (every code merge redeploys it; Railway also restarts it by itself now
// and then) starts again from GitHub's copy. Dec 24-25, after the v13.18 fix: 2 orders (22:15 and 04:15 UTC windows) were sent minutes
// before a restart and were gone from the books until the audit took them in from Kalshi's record after the market was paid.
// demoPrint = the newest BRK bet that carries a real demo order id. It changes only when a NEW order went out (not when a bet is graded
// or trimmed from the list), so the server saves once per order.
export function demoPrint(L) {
  const lab = L && L.kalshi && L.kalshi.lab; if (!lab) return '';
  let best = null;
  for (const b of (lab.open || []).concat(lab.closed || [])) if (b && b.demo && b.demo.id && (!best || (b.t || 0) > (best.t || 0))) best = b;
  return best ? String(best.demo.id) : '';
}
// Should the server save right now? Only when there is a newest order and it is not the one seen before this robot run.
export function demoOrderNew(before, L) { const now = demoPrint(L); return !!now && now !== before; }
