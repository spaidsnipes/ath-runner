// The watcher OUTSIDE Cloudflare. ath-deadman (every 2 minutes) runs on the same Cloudflare account as the engine it
// watches, so if that account or the Office is down it cannot speak. This runs on GitHub's free public-repo minutes.
// It reads three PUBLIC health addresses (ages only) and holds no secret, key, customer data or private code.
// One issue when something is late, closed when it is well again: one message per real change, never a repeat. The run itself
// never fails, because GitHub emails every failed scheduled run.
import { pathToFileURL } from 'node:url';
export const LABEL = 'engine-watch';
const SCHED = 'https://ath-scheduler.abovethehilldevelopmens.workers.dev/heartbeat', DEAD = 'https://ath-deadman.abovethehilldevelopmens.workers.dev/status', OFFICE = 'https://mission.abovethehilldev.online/api/health';
const LATE_MIN = { '* * * * *': 10, '*/15 * * * *': 40 };
export async function read(url, f = fetch) { try { const r = await f(url, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } }); return r.ok ? await r.json() : null; } catch { return null; } }
/** Pure: what is wrong, in plain words. */
export function problems({ sched, dead, office }, now = Date.now()) {
  const out = [], old = (t) => (now - Date.parse(t || '')) / 60000;
  if (!sched || !Array.isArray(sched.jobs) || !sched.jobs.length) out.push('The scheduler heartbeat cannot be read.');
  else for (const j of sched.jobs) if (!(old(j.last_ok) <= (LATE_MIN[j.cron] || 30))) out.push('A scheduled job is late.');
  if (!dead) out.push('The two-minute watcher cannot be read.'); else if (!(old(dead.last?.at) <= 10)) out.push('The two-minute watcher has stopped.');
  if (!office || office.ok !== true) out.push('The Office does not answer.');
  return [...new Set(out)];
}
/** Pure: what to do about it, given whether an issue is already open. */
export const act = (list, open) => (list.length ? (open ? 'wait' : 'open') : open ? 'close' : 'nothing');
async function look() { const [sched, dead, office] = await Promise.all([read(SCHED), read(DEAD), read(OFFICE)]); return problems({ sched, dead, office }); }
async function main() {
  let list = await look();
  if (list.length) { await new Promise((r) => setTimeout(r, 120000)); list = await look(); } // a blip is not an outage
  const repo = process.env.GITHUB_REPOSITORY, api = async (path, method = 'GET', body) => { const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { method, headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'engine-watch' }, body: body && JSON.stringify(body) }); if (!r.ok) throw Error(`GitHub ${method} ${path.split('?')[0]}: ${r.status}`); return r.json(); };
  const open = (await api(`/issues?state=open&labels=${LABEL}&per_page=20`)).find((i) => !i.pull_request && i.user?.login === 'github-actions[bot]'), what = act(list, open);
  console.log(list.length ? list.join(' ') : 'All well.', '→', what);
  if (what === 'open') await api('/issues', 'POST', { title: 'The engine needs a look', labels: [LABEL], body: `Checked from outside at ${new Date().toISOString()}:\n\n${list.map((x) => '- ' + x).join('\n')}\n\nThis closes by itself when the engine is well again.` });
  if (what === 'close') await api(`/issues/${open.number}`, 'PATCH', { state: 'closed' });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => console.log(`::warning::${String(e.message).slice(0, 200)}`));
