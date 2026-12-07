import { demoFill } from '../scripts/tools.mjs'; import assert from 'assert';
const bet = { n: 30, price: 0.5 };
const cases = [
  ['refused (insufficient balance)', { status: 'demo order refused (400)' }, null, true, 0, 0],
  ['no demo keys', { status: 'no demo keys here' }, null, true, 0, 0],
  ['zero fill, expired', { id: 'a', filled: 0 }, { status: 'canceled', fill_count: 0 }, true, 0, 0],
  ['partial fill 10/30, won', { id: 'b', filled: 0 }, { status: 'canceled', fill_count: 10 }, true, 10, +(10 - 5 - Math.ceil(0.07 * 10 * 0.25 * 100) / 100).toFixed(2)],
  ['full fill 30/30, lost', { id: 'c', filled: 30 }, { status: 'executed', fill_count: 30 }, false, 30, +(-15 - Math.ceil(0.07 * 30 * 0.25 * 100) / 100).toFixed(2)],
  ['cancelled after partial 5 (fp string)', { id: 'd' }, { status: 'canceled', fill_count_fp: '5.00' }, false, 5, +(-2.5 - Math.ceil(0.07 * 5 * 0.25 * 100) / 100).toFixed(2)],
  ['lookup failed, placement showed 12 filled', { id: 'e', filled: 12 }, null, true, 12, +(12 - 6 - Math.ceil(0.07 * 12 * 0.25 * 100) / 100).toFixed(2)],
  ['over-report clipped to asked', { id: 'f' }, { status: 'executed', fill_count: 99 }, true, 30, +(30 - 15 - Math.ceil(0.07 * 30 * 0.25 * 100) / 100).toFixed(2)]];
for (const [name, placed, order, won, f, p] of cases) { const r = demoFill(placed, order, bet, won); assert.equal(r.filled, f, name); assert.equal(r.pnl, p, name); console.log('ok', name.padEnd(42), JSON.stringify(r)); }
