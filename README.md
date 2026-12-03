# OpenSonicX

[![Project page](https://img.shields.io/badge/Project%20page-fgbona.github.io%2FOpenSonicX-FF8A00?logo=googlechrome&logoColor=white)](https://fgbona.github.io/OpenSonicX/about) [![Downloads](https://img.shields.io/github/downloads/fgbona/OpenSonicX/total?label=downloads)](https://github.com/fgbona/OpenSonicX/releases) [![Latest release](https://img.shields.io/github/v/release/fgbona/OpenSonicX?label=release)](https://github.com/fgbona/OpenSonicX/releases/latest) [![CI](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml) [![Stars](https://img.shields.io/github/stars/fgbona/OpenSonicX?style=flat)](https://github.com/fgbona/OpenSonicX/stargazers) [![License](https://img.shields.io/github/license/fgbona/OpenSonicX)](LICENSE) [![Sponsor](https://img.shields.io/badge/Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/fgbona) [![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/fgbona)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white) ![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?logo=biome&logoColor=white) ![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![MCP](https://img.shields.io/badge/MCP-000000?logo=modelcontextprotocol&logoColor=white)

**English** · [Português](README.pt-BR.md)

**[Project page](https://fgbona.github.io/OpenSonicX/about)** (opens in your browser's language)

Free, open-source editor for Sonicake guitar pedals, in the browser, as a desktop app, and as an
MCP server so an AI assistant can build the tone you describe on the pedal.

- **Sonicake Matribox II Pro**: the full workstation editor, with a signal chain,
  knobs, 240 presets, a tone assistant, your own NAM clones, controls and backups
  ([docs/matribox.md](docs/matribox.md)).
- **Sonicake Pocket Master**: full editor over USB MIDI or Bluetooth.
- **Coming soon:** Sonicake Smart Box, Matribox and Matribox II. The Smart Box is in testing,
  experimental: the editor reads it and sends live edits, chain order, volume, preset loads, save,
  rename, copy, Organize, import and export (`.json` and SonicLink `.prst`), BPM, footswitch blocks (up to 3 per footswitch), global settings,
  EXP/FS and the tuner, each read back where the unit allows, and it follows chain reorders and footswitch block toggles made on the unit; IR and capture uploads and renames work
  (confirmed on the unit), the AMP block switches to capture mode, TONE3000 captures and IRs install
  through the same slot uploads, and the tone assistant (the AI tab and the `smart_box_` MCP tools,
  over the Smart Box's own models) builds a tone on it
  ([docs/smart-box.md](docs/smart-box.md)). The Matribox and Matribox II are planned.

No driver and no Connect button: open the page in Chrome, Edge or Opera and plug the pedal in;
the editor recognises which pedal it is and loads its presets.

**Open it:** https://fgbona.github.io/OpenSonicX/ (updated
with every release) · **Download the app:** [latest release](https://github.com/fgbona/OpenSonicX/releases/latest)
for macOS, Windows and Linux ([details](#desktop-app)).

![The Matribox II Pro in the workstation editor: preset list, signal chain and the selected block's knobs](docs/media/matribox.jpg)

Unofficial: not affiliated with or endorsed by Sonicake. Product names are
trademarks of their owners, used only to describe the modeled gear.

> **Status: 1.x.** The Pocket Master editor is stable: reading, live editing and saving are
> checked on a real pedal, on a computer and on an Android tablet (USB and Bluetooth). Every save
> backs up the slot it overwrites, unless you opt out for that save. The Matribox II Pro editor is
> stable too: every feature is checked on a real unit, reading, live editing, saving, backups,
> IRs, clones, controls and the AI assistant. The screenshots here are taken against simulated
> pedals.

## The workstation

The editor works like a multi-effects workstation (HX Edit, Axe-Edit): one fixed screen, dark
"stage" theme by default (a light theme is one button away), and the pedal stays the source of
truth. Design notes: [docs/design/workstation-ui.md](docs/design/workstation-ui.md).

- **Preset display and bank list.** The loaded preset shows on an OLED-style display with a sync
  chip: in sync with the pedal, edited and not stored in its slot, or being read or sent. Amber
  dots mark the edited preset in the list, each edited block and each edited knob. The
  CLEAN / RHY / LEAD chip comes from the preset name's role suffix ("MTL-RHY"), so it moves with
  the preset; a blank slot shows the hint for its place in the bank. The save dialog's role
  button sets the suffix, and pressing it again clears it.
- **Header actions (both pedals).** One header, in one order: Undo, Redo, Read, Revert, Save…,
  Copy…, Export, Import, Convert preset to…, Tuner and a gear for Global options. On a narrow
  screen everything after Save… folds into a "More actions" menu.
- **Convert preset to…** rebuilds the loaded preset (unsaved edits included) for the other pedal.
  A report lists every block: kept on the same gear, approximated, a generic model of the same
  kind, or not converted and why (user IRs, captured profiles and the Matribox's knob, footswitch,
  CTRL and expression assignments are not carried over). It downloads as the target's own preset
  file. Importing another pedal's file (Import, or dropped on Backups) needs no conversion step:
  it is converted in memory and opens the same import dialog as a native file, with a collapsed
  conversion report and an optional "Download converted (.prst)"; confirming loads it as usual.
- **Organize…** (both pedals, in the preset list) reorders slots, for example for a setlist. Drag
  rows, use the arrows or Alt+Up/Down, or swap two; Apply lists every slot change and asks first.
  The slots that change are backed up first, then each is written and read back; it stops at the
  first failure and says which slots were already written. Not available while the loaded preset
  has unsaved edits.
- **Signal chain.** A pedalboard of blocks coloured by category, each with a gear drawing, an LED
  bypass switch and a lit cable. Add, remove, move (drag a tile, or the arrows on touch screens)
  and change the model of a block; every change goes live to the pedal's edit buffer, and Undo and
  Redo (Cmd/Ctrl+Z) step through them.
- **Knobs.** Drag vertically (Shift for fine), scroll the wheel, use the arrow keys, click the
  value (or press Enter) to type a number, double-click to reset. Values are clamped to the model's
  range. AMP blocks are dressed like the gear their model is based on (colours and materials only,
  no logos).
- **Footswitches A-D** sit under the chain and can be clicked like a press.
- **Layout.** From 1280 px up the page does not scroll: only the bank list, the block panel and the
  open dock tab do. Below that, and on a phone, the same parts stack.

## The dock (Matribox II Pro)

A tabbed dock at the bottom holds the rest of the editor.

### AI: describe a tone, get it on the pedal

Type what you want to hear ("Black Album rhythm tone", "warmer, less gain") and the assistant
picks the models by the real gear they are based on, sets the knobs live and lists what changed.
Saving still goes through the Save dialog you confirm.

![The AI tab: a request, the assistant's answer and what changed in the chain above](docs/media/matribox-ai.jpg)

- It runs on your own free AI key (Groq or Google Gemini) or a paid one (OpenRouter, Claude,
  OpenAI, xAI Grok, DeepSeek, Mistral, Cerebras), called straight from the editor: no server of
  ours, keys stay on your device (or only for the session). The panel walks you through creating
  free keys that cannot charge you; for paid ones it shows an estimate of each answer's cost.
- It **prefers your clones**: it reads the names of your filled CLONE slots and uses one in place
  of the built-in amp when its name matches the amp the reference calls for.
- You choose whether it builds with or without cab simulation (headphones, PA or interface, or an
  amp's FX return).

### Clones & IRs

Turn a NAM capture (`.nam`) into a CLONE slot (10 slots) by choosing a `.nam` (or a ready `.clo`): the
conversion runs in the browser and asks for confirmation before anything is sent. Search
[TONE3000](https://www.tone3000.com) from the tab (sign in with a code you approve on the site),
pick a capture and load it into a CLONE slot. IR results can be browsed there but not uploaded to
the Matribox yet. User IRs are listed and renamed in the same tab.

![The Clones & IRs tab](docs/media/matribox-clones.jpg)

The site needs a TONE3000 publishable key at build time: `NEXT_PUBLIC_TONE3000_CLIENT_ID` (in
`apps/web/.env.local` for `npm run dev`; the `TONE3000_CLIENT_ID` repository variable for the
release image).

### Controls

What each footswitch does and which blocks each CTRL switches, the three quick knobs, the
expression pedal entries (block, parameter, min and max), plus tuner, tap tempo and BPM, looper
and the drum machine.

![The Controls tab](docs/media/matribox-controls.jpg)

### Backups, Global & EQ

- **Backups:** *Back up all presets* downloads all 240 presets in one file; *Restore all…* puts
  them back (explicit confirmation, and by default all 240 are backed up first). Every save backs
  up the slot it overwrites first.
- **Global & EQ:** the device-wide options and the global EQ, drawn as a frequency-response graph
  with a draggable node per band.

The header also has Revert (loads the slot again, dropping unsaved edits), *Copy…* (one slot over
another, with a backup of the target and a read back) and the Tuner. The Backups tab lists the
slot backups kept in the browser, made before each save, import, copy and restore, with Restore,
Download and Delete.

*Save…* opens ready to pick the slot, its bank role and the name, says which preset it replaces,
and keeps a copy of that slot in the browser first (offered as a download if the save fails). *Export preset* downloads
the loaded preset as a `.prst` that Sonicake's own app opens, and *Import preset…* stores a `.prst`
in a slot you choose, after a confirmation and a backup of that slot. The model catalog is built in
(our own functional map of the unit's models, with short names and descriptions in English and
Portuguese, and the real gear each is based on). The editor also follows what you do on the unit
itself (preset change, block on/off, knobs 1-3) without a read.

On a phone the same editor stacks into one column:

![The Matribox editor on a phone](docs/media/matribox-phone.jpg)

## The Pocket Master

The Pocket Master gets the same workstation look: the preset list (Factory and User), the chain,
the selected block's knobs and the same dock as the Matribox II Pro (Clones & IRs, Controls, AI,
Backups, Global & EQ; Controls stays disabled here) under the same header actions.

![The Pocket Master in the workstation editor](docs/media/pocket-master.jpg)

- Finds the plugged-in pedal by itself: on load (the browser asks for MIDI access the first time
  only), when plugged in later, and again after it is unplugged or power-cycled. With both pedals
  plugged in, the Pocket Master is opened first. Bluetooth has its own button: the browser needs
  that click.
- Reads the edit buffer and live-edits parameters, block on/off, models and chain order. Revert
  reloads the preset from its slot.
- Saves to a user slot (P01..P50), backing up the slot it overwrites first (you can skip that per
  save). Copies a stored preset over another slot.
- Backups: one preset or all 50 to a file, restore, download, import and delete backups.
- Exports and imports presets as files: our `.json` files and the `.prst` files Sonicake's own
  app exports, listing what changes before loading.
- The same tone assistant, a tuner switch, 100 presets with a filter.
- Loads a NAM capture (`.nam`) into a captured-profile slot, a WAV into a user IR slot, and
  searches and installs from TONE3000 in one go; comments on those slots stay in the browser.
- Global options (gear button): input and USB/Bluetooth levels, boot protection, backlight.
- A SysEx log (hidden by default) with every message sent and received.

## What works where

- **Matribox II Pro, checked on the owner's unit:** reading presets, live edits (parameters,
  on/off, models, add, remove, move), saving to a slot, whole-preset import and export, backups,
  the patch volume, footswitch and expression assignments, user IRs and NAM clones, following the
  unit's knobs, tap tempo and expression pedal, and the snake layout with a long preset.

- **Pedal firmware:** tested on **V1.3.3**. The editor reads the version from the pedal
  (shown in *Global options*) and warns when it is another one, which may behave differently.
- **Browsers:** Chrome, Edge and Opera on a computer, over USB. Bluetooth in Chrome and Edge,
  checked in desktop Chrome and in Chrome on an Android tablet (USB and Bluetooth).
- **Not supported:** Safari and every browser on iPhone and iPad (no Web MIDI there); Firefox is untested.
  The desktop app covers macOS, Windows and Linux without a browser.
- **Pocket Master firmware limits:** a tempo (BPM) per preset, Sync and Trail on delays and modulation,
  and per-preset footswitch assignments. The unit ignores those writes, so the editor does not
  offer them (on this firmware a footswitch toggles a block through the pedal's own
  Function 1/2 setting).

## Install it as an app

The web editor installs like an app and then opens without an internet connection, for example
on an Android tablet on the pedalboard. In Chrome on Android, open
https://fgbona.github.io/OpenSonicX/ and choose *menu (⋮) > Install app* (or *Add to Home
screen*); on a computer, the install icon at the right of the address bar. It opens in its own
window, USB and Bluetooth work as in the browser, and the editor files are kept on the device
after the first visit. TONE3000, the AI assistant and the first NAM conversion still need the
network, and your own data (backups, keys, settings) stays in the browser's storage as before.
When a new version is out the editor says so and reloads only when you choose *Reload*
(otherwise the next time you open it).

## Repository layout

| Path | What it is |
|---|---|
| `packages/core` | The SysEx protocol in TypeScript: framing, decoding, model catalog, the guarded link to the pedal and the save/backup flows. No browser or MIDI dependency, so the web app and the MCP server share it. |
| `apps/web` | The Next.js editor. Web MIDI runs in the visitor's browser. |
| `apps/mcp` | An MCP server: the same core over native USB MIDI, for AI assistants. |
| `apps/desktop` | The editor as a desktop app (Electron) for Linux, Windows and macOS: works offline, updates itself. |
| `docs/` | Design notes and plans. |

## Desktop app

Each [release](https://github.com/fgbona/OpenSonicX/releases/latest)
attaches installers:

| System | File |
|---|---|
| macOS, Apple Silicon (M1 and later) | `OpenSonicX-<version>-mac-arm64.dmg` |
| macOS, Intel | `OpenSonicX-<version>-mac-x64.dmg` |
| Windows | `OpenSonicX-<version>-win-x64.exe` |
| Linux | `OpenSonicX-<version>-linux-x86_64.AppImage` |

The app runs the same editor without a browser or an internet connection; only TONE3000 and the first NAM conversion
(which downloads a reference file once) need the network.

- **Renamed in 1.0.0** from *Pocket Master Editor* to *OpenSonicX*. Installed copies update in
  place and keep their data (backups, keys, settings); on macOS an updated copy keeps its old
  name in Applications.
- **The app updates itself** on every system: a new version downloads in the
  background and installs when you choose *Restart now* (or the next time you
  open the app).
- **macOS** builds are not notarized (no Apple Developer account). The first
  time, right-click the app and choose *Open* (or allow it in *System Settings >
  Privacy & Security*). Updates after that need nothing.
- Windows may show a SmartScreen warning for the unsigned installer: *More info >
  Run anyway*.

From the repository: `npm run start -w @pocket-master/desktop` builds and opens
it; `npm run dist -w @pocket-master/desktop` makes the installer for your
system in `apps/desktop/release`.

### AI connection (desktop app only)

The desktop app can let an AI client on the same computer (Claude Code, or any MCP client)
drive **the editor you have open**: the AI reads and changes the same preset you see, every
change shows on screen at once, and the editor's Undo takes it back. The app owns the MIDI port
alone, so you and the AI can work together (the stdio MCP server below opens its own port and
cannot share it with the editor).

1. Open the **AI connection** panel at the bottom of the editor and turn on *Allow an AI client
   on this computer to connect*. It is off until you turn it on, stays as you left it across
   restarts, and turning it off closes the server at once.
2. The panel shows the endpoint, `http://127.0.0.1:47830/mcp` (when port 47830 is taken the app
   uses a free port and shows it; that port changes on the next start), and the token, masked.
3. Click **Copy command** and run it once in a terminal. It is:

   ```sh
   claude mcp add --transport http opensonicx http://127.0.0.1:47830/mcp --header "Authorization: Bearer <token>"
   ```

   Then ask Claude Code something like "make the Pocket Master sound like the Black Album".

The tools are the tone assistant's: for the Pocket Master `get_preset`, `list_presets`,
`list_models`, `edit_preset`, `undo_edit`, `revert_preset`, `select_preset` and `save_preset`; for the Matribox II Pro the same set with a `matribox_` prefix
plus `matribox_build_tone`; `which_pedal` says which one is connected. With no pedal connected they
answer with an error saying so. `convert_preset` needs no pedal: it converts a preset file of one
pedal to the other offline and returns the converted file and the report.

**Security model.** The server listens on 127.0.0.1 only, never on the network. Every request
needs the bearer token (256 random bits, made when you first turn the connection on, kept in the
app's user data, compared in constant time; *Regenerate* makes the old one stop working at
once). Requests with a Host other than `127.0.0.1:<port>` or `localhost:<port>` are refused (DNS
rebinding), and so is any request with an `Origin` header, which every browser sends and MCP
clients do not: a web page cannot reach it. No CORS headers are sent, bodies over 1 MiB are
refused and requests are rate limited. A save to a slot needs `confirm` repeating the slot label
and then your **Allow** in an app dialog that names the slot; after that the editor's Save dialog
opens filled in, with its usual backup. Live edits need no dialog: you see them and can undo
them. The token is never logged. More in [SECURITY.md](SECURITY.md).

## Use it from an AI assistant (MCP)

`apps/mcp` lets Claude or any other MCP client read and tweak your sound in conversation
("more gain on the amp", "build the Black Album rhythm tone on P50 and save it"). It runs on
your computer and talks over USB to a Pocket Master, a Smart Box or a Matribox II Pro.

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

Full docs (tools, safety, other clients, TONE3000, files): [apps/mcp/README.md](apps/mcp/README.md).

## Protocol

The wire format follows [`docs/PROTOCOL.md`](https://github.com/voronkovd/pocket-master-mcp/blob/main/docs/PROTOCOL.md)
of pocket-master-mcp (MIT). The implementation here was written from scratch.
Real captures from a V1.3.3 unit live in `packages/core/test/fixtures` and are
the reference the tests check against.

## Releases

Each version is a git tag, a [GitHub release](https://github.com/fgbona/OpenSonicX/releases)
and a container image in the GitHub Container Registry. Changes are listed in
[CHANGELOG.md](CHANGELOG.md). From 1.0 the project follows semantic versioning: the MCP tool
contract and the preset file format only change in a major version; versions below 1.0 were
previews.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; the
most useful thing you can send is a SysEx capture from your own unit.

## Credits and license

MIT, see [LICENSE](LICENSE). The model catalog comes from pocket-master-mcp,
which derived it from [PocketEdit](https://github.com/suckyble/PocketEdit);
see [NOTICE](NOTICE). Not affiliated with Sonicake.

Based on: the names of real gear shown next to the Matribox models ("Based on …") and in their
descriptions are trademarks of their owners, used only to describe the sound each model aims at.
This project has no affiliation with them, and they do not endorse it.
