// ONE COMMIT PER SAVE (v12.90, Dec 21, Fable builder T4). Why: the always-on server saved its 4-5 files (robot.json, lab.json, scalper.json,
// open_scalps.json) as 4-5 separate commits within ~6 seconds. Railway skips a data-only commit (railway.json watchPatterns) when it comes
// alone, but when commits arrive faster than its ~10-second check it REDEPLOYS: measured Dec 20-21 on 300 commits (GitHub deployments API):
// commits that came alone redeployed 6 of 117 times (the real code changes), bursts of 4-5 redeployed 41 of 41 times (94 redeploys, often
// twice in a row). So the server restarted about every 16 minutes: the hourly Kalshi test ran every 16 minutes, the 15-minute board lost
// its saved snapshots (its 10-minutes-left record stayed at 0), every in-memory lab was reset, and each burst queued 4 GitHub Pages builds.
// This file writes all changed files as ONE commit through GitHub's Git Data API (same "Contents: read and write" permission).
// gh(path, opt) = the caller's GitHub request function: JSON back, null on 404, throws on any other error. No keys are read here.
import crypto from 'node:crypto';
export const blobSha = buf => crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex'); // the id git gives a file's content
const sleep = ms => new Promise(r => setTimeout(r, ms));
// files = [{ path, body: Buffer }]; message = text or (changed paths) => text. Returns { committed: n, sha }. Unchanged files are left out;
// nothing changed = no commit. If someone else saved in between (the branch moved), it starts again from the new top, up to `tries` times.
export async function commitFiles({ gh, branch, files, message, who, tries = 3, wait = 2000 }) { let last = null;
  for (let i = 0; i < tries; i++) { try {
    const ref = await gh(`git/ref/heads/${branch}`); if (!ref || !ref.object) throw new Error('branch ' + branch + ' not found'); const head = ref.object.sha;
    const top = await gh(`git/commits/${head}`); if (!top || !top.tree) throw new Error('top commit not readable');
    const changed = []; for (const f of files) { const cur = await gh(`contents/${f.path}?ref=${head}`); if (!cur || Array.isArray(cur) || cur.sha !== blobSha(f.body)) changed.push(f); }
    if (!changed.length) return { committed: 0, sha: head };
    for (const f of changed) { const b = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: f.body.toString('base64'), encoding: 'base64' }) }); if (!b || b.sha !== blobSha(f.body)) throw new Error('GitHub stored ' + f.path + ' differently'); f.sha = b.sha; } // each file's content first (any size, any bytes)
    const tree = await gh('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: top.tree.sha, tree: changed.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })) }) });
    const msg = typeof message === 'function' ? message(changed.map(f => f.path)) : message, me = who ? { ...who, date: new Date().toISOString() } : undefined;
    const c = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: tree.sha, parents: [head], ...(me ? { author: me, committer: me } : {}) }) });
    await gh(`git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) }); // never forced: a branch that moved makes this fail and the loop starts again
    return { committed: changed.length, sha: c.sha, paths: changed.map(f => f.path) };
  } catch (e) { last = e; await sleep(wait * (i + 1)); } }
  throw last || new Error('save failed'); }
