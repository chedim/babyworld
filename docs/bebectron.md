# bebectron

An Electron wrapper that shows a baby app's page in its own window, and, when the app asks for it, starts and stops the seat. Used by every baby app (babyseat, babyide, later babydroid on the desktop); the code lives here in `bebectron/`, an app pins babyworld and builds its own `.app` from it.

## What it does

1. Reads its config (`bebectron.json`, or the file named by `BEBECTRON_CONFIG`) and refuses a bad one with a plain message (exit 2).
2. If the config has `start`, spawns that command as a child (not detached; stdout and stderr go to the `log` file), then polls `ready_url` until it answers 200 or 401, or until the child exits. There is no time limit on the wait.
3. Signs in: the main process reads `token_file` and POSTs `{"token": ...}` to `<origin>/ui/login` through the window's own session, so the HttpOnly cookie lands in the window. The token is never put in a URL, a log or the page.
4. Opens the window on `url`. The window is limited to the origin of `url` (other links open in the system browser); `contextIsolation` on, `nodeIntegration` off, `sandbox` on; one instance only (a second launch focuses the first).
5. If the child exits, the window shows "the seat stopped" with the exit code and a Restart button (Restart spawns it again and signs in again).
6. Quitting the app sends `stop_signal` (SIGTERM unless set) to the child and waits for it. Only if the config gives `stop_wait_s` and the child is still there after that many seconds, it sends SIGKILL; without `stop_wait_s` it waits for ever.

Without `start` it only opens the window and signs in (an already running seat).

## Config (`bebectron.json`)

| key | needed | meaning |
|---|---|---|
| `name` | yes | the window and bundle name |
| `url` | yes | the page to show (http or https) |
| `token_file` | no | the file holding the sign-in token; absent = no sign-in |
| `icon` | no | a png; the build turns it into the bundle icon, the window uses it too |
| `start` | no | argv list that starts the seat; no default |
| `log` | with `start` | file for the child's stdout and stderr |
| `ready_url` | with `start` | polled until it answers 200 or 401 |
| `stop_signal` | no | SIGTERM (default), SIGINT, SIGHUP, SIGQUIT, SIGUSR1, SIGUSR2 |
| `stop_wait_s` | no | seconds before SIGKILL; absent = wait for ever |

Paths are written absolute (the build copies the config into the app). `bebectron/bebectron.example.json` shows the shape with placeholders. Nothing about the seat's command, paths or ports is in the code.

## Build and run

```
cd bebectron && npm install                      # Electron
scripts/build_bebectron_app.sh <config> <out-dir>   # macOS: <out-dir>/<name>.app
open "<out-dir>/<name>.app"
```

The script copies Electron's `Electron.app`, sets the bundle name and identifier and renames the executable from the config's name, builds the icon from `icon`, puts the code and the config in `Resources/app`, clears extended attributes and signs ad hoc (`codesign --sign -`). It prints only the bundle path. Without a build: `BEBECTRON_CONFIG=<config> npx electron bebectron`.

## Files

`bebectron/main.js` (window, navigation, quit), `config.js` (validation), `supervisor.js` (spawn, ready, stop; no Electron), `login.js` (the sign-in POST), `preload.js` (the Restart button, on the stopped page only). Test: `node tests/bebectron.test.mjs` (plain node, no Electron).
