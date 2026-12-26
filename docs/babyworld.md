# babyworld

babyworld is the base the baby apps share. It is files only: `.c1f` packs, a page (HTML, JS, CSS, the wasm engine) and their tests. It holds no engine; the engine is cliffvm, which every app pins by itself (`CLIFFVM_VERSION`).

## What is here

| path | what | size |
|---|---|---|
| `packs/*.c1f` (25) | the common graph without the model: boot, entity, stats, activity, environment, door, door_auth, fs, edit, cron, fetch, router, sql, store, people, door_tools, semtext, mentions, chat, window, door_fieldvm, door_state, link, placement, components. The list is `apps/base.packs` (dependency order is the engine's) | 0.35 MB |
| `packs/boot.json`, `facts.json` | the boot plan and the facts the arguments tell (read at run time by cliffvm) | 18 KB |
| `packs/types.json`, `surface.json` | the entries of these 25 packs of the per-pack tables (the other 42 entries stay in babyseat) | |
| `apps/barest.c1f/` | the page app: shell, now, timeline, head, voice, link, login views, markdown, `ui/` (index.html, boot.js, fieldvm.js, the wasm engine, scene/head/ship canvases, css), `help/` and `help.c1f` | 2.1 MB (1.6 MB the page files) |
| `apps/field.c1f/` | the Field view | 28 KB |
| `scripts/build_wasm.sh`, `CLIFFVM_VERSION` | the browser engine, built from that cliffvm release into `apps/barest.c1f/ui/` | |
| `scripts/fetch_babyworld.sh`, `VERSION` | how a sibling fetches a tag | |
| `tests/js/` (39), `tests/fixtures/face/` | the page packs on the wasm engine (some in headless Chrome) | |

The cut rule: a pack goes here when a page pack imports it (`chat`, `mentions`, `semtext`, `door`, `fetch`, `boot`) or when it is in cliffvm's common graph (`apps/graph.packs` of babyseat) and no model pack needs the model side of it. It stays in babyseat when it is the model side (llm, llm_peer, peer, grammar, vector, reactor), memory (embed, field, mood), voice and face, Home Assistant, settings, the wizard, door_models, logview, link_route, speak, seat, and the packs the barest list never loaded. No base pack imports a seat pack (checked on every `IMPORT` line); the seat packs import base packs.

`apps/barest.c1f/help/` documents the seat (HA, voice, face, peers, ...); it lives here only because the app folder is one unit. Whether it splits is open.

## How an app uses it

The app pins `BABYWORLD_VERSION` (a tag `v<version>` of this repository) and the engine with `CLIFFVM_VERSION`:

    scripts/fetch_babyworld.sh "$(cat BABYWORLD_VERSION)" <world folder>
    scripts/dist/fetch_cliffvm.sh "$(cat CLIFFVM_VERSION)" <target> <engine folder>
    <engine folder>/bin/cliffvm run \
      $(sed 's#^#<world folder>/packs/#;s#$#.c1f#' <world folder>/apps/base.packs) <the app's own packs> \
      <world folder>/apps/barest.c1f <world folder>/apps/field.c1f <the app's folder> \
      --store <data>/seat.sqlite --port <port> --bind 127.0.0.1 \
      --fact door_secret_file=<data>/door.secret --fact admin_token_file=<data>/admin.token \
      --fact seat_data_dir=<data> --fact seat_name=<name> --fact seat_default=none

The layer order is the order of the arguments (docs/c1f-layers.md of babyseat): base packs, the app's packs, the page, the app. Checked: base packs plus `barest.c1f` and `field.c1f` boot on cliffvm 0.8.0 (the door listens, `/` answers 200, `/ui/fieldvm` answers 401 without a token).

## The page engine

`apps/barest.c1f/ui/fieldvm_core.js`, `fieldvm_core_bg.wasm` and `fieldvm_version.js` are built by `scripts/build_wasm.sh` from the cliffvm tag in `CLIFFVM_VERSION` and committed alone. The page is served by the door of the running engine from the folder of `barest.c1f/ui`.

## Tests

`node tests/js/<name>.test.mjs` for each test (`CHROME=<path>` names the browser), `sh tests/fetch_babyworld.test.sh`. 38 of the 39 JS tests pass; `fieldvm_fetch.test.mjs` fails (its `FETCH_PACK` in `ui/fieldvm.js` differs from `packs/fetch.c1f`); it fails the same way in babyseat before the cut. The tests that read the packs of both sides stay in babyseat: `link_caps`, `ship_page`, `about_view`, `forms_match`, `pm_view`, `ide_view`.
