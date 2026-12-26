'use strict';
// Only the "seat stopped" page (a data: page) gets a Restart button; the seat's own pages get nothing.
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'data:') contextBridge.exposeInMainWorld('bebectron', { restart: () => ipcRenderer.send('bebectron:restart') });
