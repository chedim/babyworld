# babyworld

The shared base of the baby apps: the page (shell, activity stack, navigation, the views of the page and its files), the common graph's packs (door, entity, router, fetch, link, store, ...) and the browser build of the engine. [babyseat](https://github.com/chedim/babyseat) (the AI seat) and [babyide](https://github.com/chedim/babyide) (the IDE) are apps on [cliffvm](https://github.com/chedim/cliffvm) that load it. Docs: [docs/README.md](docs/README.md).

- `packs/`: the common graph's packs (`.c1f`), `boot.json`, `facts.json`, `types.json`, `surface.json`.
- `apps/base.packs`: the list of those packs. `apps/barest.c1f/`: the page app (views, `ui/`, `help/`). `apps/field.c1f/`: the Field view.
- `bebectron/`: the Electron wrapper (window, sign-in, starts and stops the seat), built into an app by `scripts/build_bebectron_app.sh` ([docs/bebectron.md](docs/bebectron.md)).
- `scripts/fetch_babyworld.sh`, `scripts/build_wasm.sh`; tests: `tests/js/` (`node tests/js/<name>.test.mjs`), `tests/fetch_babyworld.test.sh`, `node tests/bebectron.test.mjs`.

License: MIT.
