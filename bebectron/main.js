'use strict';
const { app, BrowserWindow, session, shell, nativeImage, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { load } = require('./config');
const { createSupervisor } = require('./supervisor');
const { login } = require('./login');

const CONFIG = process.env.BEBECTRON_CONFIG || path.join(__dirname, 'bebectron.json');
let cfg;
try { cfg = load(CONFIG); } catch (e) { console.error(e.message); app.exit(2); }
if (!cfg) return;

const ORIGIN = new URL(cfg.url).origin;
app.setName(cfg.name);
const ICON = cfg.icon && fs.existsSync(cfg.icon) ? cfg.icon : null;
if (!app.requestSingleInstanceLock()) app.quit();

const sup = cfg.start ? createSupervisor({
  start: cfg.start, log: cfg.log, readyUrl: cfg.ready_url,
  stopSignal: cfg.stop_signal, stopWaitS: cfg.stop_wait_s,
}) : null;

let win = null;
let quitting = false;

const stoppedPage = (e) => 'data:text/html;charset=utf-8,' + encodeURIComponent(
  '<meta charset=utf-8><title>' + cfg.name + '</title><body style="font:16px system-ui;margin:12vh auto;max-width:30em">' +
  '<h2>the seat stopped</h2><p>exit code: ' + (e.code === null ? 'none' : e.code) + (e.signal ? ' (signal ' + e.signal + ')' : '') +
  '</p><button onclick="bebectron.restart()" style="font:inherit;padding:.4em 1em">Restart</button>');

async function openSeat() {
  if (sup) {
    sup.start();
    sup.whenExit().then((e) => { if (!quitting && win) win.loadURL(stoppedPage(e)); });
    const r = await sup.waitReady();
    if (!r.ok) { if (win) win.loadURL(stoppedPage(r.exit)); return; }
  }
  await login({ origin: ORIGIN, tokenFile: cfg.token_file, fetch: (u, o) => session.defaultSession.fetch(u, o) });
  if (win) win.loadURL(cfg.url);
}

app.whenReady().then(() => {
  if (ICON) try { if (app.dock) app.dock.setIcon(nativeImage.createFromPath(ICON)); } catch (e) {}
  win = new BrowserWindow({
    width: 1400, height: 900, title: cfg.name, icon: ICON || undefined,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  win.on('page-title-updated', (e) => e.preventDefault());
  const inside = (u) => { try { return new URL(u).origin === ORIGIN; } catch (e) { return false; } };
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, u) => { if (u.startsWith('data:')) return; if (!inside(u)) { e.preventDefault(); if (/^https?:/.test(u)) shell.openExternal(u); } });
  win.on('closed', () => { win = null; });
  ipcMain.on('bebectron:restart', (ev) => {
    if (!ev.senderFrame || !ev.senderFrame.url.startsWith('data:')) return;
    if (sup && !sup.running()) openSeat();
  });
  openSeat();
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', (e) => {
  if (quitting || !sup || !sup.running()) return;
  e.preventDefault();
  quitting = true;
  sup.stop().then(() => app.quit());
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => app.quit());
