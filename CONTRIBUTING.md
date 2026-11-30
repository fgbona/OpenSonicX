# Contributing

Thanks for helping. This project talks to real hardware, so the rules below
exist to keep everyone's pedal safe.

## Ground rules

- **Nothing writes to the pedal without a backup first.** Any feature that
  sends a set command (`0x11`) must read and keep the current state before it
  writes, and must be reviewed with that in mind.
- **Protocol changes need a capture.** If you change decoding or add a command,
  add the real SysEx you captured to `packages/core/test/fixtures` with the
  firmware version, and a test that uses it.
- **Do not copy code from GPL projects** such as Preset Forge. Reading public
  protocol documentation is fine; write the code yourself.
- **No Sonicake or third-party content.** Do not add files or text taken from
  Sonicake's apps, firmware or website: `alg_data.json` or any model table
  exported from their editor, their model or effect descriptions, firmware
  images, factory or commercial preset packs (`.prst`), or their artwork.
  Model names in the catalog are our own display names. Pull requests that
  carry such content are closed. Your own captures of your own unit, and your
  own NAM captures and IRs when you hold the rights, are welcome as test
  fixtures.
- **Never send firmware-update or bootloader messages**, not even in a test
  against a real unit.

## Pull requests

- Open a pull request from your fork. The CI of a pull request from outside
  runs once a maintainer approves it, with read-only access and no secrets.
- A pull request merges only with the required checks green (tests and type
  check, the end-to-end suite against a simulated pedal, the container build)
  and after a maintainer's review.
- Changes to `package.json`, `package-lock.json` or `.github/workflows/` get
  extra scrutiny: explain why in the description. A GitHub Action must be
  pinned to a full commit SHA (the repository enforces it).
- Releases are tagged by the maintainer only.

## Development

Requires Node 22.18 or newer.

```sh
npm install
npm test           # protocol tests (node:test, no extra framework)
npm run typecheck
npm run lint       # Biome: lint + format check (what CI runs)
npm run format     # Biome: rewrite files in the project's format
npm run dev        # http://localhost:3000
npm run e2e        # the editor in Chrome against a simulated pedal (Playwright)
```

`npm test`, `npm run typecheck` and `npm run build` run through
[Turborepo](https://turborepo.dev): every workspace runs in parallel, and one whose files (or
the files of `packages/core`, which they all use) did not change since the last run is replayed
from the local cache in `.turbo/` instead of run again. Nothing is uploaded: there is no remote
cache. Useful variants:

```sh
npx turbo run test --filter=@pocket-master/core   # one workspace
npx turbo run build --force                        # ignore the cache
npx turbo run build --filter=@pocket-master/desktop  # desktop main process + static web export
npx turbo telemetry disable                        # turn off Turborepo's anonymous telemetry
```

Per-workspace commands (`npm test -w apps/mcp`, `npm run dev`, `npm run e2e`) still work as
before and do not use the cache. Environment variables that change a build output
(`NEXT_PUBLIC_*`, `NEXT_OUTPUT`, `NEXT_BASE_PATH`, `SITE_URL`, `TONE3000_CLIENT_ID`) are part of
the cache key; when you add a new one, list it in `turbo.json`, or Turborepo will not pass it to
the task.

[Biome](https://biomejs.dev) lints and formats the TypeScript, JavaScript and JSON (and lints the
CSS); `biome.jsonc` holds the style (single quotes, semicolons, 2 spaces, trailing commas, lines
up to 200 columns) and, next to each rule that is turned off, the reason. `npm run lint` must pass
before a pull request: run `npm run format` for the formatting and fix the lint findings by hand
(`npx biome check --write` applies the safe fixes). When a rule is wrong for one line, suppress it
there with `// biome-ignore lint/<group>/<rule>: <why>` rather than turning it off for everyone.
Biome runs once from the root in well under a second, so it does not go through Turborepo.
`.git-blame-ignore-revs` lists the commit that formatted the whole code base; GitHub's blame skips
it, and so does `git blame` after `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

The end-to-end tests (`apps/web/e2e`) run the real connect, read, live edit,
revert, save and comment flows. The page's Web MIDI is replaced by a fake
"Pocket Master" port wired to the core tests' `FakePedal`, so no hardware is
needed; every test page gets the fake, and `window.__midi.plug(name)` / `unplug(name)` simulate
hot-plugging. Run `npx playwright install chromium` once first. The tests start (or reuse) a dev
server on port 3100; set `E2E_PORT` when another server already listens there.

- Write the failing test first, then the code.
- `packages/core` must stay free of browser and Node-only APIs so the web app
  and the MCP server can share it.
- Keep files small and focused. Prefer returning new objects over mutating.

## Sending a capture

The editor's SysEx log has a Copy button. Paste the lines into an issue with:
your firmware version, the preset you read, and what the pedal screen shows.
That is enough to add a test.

## Releases

1. Move the `Unreleased` entries in CHANGELOG.md to a new version section.
2. Set the same version in `package.json`, `packages/core/package.json` and
   `apps/web/package.json`, and run `npm install --package-lock-only`.
3. Merge to `main`, then push a tag `vX.Y.Z`.

The release workflow refuses a tag that does not match the package versions
or has no changelog section. It publishes the image, smoke-tests the published
image, and only then moves `latest` and creates the GitHub release.

Run the container check locally with:

```sh
docker build -t pocket-master-editor . && scripts/smoke-test.sh pocket-master-editor
```

## Host it yourself

In a container, from the published image:

```sh
docker run --rm -p 3000:3000 ghcr.io/fgbona/sonicake-pocket-master-editor:latest
```

Or build it yourself:

```sh
docker compose up --build   # editor at http://localhost:3000
```

The container only serves the page. The browser talks to the pedal, so the
container needs no USB access. Web MIDI only works on `https` or `localhost`.

The image is Alpine with only the Node binary (no npm, no package manager),
runs as an unprivileged user and works with a read-only root filesystem. `compose.yaml` applies those restrictions
and binds the port to localhost only. To serve it publicly, put it behind a
reverse proxy that terminates HTTPS.

## README images

The screenshots in `docs/media` come from an on-demand e2e spec with simulated pedals (no
hardware). After a visual change, from `apps/web`:

```sh
README_SHOTS=../../docs/media npx playwright test e2e/readme-shots.spec.ts
```

## Commits and pull requests

- Conventional commit messages: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`.
- One topic per pull request, with a short test plan.
- CI must be green (it runs `npm run lint` too).
