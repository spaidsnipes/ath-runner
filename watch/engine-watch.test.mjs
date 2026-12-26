import { test } from 'node:test'; import assert from 'node:assert/strict'; import { problems, act } from './engine-watch.mjs';
const N = Date.parse('2026-12-26T02:00:00Z'), ago = (m) => new Date(N - m * 60000).toISOString();
const well = { sched: { jobs: [{ cron: '* * * * *', last_ok: ago(1) }, { cron: '*/15 * * * *', last_ok: ago(14) }] }, dead: { last: { at: ago(2) } }, office: { ok: true } };
test('well is quiet', () => assert.deepEqual(problems(well, N), []));
test('each part is noticed', () => {
  assert.match(problems({ ...well, sched: null }, N)[0], /cannot be read/); assert.match(problems({ ...well, sched: { jobs: [] } }, N)[0], /cannot be read/);
  assert.match(problems({ ...well, sched: { jobs: [{ cron: '* * * * *', last_ok: ago(11) }] } }, N)[0], /late/); assert.match(problems({ ...well, sched: { jobs: [{ cron: '* * * * *', last_ok: null }] } }, N)[0], /late/);
  assert.match(problems({ ...well, dead: { last: { at: ago(11) } } }, N)[0], /stopped/); assert.match(problems({ ...well, office: null }, N)[0], /Office/);
});
test('one issue per outage', () => assert.deepEqual([act(['x'], null), act(['x'], {}), act([], {}), act([], null)], ['open', 'wait', 'close', 'nothing']));
