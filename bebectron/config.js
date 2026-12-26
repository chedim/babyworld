'use strict';
// bebectron.json: the app's own config. No defaults for the seat's command, paths or ports.
const fs = require('fs');
const path = require('path');

const SIGNALS = ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGQUIT', 'SIGUSR1', 'SIGUSR2'];

function validate(c) {
  const errors = [];
  const str = (k) => typeof c[k] === 'string' && c[k].length > 0;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['config must be a JSON object'];
  if (!str('name')) errors.push('name is required');
  if (!str('url')) errors.push('url is required');
  else {
    try { if (!/^https?:$/.test(new URL(c.url).protocol)) errors.push('url must be http or https'); }
    catch (e) { errors.push('url is not a valid URL'); }
  }
  for (const k of ['token_file', 'icon', 'log', 'ready_url']) {
    if (k in c && !str(k)) errors.push(k + ' must be a non-empty string');
  }
  if ('ready_url' in c && str('ready_url')) {
    try { if (!/^https?:$/.test(new URL(c.ready_url).protocol)) errors.push('ready_url must be http or https'); }
    catch (e) { errors.push('ready_url is not a valid URL'); }
  }
  if ('start' in c) {
    if (!Array.isArray(c.start) || c.start.length === 0 || !c.start.every((a) => typeof a === 'string' && a.length > 0)) {
      errors.push('start must be a non-empty list of strings (the command and its arguments)');
    } else {
      if (!str('ready_url')) errors.push('start needs ready_url');
      if (!str('log')) errors.push('start needs log (the file for the child\'s stdout and stderr)');
    }
  } else {
    for (const k of ['ready_url', 'stop_signal', 'stop_wait_s', 'log']) {
      if (k in c) errors.push(k + ' is only meaningful with start');
    }
  }
  if ('stop_signal' in c && !SIGNALS.includes(c.stop_signal)) errors.push('stop_signal must be one of ' + SIGNALS.join(', '));
  if ('stop_wait_s' in c && !(typeof c.stop_wait_s === 'number' && c.stop_wait_s > 0)) errors.push('stop_wait_s must be a positive number');
  return errors;
}

function parse(text) {
  let c;
  try { c = JSON.parse(text); } catch (e) { throw new Error('bebectron config: not JSON'); }
  const errors = validate(c);
  if (errors.length) throw new Error('bebectron config: ' + errors.join('; '));
  return c;
}

function load(file) { return parse(fs.readFileSync(file, 'utf8')); }

module.exports = { validate, parse, load, SIGNALS };
