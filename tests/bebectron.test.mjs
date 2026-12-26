// node tests/bebectron.test.mjs: config, supervisor and login of bebectron, without Electron.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const { validate, parse } = require(path.join(here, '../bebectron/config.js'));
const { createSupervisor } = require(path.join(here, '../bebectron/supervisor.js'));
const { login } = require(path.join(here, '../bebectron/login.js'));

let n = 0;
const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bebectron-'));
const good = { name: 'App', url: 'http://127.0.0.1:1' };

await t('config: minimal config is valid', () => assert.deepEqual(validate(good), []));
await t('config: missing url refused', () => assert.match(validate({ name: 'A' }).join(), /url is required/));
await t('config: missing name refused', () => assert.match(validate({ url: good.url }).join(), /name is required/));
await t('config: non-http url refused', () => assert.match(validate({ ...good, url: 'file:///x' }).join(), /http/));
await t('config: start without ready_url refused', () =>
  assert.match(validate({ ...good, start: ['x'], log: 'l' }).join(), /start needs ready_url/));
await t('config: start without log refused', () =>
  assert.match(validate({ ...good, start: ['x'], ready_url: good.url }).join(), /start needs log/));
await t('config: start must be a non-empty string list', () => {
  assert.match(validate({ ...good, start: [], ready_url: good.url, log: 'l' }).join(), /start must be/);
  assert.match(validate({ ...good, start: 'x y', ready_url: good.url, log: 'l' }).join(), /start must be/);
});
await t('config: ready_url without start refused', () => assert.match(validate({ ...good, ready_url: good.url }).join(), /only meaningful with start/));
await t('config: stop_wait_s and stop_signal checked, absent is fine', () => {
  const c = { ...good, start: ['x'], ready_url: good.url, log: 'l' };
  assert.deepEqual(validate(c), []);
  assert.match(validate({ ...c, stop_wait_s: 0 }).join(), /stop_wait_s/);
  assert.match(validate({ ...c, stop_signal: 'SIGKILL' }).join(), /stop_signal/);
  assert.deepEqual(validate({ ...c, stop_wait_s: 5, stop_signal: 'SIGINT' }), []);
});
await t('config: parse refuses non-JSON and does not echo it', () => {
  assert.throws(() => parse('{token: abc'), (e) => /not JSON/.test(e.message) && !/abc/.test(e.message));
});

// a fake seat: a node script that listens on a free port (given as argv) once started, answers 401, exits on SIGTERM
const fake = path.join(tmp, 'fake.js');
fs.writeFileSync(fake, `
const http = require('http');
const [,, port, delayMs, ignoreTerm] = process.argv;
console.log('fake seat starting');
if (ignoreTerm === 'ignore') process.on('SIGTERM', () => console.log('ignoring term'));
else process.on('SIGTERM', () => { console.log('graceful stop'); process.exit(0); });
setTimeout(() => http.createServer((q, r) => { r.statusCode = 401; r.end('no'); }).listen(+port, '127.0.0.1'), +delayMs);
setInterval(() => {}, 1000);
`);
const freePort = () => new Promise((res) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const mk = (port, extra = {}, args = []) => createSupervisor({
  start: [process.execPath, fake, String(port), '300', ...args], log: path.join(tmp, 'seat' + port + '.log'),
  readyUrl: 'http://127.0.0.1:' + port + '/', pollMs: 20, ...extra,
});

await t('supervisor: spawns, waits until ready_url answers (401 counts), stops gracefully', async () => {
  const port = await freePort(); const s = mk(port);
  s.start(); assert.ok(s.running());
  const r = await s.waitReady(); assert.deepEqual(r, { ok: true, status: 401 });
  const e = await s.stop();
  assert.equal(e.code, 0); assert.ok(!s.running());
  const log = fs.readFileSync(path.join(tmp, 'seat' + port + '.log'), 'utf8');
  assert.match(log, /fake seat starting/); assert.match(log, /graceful stop/);
});
await t('supervisor: child exiting before ready ends the wait with its exit code', async () => {
  const s = createSupervisor({ start: [process.execPath, '-e', 'process.exit(7)'], readyUrl: 'http://127.0.0.1:' + await freePort() + '/', pollMs: 20 });
  s.start();
  const r = await s.waitReady();
  assert.equal(r.ok, false); assert.equal(r.exit.code, 7);
});
await t('supervisor: restart after exit starts a new child', async () => {
  const port = await freePort(); const s = mk(port);
  s.start(); await s.waitReady(); await s.stop();
  s.start(); assert.ok(s.running()); assert.equal((await s.waitReady()).ok, true); await s.stop();
});
await t('supervisor: a child that ignores SIGTERM is killed only after stop_wait_s', async () => {
  const port = await freePort(); const s = mk(port, { stopWaitS: 0.4 }, ['ignore']);
  s.start(); await s.waitReady();
  const t0 = Date.now(); const e = await s.stop(); const dt = Date.now() - t0;
  assert.equal(e.signal, 'SIGKILL'); assert.ok(dt >= 350, 'waited ' + dt);
});
await t('supervisor: without stop_wait_s it waits for the child (no kill)', async () => {
  const port = await freePort(); const s = mk(port, {}, ['ignore']);
  s.start(); await s.waitReady();
  let done = false; const p = s.stop().then((e) => { done = true; return e; });
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(done, false);
  process.kill(s.pid(), 'SIGKILL'); // test cleanup only
  assert.equal((await p).signal, 'SIGKILL');
});

await t('login: POSTs {"token":...} as JSON to <origin>/ui/login; the token is neither in the URL nor in logs', async () => {
  const secret = 'sekrit-token-123';
  const tf = path.join(tmp, 'tok'); fs.writeFileSync(tf, secret + '\n');
  let seen = null;
  const srv = http.createServer((q, r) => {
    let b = ''; q.on('data', (d) => b += d); q.on('end', () => { seen = { method: q.method, url: q.url, ct: q.headers['content-type'], body: b }; r.statusCode = 200; r.end('{}'); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + srv.address().port;
  const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  const status = await login({ origin, tokenFile: tf, fetch });
  console.log = orig; srv.close();
  assert.equal(status, 200);
  assert.deepEqual(seen, { method: 'POST', url: '/ui/login', ct: 'application/json', body: JSON.stringify({ token: secret }) });
  assert.ok(!seen.url.includes(secret)); assert.ok(!logs.join().includes(secret));
});
await t('login: no token file, unreadable file, unreachable server answer plainly', async () => {
  assert.equal(await login({ origin: 'http://127.0.0.1:1', tokenFile: '', fetch }), 'no-token-file');
  assert.equal(await login({ origin: 'http://127.0.0.1:1', tokenFile: path.join(tmp, 'none'), fetch }), 'token-unreadable');
  const tf = path.join(tmp, 'tok2'); fs.writeFileSync(tf, 'x');
  assert.equal(await login({ origin: 'http://127.0.0.1:' + await freePort(), tokenFile: tf, fetch }), 'unreachable');
});
await t('sources: no token, home path or address is written into the code', () => {
  for (const f of ['main.js', 'config.js', 'supervisor.js', 'login.js', 'preload.js']) {
    const s = fs.readFileSync(path.join(here, '../bebectron', f), 'utf8');
    assert.ok(!/\/Users\/|127\.0\.0\.1|localhost/.test(s), f);
  }
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(n + ' tests passed');
