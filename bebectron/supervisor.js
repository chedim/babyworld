'use strict';
// Starts the seat as a child, waits until it answers, stops it gracefully. No Electron here.
const childProcess = require('child_process');
const fs = require('fs');

function createSupervisor(opts) {
  const spawn = opts.spawn || childProcess.spawn;
  const doFetch = opts.fetch || globalThis.fetch;
  const pollMs = opts.pollMs || 200; // how often ready_url is asked; not a time limit
  const stopSignal = opts.stopSignal || 'SIGTERM';
  let child = null;
  let exit = null; // {code, signal} once the child is gone
  let onExit = [];

  function start() {
    exit = null;
    let out = 'ignore';
    if (opts.log) out = fs.openSync(opts.log, 'a');
    const c = spawn(opts.start[0], opts.start.slice(1), { detached: false, stdio: ['ignore', out, out] });
    if (typeof out === 'number') fs.closeSync(out);
    child = c;
    const done = (code, signal) => {
      if (child !== c || exit) return;
      exit = { code, signal };
      const cbs = onExit; onExit = [];
      cbs.forEach((f) => f(exit));
    };
    c.on('exit', done);
    c.on('error', (e) => done(null, 'spawn-error:' + e.code));
    return c;
  }

  // Resolves {ok:true} when ready_url answers 200 or 401, or {ok:false, exit} when the child is gone first.
  async function waitReady() {
    for (;;) {
      if (exit) return { ok: false, exit };
      try {
        const r = await doFetch(opts.readyUrl);
        if (r.status === 200 || r.status === 401) return { ok: true, status: r.status };
      } catch (e) { /* not listening yet */ }
      if (exit) return { ok: false, exit };
      await new Promise((res) => setTimeout(res, pollMs));
    }
  }

  function whenExit() { return exit ? Promise.resolve(exit) : new Promise((res) => onExit.push(res)); }

  // SIGTERM (or stop_signal); if the owner gave stop_wait_s and the child outlives it: SIGKILL.
  async function stop() {
    if (!child || exit) return exit;
    const c = child;
    const p = whenExit();
    c.kill(stopSignal);
    let timer = null;
    if (typeof opts.stopWaitS === 'number') timer = setTimeout(() => { try { c.kill('SIGKILL'); } catch (e) {} }, opts.stopWaitS * 1000);
    const r = await p;
    if (timer) clearTimeout(timer);
    return r;
  }

  return { start, waitReady, stop, whenExit, running: () => !!child && !exit, pid: () => (child ? child.pid : null), exitInfo: () => exit };
}

module.exports = { createSupervisor };
