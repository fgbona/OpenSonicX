# OpenSonicX

[![Project page](https://img.shields.io/badge/Project%20page-fgbona.github.io%2FOpenSonicX-FF8A00?logo=googlechrome&logoColor=white)](https://fgbona.github.io/OpenSonicX/about) [![Downloads](https://img.shields.io/endpoint?url=https%3A%2F%2Ffgbona.github.io%2FOpenSonicX%2Fdownloads.json)](https://github.com/fgbona/OpenSonicX/releases) [![Latest release](https://img.shields.io/github/v/release/fgbona/OpenSonicX?label=release)](https://github.com/fgbona/OpenSonicX/releases/latest) [![CI](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fgbona/OpenSonicX/actions/workflows/ci.yml) [![Stars](https://img.shields.io/github/stars/fgbona/OpenSonicX?style=flat)](https://github.com/fgbona/OpenSonicX/stargazers) [![License](https://img.shields.io/github/license/fgbona/OpenSonicX)](LICENSE) [![Sponsor](https://img.shields.io/badge/Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/fgbona) [![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/fgbona)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white) ![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?logo=biome&logoColor=white) ![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?logo=turborepo&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![MCP](https://img.shields.io/badge/MCP-000000?logo=modelcontextprotocol&logoColor=white)

**English** · [Português](README.pt-BR.md)

**[Project page](https://fgbona.github.io/OpenSonicX/about)** (opens in your browser's language)

Free, open-source editor for Sonicake guitar pedals, in the browser, as a desktop app, and as an
MCP server so an AI assistant can build the tone you describe on the pedal.

- **Sonicake Matribox II Pro**: the full workstation editor, with a signal chain, knobs, 240
  presets, a tone assistant, your own NAM clones, controls and backups ([docs/matribox.md](docs/matribox.md)).
- **Sonicake Pocket Master**: full editor over USB MIDI or Bluetooth.
- **Sonicake Smart Box**: officially supported since 2.0: live edits, presets, global settings,
  IR and capture slots (deleting one and the factory reset need the slot's label or RESET typed
  first), TONE3000 and the tone assistant ([docs/smart-box.md](docs/smart-box.md)).
- **Coming soon:** Sonicake Matribox and Matribox II.

## Quick start

- **Browser:** open https://fgbona.github.io/OpenSonicX/ in Chrome, Edge or Opera and plug the
  pedal in. No driver and no Connect button: the editor recognises which pedal it is and loads
  its presets.
- **Desktop app:** download it from the [latest release](https://github.com/fgbona/OpenSonicX/releases/latest)
  for macOS, Windows and Linux ([details](#desktop-app)).
- **AI assistant:** `claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp`
  ([details](#use-it-from-an-ai-assistant-mcp)).

![The Matribox II Pro in the workstation editor: preset list, signal chain and the selected block's knobs](docs/media/matribox.jpg)

Unofficial: not affiliated with or endorsed by Sonicake. Product names are
trademarks of their owners, used only to describe the modeled gear.

> **Status: 2.5.** The Pocket Master editor is stable: reading, live editing and saving are
> checked on a real pedal, on a computer and on an Android tablet (USB and Bluetooth). Every save
> backs up the slot it overwrites, unless you opt out for that save. The Matribox II Pro editor is
> stable too: every feature is checked on a real unit, reading, live editing, saving, backups,
> IRs, clones, controls and the AI assistant. The Smart Box is supported as of 2.0, including
> the slot delete and the factory reset. A pedal already plugged in when the app opens is
> read without a replug (2.0.3). The "without cab simulation" choice of the tone assistant is
> enforced: it never turns a CAB or IR on (2.0.4).
> The screenshots here are taken against simulated pedals.

### New in 2.5

- **Phones and tablets: every panel one tap away.** Clones & IRs, Practice, MIDI, AI, Backups and Global are tabs on a bar
  at the bottom of the screen, instead of one long page.
- **Nothing cut off on a small screen**: the global EQ of the Matribox II Pro fits a phone, and the MIDI controller setup
  fits a tablet. Buttons on tablets have the same large tap area as on phones.
- **Factory reset folded away** under *Advanced* in Global options (Pocket Master and Smart Box).
- **Smart Box over MCP**: an assistant can rename an IR or capture slot and install a tone from TONE3000.
- **Matribox II Pro over MCP**: an assistant can read the global settings and the global EQ (it does not change them).

The new MCP tools and the phone layout were tested with simulated pedals; the checks on real units and a real phone are
still open.

### New in 2.4

- **Looper and metronome over MCP** on the Pocket Master and the Smart Box: an assistant can record, overdub, play and
  delete a loop, and start a metronome in ten time signatures. Deleting a loop asks for a confirmation.
- **Smart Box: Preset and Stomp mode** for the footswitches, from the Controls tab.
- **Smart Box: FS1 and FS2 show on screen at once**: a block switched on the unit in Stomp mode no longer waits for a
  re-read.

### New in 2.3

- **A Practice tab on every pedal**: the looper on all three, a metronome with ten time signatures on the Pocket Master
  and the Smart Box, and the tempo and the drum machine on the Matribox II Pro.
- **Smart Box: tap tempo and the FS1 / FS2 presses**, from the editor.
- **Smart Box over MCP**: an assistant can also turn the tuner on, read and change the global settings, load an IR or a
  NAM capture and copy a preset.
- **More room for the chain and the block panel**: a one-row header (Copy, Export, Import, Convert, Tuner and Global options
  are under *⋯*), a lower dock, and the MIDI table folded at first.

### New in 2.2.1

- **Matribox II Pro: the EXP tabs say when each pedal mode plays** (mode A is the normal state, mode B turns on with the toe switch, EXP 2 is a second pedal).
- **The Matribox assistant lists and loads presets** (`list_presets`, `select_preset`; `matribox_select_preset` on the desktop AI connection).
- **Rename a CLONE capture in place**, in the editor and with the MCP tool `matribox_rename_clone`.
- **Move or swap CLONE captures between slots**, and the presets that play them follow; the editor keeps a local copy of each capture it writes.
- **A clone usage index**: the editor remembers which preset plays which CLONE, so the move sheet opens at once (with *Scan again*).
- **CLONE and User IR slots in sheets with two tables**, with a summary in the panels.
- **With every CLONE slot in use, you choose which one to overwrite.**
- **A built tone's wah is bound to the expression pedal**, in the assistants and the MCP connection.

### New in 2.2

- **A CRUNCH preset role**, in yellow, between CLEAN and RHY: a name ending in `-CRUNCH` shows the chip,
  and the save dialogs have a CRUNCH button, like the other roles.
- **Matribox II Pro: a "Preset settings…" window**, like the official editor's, opened from the preset header.
  It has the CTRL 1-4 and the Preset CTRL (the blocks each one toggles), EXP 1 mode A, EXP 1 mode B and EXP 2,
  the quick knobs and the footswitches (tap, hold, the A+B / B+C / C+D pairs and Reset). The Preset CTRL, the
  footswitch hold, the pairs and Reset are checked on a real unit.

### New in 2.1

- **My instruments** for the assistant: save your guitars and pick one; they are carried in the JSON backups.
- **A capture type per Matribox CLONE slot** (amp only, full rig, pedal): a full rig is refused into an amp's FX return.
- **The paid model selector** recommends the newest model, marks each as best for tones, balanced or light,
  and switches away from a model the provider has retired.
- **The Matribox assistant sees the Patch Volume, BPM and Global EQ** and can set the volume and the BPM
  (the BPM needs Global Tempo on).
- **The chat shows the current step** while the assistant works.
- **MCP:** `set_rig` and `matribox_set_capture_kind` tell the assistant how you play and what each capture holds.
- **The DeepSeek provider was removed.**

### New in 2.0

- **Smart Box is officially supported.** Deleting an IR or capture slot
  and the factory reset are enabled, each behind a typed confirmation (the slot's label, or `RESET`).
- **Backups say which pedal they came from**, with a "This pedal / All pedals" filter.
- **Restore shows "What changes"**: model changes plus the parameters the old and new models share.
- **List parameters are one menu** with a descriptive caption ("Voicing: Cool/Hot"), on every pedal.
- **Matribox CAB menus show real-gear references** ("Based on …").

## The workstation

One fixed screen, dark "stage" theme by default, like a multi-effects workstation (HX Edit,
Axe-Edit); the pedal stays the source of truth.

- A preset list with sync and edit markers, a signal chain of blocks (add, remove, move, change
  model, bypass) and knobs, all live on the pedal, with Undo and Redo. **Organize…** reorders the slots.
- Header actions: Read, Revert, Save…, Copy…, Export (the official Sonicake `.prst`, same on every
  pedal), Import (`.prst` or `.json`, even another pedal's file: it is converted in one step and
  the report says what was approximated), **Convert preset to…** (rebuilds a preset for the other pedal), Tuner and Global options.
- Footswitches A-D under the chain; one column on a phone.

All the details: [docs/features.md](docs/features.md#the-workstation).

On a phone the same editor stacks into one column:

![The Matribox editor on a phone](docs/media/matribox-phone.jpg)

## The dock (Matribox II Pro)

A tabbed dock at the bottom holds the rest of the editor:

### AI: describe a tone, get it on the pedal

Type "Black Album rhythm tone" or "warmer, less gain"; the assistant picks models by the real gear
and sets the knobs live. It runs on your own free or paid AI key, straight from the editor.
[More](docs/features.md#ai-describe-a-tone-get-it-on-the-pedal).

![The AI tab: a request, the assistant's answer and what changed in the chain above](docs/media/matribox-ai.jpg)

### Clones & IRs

Turn a NAM capture into a CLONE slot, search [TONE3000](https://www.tone3000.com) and manage user
IRs. Rename and move CLONE captures from the *CLONE slots…* sheet. [More](docs/features.md#clones--irs).

![The Clones & IRs tab](docs/media/matribox-clones.jpg)

### Practice and preset settings

The Practice tab has the looper, tap tempo and the drum machine side by side (the tuner is in the header); on the
Pocket Master and the Smart Box, the looper and a metronome. The
**Preset settings…** window (from the preset header) holds CTRL and Preset CTRL, expression pedal, quick knobs and
footswitches. [More](docs/features.md#practice-and-preset-settings).

![The Matribox Preset settings window, Footswitches tab](docs/media/matribox-controls.jpg)

### Backups, Global & EQ

Back up and restore all 240 presets (every save backs up its slot first). Backups are labelled
per pedal, with a "This pedal / All pedals" filter. Restoring shows what changes before you
confirm: model changes plus the parameters the old and new models share. Device-wide options and
global EQ. [More](docs/features.md#backups-global--eq).

## The Pocket Master

The same workstation look and dock (Controls stays disabled). It finds the pedal by itself, edits
live, saves to P01..P50 with a backup, imports and exports `.json` and Sonicake `.prst` files, loads
NAM captures and IRs, and has global options and a SysEx log.
[More](docs/features.md#the-pocket-master).

![The Pocket Master in the workstation editor](docs/media/pocket-master.jpg)

## More screens

| | |
|---|---|
| ![The Smart Box in the workstation editor, in sync with the pedal](docs/media/smart-box.jpg) | ![The Smart Box Controls tab: footswitch FS1 and FS2 blocks and the EXP / FS jack](docs/media/smart-box-controls.jpg) |
| **Smart Box**: the same workstation, with its own models. | **Smart Box Controls:** blocks on FS1 and FS2 (up to 3 each) and the EXP / FS jack. |
| ![The MIDI tab with Set up my controller filled in for a four-button controller: preset up, preset down, FX1 and FX2](docs/media/midi-controller.jpg) | ![The import dialog showing "Preset converted from Matribox II Pro to Pocket Master" with the list of what changes](docs/media/import-converted.jpg) |
| **MIDI tab:** tell it what your 4-button controller sends and it shows the CC and SysEx for each button. | **Import:** another pedal's file is converted in one step, with a report of what was approximated. |
| ![The toolbar with the Use Bluetooth button beside the USB status chip](docs/media/toolbar-bluetooth.jpg) | ![The Pocket Master editor on a phone](docs/media/pocket-master-phone.jpg) |
| **Use Bluetooth** appears beside the USB chip when the browser supports it. | **Phone:** the editor stacks into one column. |

## What works where

- **Firmware:** tested on **V1.3.3** (Pocket Master), **V1.0.6** (Smart Box) and **V1.2.2** (Matribox II Pro); the editor reads the version and warns on another one.
- **Browsers:** Chrome, Edge and Opera on a computer, over USB; Bluetooth in Chrome and Edge.
  Not supported: Safari and every browser on iPhone and iPad (no Web MIDI); Firefox is untested.
  The desktop app covers macOS, Windows and Linux without a browser.
- What is checked on real units, and the Pocket Master firmware limits:
  [docs/features.md](docs/features.md#what-works-where).

## Install it as an app

The web editor installs like an app and then opens offline, for example on an Android tablet on
the pedalboard: in Chrome on Android open https://fgbona.github.io/OpenSonicX/ and choose
*menu (⋮) > Install app*; on a computer, use the install icon in the address bar. USB and
Bluetooth work as in the browser; TONE3000, the AI assistant and the first NAM conversion still
need the network. When a new version is out the editor says so and reloads only when you choose
*Reload*.

## Run it locally with Docker

`docker compose up --build` serves the editor on http://localhost:3000 (localhost only; Web MIDI
needs localhost or https).

## Repository layout

| Path | What it is |
|---|---|
| `packages/core` | The SysEx protocol in TypeScript: framing, decoding, model catalog, the guarded link to the pedal and the save/backup flows. No browser or MIDI dependency, so the web app and the MCP server share it. |
| `apps/web` | The Next.js editor. Web MIDI runs in the visitor's browser. |
| `apps/mcp` | An MCP server: the same core over native USB MIDI, for AI assistants ([README](apps/mcp/README.md)). |
| `apps/desktop` | The editor as a desktop app (Electron) for Linux, Windows and macOS: works offline, updates itself. |
| `docs/` | Feature guide, per-pedal notes, design notes and plans. |

## Desktop app

Each [release](https://github.com/fgbona/OpenSonicX/releases/latest) attaches installers:

| System | File |
|---|---|
| macOS, Apple Silicon (M1 and later) | `OpenSonicX-<version>-mac-arm64.dmg` |
| macOS, Intel | `OpenSonicX-<version>-mac-x64.dmg` |
| Windows | `OpenSonicX-<version>-win-x64.exe` |
| Linux | `OpenSonicX-<version>-linux-x86_64.AppImage` |

It runs the same editor offline and updates itself; the window resizes and goes full screen. Windows may show a SmartScreen warning: *More
info > Run anyway*. Renaming from *Pocket Master Editor*, building from the repository and the rest:
[docs/desktop.md](docs/desktop.md).

### Opening the app on macOS the first time

The app is not signed with a paid Apple Developer ID (it is open source and built by GitHub Actions
from this repository), so macOS blocks it the first time:

1. Open the app once; macOS blocks it.
2. Right away, open *System Settings > Privacy & Security* and scroll to the bottom: the OpenSonicX notice shows there for a short while, with an *Open Anyway* button. Click it and confirm.
3. Or run `xattr -dr com.apple.quarantine /Applications/OpenSonicX.app` in Terminal.

### AI connection (desktop app only)

The desktop app can let an AI client on the same computer (Claude Code, or any MCP client) drive
**the editor you have open**: you see every change at once and Undo takes it back. It is off until
you turn it on in the **AI connection** panel, listens on 127.0.0.1 only and needs a bearer token.
Setup, tools and the security model: [docs/desktop.md](docs/desktop.md#ai-connection-desktop-app-only)
and [SECURITY.md](SECURITY.md).

## Use it from an AI assistant (MCP)

Talk to your pedal from Claude or another MCP client ("more gain on the amp", "build the Black
Album rhythm tone on P50 and save it"). It runs on your computer and talks over USB to a Pocket
Master, a Smart Box or a Matribox II Pro.

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

Full docs (tools, safety, other clients, TONE3000, files): [apps/mcp/README.md](apps/mcp/README.md).
To keep tones you care about safe, set `OPENSONICX_PROTECTED_SLOTS` (for example `P01-P04`): the
server then refuses to write those slots. It is opt-in; unset, no slot is protected.
The server cannot see the editor's Rig option, instruments or capture types: tell it with
`set_rig` and `matribox_set_capture_kind`, and into an amp's FX return it refuses a CAB/IR or a
full-rig capture like the editor's assistant. The desktop app's AI connection uses the editor's own.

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
