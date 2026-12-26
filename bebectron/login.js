'use strict';
// Signs in: the token file is read here and POSTed as {"token":...} to <origin>/ui/login.
// The reply sets the HttpOnly cookie in the session of whichever fetch is given.
const fs = require('fs');

async function login({ origin, tokenFile, fetch }) {
  if (!tokenFile) return 'no-token-file';
  let token;
  try { token = fs.readFileSync(tokenFile, 'utf8').trim(); } catch (e) { return 'token-unreadable'; }
  try {
    const r = await fetch(origin + '/ui/login', {
      method: 'POST', credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return r.status;
  } catch (e) { return 'unreachable'; }
}

module.exports = { login };
