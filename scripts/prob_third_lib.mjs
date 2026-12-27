// A THIRD SEASON FOR THE PLAYER MODEL - new-days trial (Target T1 NEXT 2, v13.38, Dec 27). Runner: scripts/prob_third.mjs.
// The past test (research/nba_prob/third_season_test.mjs -> data/sports/prob_third.json) says whether a model that ALSO learned from every
// 2024-25 game is more accurate in every period. Like every input since Dec 23, a past-test pass only STARTS A TRIAL: before the games the
// robot saves the live model's numbers next to the 3-season model's numbers for the same players, grades both after the games, and the live
// model starts reading the older season only when the SAME fixed rule as the input trials is met on new days (scripts/prob_trial_lib.mjs
// RULE: checks at 10 / 20 / 30 / 45 / 60 graded days; 20,000+ lines; both errors lower overall and in both halves; better on 60%+ of the
// days; gain 2+ luck units above zero). No pass by day 60 = dropped for good. One id ('older'), started once, never restarted.
import { verdict } from './prob_trial_lib.mjs';
export const ID = 'older', MIN_ROWS = 20000;
// the live model reads 3 seasons only when the trial ended 'on'
export const olderOn = T => !!(T && T.trial && T.trial.id === ID && T.trial.status === 'on');
// Start once: the past test passed, the older season file is really there, and no trial was ever started. P = data/sports/prob_third.json.
export function startOlder(T, P, today, olderRowCount) { if (T.trial || !P || P.passedA !== true || !P.A || !(olderRowCount >= MIN_ROWS)) return null;
  return T.trial = { id: ID, status: 'trial', since: today, pastTest: { ran: P.ran || null, days: P.days || null, betterPeriods: P.A.betterPeriods, of: P.A.of, errBase: P.A.errBase, err: P.A.err, best20Base: P.A.best20Base, best20: P.A.best20 }, days: {} }; }
// short version for the app
export function thirdSummary(T, P) { const x = T && T.trial, v = x ? x.verdict || verdict(x) : null;
  return { past: P ? { ran: P.ran, from: P.from, to: P.to, days: P.days, games: P.older && P.older.games, passedA: !!P.passedA, A: P.A ? { betterPeriods: P.A.betterPeriods, of: P.A.of, errBase: P.A.errBase, err: P.A.err, best20Base: P.A.best20Base, best20: P.A.best20, boardRule20: P.A.boardRule20, legs: P.A.legs, spots: P.A.spots } : null,
      inputs: (P.inputs || []).map(i => ({ name: i.name, label: i.label, betterPeriods: i.betterPeriods, of: i.of, kept: !!i.kept, effectPra: i.effectPra, errBase: i.errBase, err: i.err, spots: i.spots })) } : null,
    trial: x ? { status: x.status, since: x.since, ended: x.ended || null, days: Object.keys(x.days || {}).length, next: v.next, at: v.at, now: v.now } : null, live: olderOn(T) }; }
