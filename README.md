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
- **Sonicake Smart Box**: the editor reads it and sends live edits, chain order, volume, preset loads, save,
  rename, copy, Organize, import and export (`.json` and SonicLink `.prst`), BPM, footswitch blocks (up to 3 per footswitch), global settings,
  EXP/FS and the tuner, each read back where the unit allows, and it follows chain reorders and footswitch block toggles made on the unit; IR and capture uploads and renames work
  (confirmed on the unit), the AMP block switches to capture mode, TONE3000 captures and IRs install
  through the same slot uploads, and the tone assistant (the AI tab and the `smart_box_` MCP tools,
  over the Smart Box's own models) builds a tone on it. Deleting an IR or capture slot and the factory
  reset need the slot's label or RESET typed first ([docs/smart-box.md](docs/smart-box.md)).
- **Coming soon:** Sonicake Matribox and Matribox II.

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

> Pocket Master: reading, live edits, revert and saving with backup are checked on a pedal;
> restores and preset files are checked against a simulated pedal. Matribox II Pro: the write
> tools are checked on the owner's unit.

`apps/mcp` lets an assistant such as Claude read and tweak your sound in
conversation ("more gain on the amp", "try the Randall profile", "save this
as P12"). It runs on your computer and talks to the pedal over USB, so the
pedal must be plugged into the machine running the assistant. macOS and
Linux (x64, arm64) are supported.

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

The package is [`sonicake-opensonicx-mcp`](https://www.npmjs.com/package/sonicake-opensonicx-mcp)
(unofficial). The older name `sonicake-pocket-master-mcp` still works and is the same server. For other MCP clients, run `npx -y sonicake-opensonicx-mcp` as
a stdio server. From a clone of this repository, use
`node apps/mcp/src/server.ts` instead.
Close the web editor's connection first if both would talk to the pedal at
the same time.

Tools: `get_preset`, `list_presets`, `list_models`, `edit_preset`,
`select_preset`, `revert_preset`, `undo_edit`, `save_preset`, `restore_backup`,
`export_preset`, `list_preset_files`, `import_preset`, `load_ir`, `load_nam`,
`tone3000_login`, `search_tone3000`, `install_tone`, `rename_slot`, `delete_slot`,
`copy_preset`, `set_tuner`, `backup_all_presets`,
`get_global_settings`, `set_global_settings`, `convert_preset`.

- Blocks, parameters and models are named as on the pedal; user IRs and
  captured profiles go by the names of the files you loaded. The server
  knows the real gear behind each model (from the Pocket Master manual), so
  "build me the Black Album rhythm tone on P50 and save it" works without
  naming models. A name that is
  unknown or ambiguous fails with the valid choices, and nothing is sent.
- Edits only change the edit buffer. `save_preset` overwrites a user slot
  only with `confirm` repeating that slot (e.g. `"P12"`), and first backs the
  slot up to `~/.pocket-master-editor/backups`; `restore_backup` undoes it.
- `load_ir` writes a WAV impulse response from `~/.pocket-master-editor/irs`
  into a user IR slot. The pedal cannot send an IR back, so an occupied slot
  is only overwritten when you say so; keep the WAVs you load.
- [TONE3000](https://www.tone3000.com) captures go straight to the pedal:
  `tone3000_login` signs you in with a code you approve on the site,
  `search_tone3000` finds NAM amp captures or cabinet IRs (for gear the
  pedal has no model of), and `install_tone` downloads one, converts a NAM
  capture into the pedal's captured-profile format (about a minute or more)
  and writes it to a profile slot, or writes an IR to a user IR slot.
  `load_nam` does the same with a `.nam` in `~/.pocket-master-editor/nams`.
  You sign in with your own TONE3000 account; the package already carries
  the editor's app key. To use an app key of your own instead, put
  `TONE3000_CLIENT_ID=...` in `~/.pocket-master-editor/tone3000.env`. The conversion
  downloads a reference DI signal from SonicMaster's repository once (it is
  not part of this project) and checks it by SHA-256.
- `get_global_settings` and `set_global_settings` read and change the
  device-wide options (master volume, input/FX-rec/monitor/BT-rec levels,
  backlight, boot anti-touch protection). They affect every preset. Factory reset
  is only in the web editor, behind a typed confirmation.
- Tones you like can be kept: say "keep this tone" and the assistant exports
  it with notes (e.g. which record it matches). `list_preset_files` shows
  them, and asking for the same tone again loads it at once instead of
  rebuilding it.
- Building a tone takes about a minute, almost all of it the assistant's
  reasoning; the pedal side takes a fraction of a second per call (each call
  is logged in `~/.pocket-master-editor/timings.log`). For quicker answers,
  start the session with `claude --effort low`.
- Preset files use the same [format](docs/preset-file-format.md) as the web editor's Export/Import and
  live in `~/.pocket-master-editor/presets` (set `POCKET_MASTER_HOME` to
  move both folders). The server reads and writes files only inside these
  folders.
- `.prst` preset files exported by Sonicake's own app can be imported too, here and in the web editor's Import preset.
- **Matribox II Pro:** the same server reads and edits a Matribox II Pro.
  `which_pedal` says which pedal is plugged in. Reading: `matribox_get_preset`,
  `matribox_list_presets`, `matribox_list_models`, `matribox_list_irs`, `matribox_list_captures`.
  Editing the loaded preset live: `matribox_set_param`, `matribox_set_module_on`,
  `matribox_set_model`, `matribox_add_block`, `matribox_remove_block`, `matribox_move_block`,
  `matribox_select_preset`, and `matribox_build_tone`, which builds a whole chain in one call
  ("Appetite for Destruction rhythm tone"), picking models by the real gear they are based on.
  `matribox_save_preset` stores it with `confirm` repeating the slot label (e.g. `"58D"`) after a
  backup to `~/.pocket-master-editor/backups`. Whole presets: `matribox_export_preset` writes the
  loaded preset or a slot as a `.prst` (the format of Sonicake's own app) in
  `~/.pocket-master-editor/presets/matribox`, `matribox_import_preset` stores one in a slot
  you confirm, and `matribox_restore_backup` puts a backup back into its slot.
  `matribox_backup_all_presets` keeps all 240 presets in one file in `~/.pocket-master-editor/backups`
  and `matribox_restore_all_presets` writes them back (`confirm: "ALL"`; all 240 are backed up
  first unless `backup: false`). The unit only shows what a slot stores once it is loaded, so these
  load slots in turn: unsaved edits of the loaded preset are lost. Import and restore
  send the whole preset in one write, as the official app does (chain, parameters, knob,
  expression-pedal and footswitch assignments, volume and tempo), and the unit keeps it in that
  slot at once; the slot is backed up first. Checked on one unit so far, the official app's write and ours
  (the same data, uncompressed).
  Live controls: `matribox_get_assignments`, `matribox_set_volume`, `matribox_assign_footswitch`,
  `matribox_assign_expression`, `matribox_set_expression_range` (decoded from the official app),
  and the manual's MIDI Control Changes `matribox_tuner`, `matribox_tap_tempo`,
  `matribox_set_bpm`, `matribox_looper`, `matribox_drum`, `matribox_ctrl`, `matribox_quick_knob`
  (on the unit's MIDI channel, default 1; its MIDI In Source must include USB). The model list is built in.
  `matribox_load_ir` loads a WAV from
  `~/.pocket-master-editor/irs` into user IR slot 1..20, converted the way the official editor does
  it and rebuilt byte for byte from its uploads; `confirm` repeats `IR<slot>` and an occupied slot
  is only overwritten with `replace: true`. `matribox_upload_clone` writes a NAM capture
  (found with `search_tone3000`, or a `.nam` in `~/.pocket-master-editor/nams`) to a CLONE slot,
  converted and checked first; `confirm` repeats `CLONE<slot>` and an occupied slot is only
  overwritten with `replace: true`. Also `matribox_set_drums`, `matribox_assign_ctrl`,
  `matribox_assign_quick_knob`, `matribox_set_footswitch_function` and `matribox_rename_ir`.
  See [docs/matribox.md](docs/matribox.md).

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
