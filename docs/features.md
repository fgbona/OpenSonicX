# Editor features

What the web and desktop editor does, in detail. The [README](../README.md) has the short version.

## The workstation

The editor works like a multi-effects workstation (HX Edit, Axe-Edit): one fixed screen, dark
"stage" theme by default (a light theme is one button away), and the pedal stays the source of
truth. Design notes: [docs/design/workstation-ui.md](design/workstation-ui.md).

The Smart Box is officially supported as of 2.0 (details in [smart-box.md](smart-box.md)):
deleting an IR or capture slot and the factory reset are enabled, each behind a typed confirmation
(the slot's label, or `RESET`). On every pedal, a list parameter on a block is one menu with a
descriptive caption ("Voicing: Cool/Hot", "Time (sync): 1/4"), and the Matribox CAB menus show a
real-gear reference in their "Based on" column.

- **Preset display and bank list.** The loaded preset shows on an OLED-style display with a sync
  chip: in sync with the pedal, edited and not stored in its slot, or being read or sent. Amber
  dots mark the edited preset in the list, each edited block and each edited knob. The
  CLEAN / CRUNCH / RHY / LEAD chip comes from the preset name's role suffix ("MTL-RHY"), so it moves with
  the preset; a blank slot shows the hint for its place in the bank. The save dialog's role
  button sets the suffix, and pressing it again clears it.
- **Header actions (every pedal).** One header, in one order: Undo, Redo, Read, Revert, Save…,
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
  open dock tab do. On narrower screens and phones the same parts stack in one column, and the dock's
  tabs stay on a bar at the bottom of the screen: one panel at a time, one tap away.

## The dock (Matribox II Pro)

A tabbed dock at the bottom holds the rest of the editor.

### AI: describe a tone, get it on the pedal

Type what you want to hear ("Black Album rhythm tone", "warmer, less gain") and the assistant
picks the models by the real gear they are based on, sets the knobs live and lists what changed.
Saving still goes through the Save dialog you confirm.

![The AI tab: a request, the assistant's answer and what changed in the chain above](media/matribox-ai.jpg)

- It runs on your own free AI key (Groq or Google Gemini) or a paid one (OpenRouter, Claude,
  OpenAI, xAI Grok, Mistral, Cerebras, or the paid plans of Google Gemini and Groq), called straight from the editor: no server of
  ours, keys stay on your device (or only for the session). The panel walks you through creating
  free keys that cannot charge you; for paid ones it shows an estimate of each answer's cost.
- With a paid key the model selector lists the provider's newest recommended model first and marks
  each as best for tones, balanced or light (fast, less precise). A model the provider has retired
  is left out, and the assistant switches to the recommended one and says so.
- **My instruments**: save your guitars (name, type, strings, pickups) with *Manage...* next to the Rig menu
  and pick one; the assistant takes it into account when it builds a tone. Backups carry them and restoring
  merges them back.
- While it works, the chat bubble says the current step ("Checking the models...", "Building the
  chain...") instead of a generic wait.
- It **prefers your clones**: it reads the names of your filled CLONE slots and uses one in place
  of the built-in amp when its name matches the amp the reference calls for. On the Matribox each
  filled CLONE slot has a capture type (amp only, full rig, pedal); into an amp's FX return it will
  not use a full-rig capture. It also sees the Patch Volume, BPM and Global EQ and can change the
  volume and BPM (the BPM needs Global Tempo on).
- You choose whether it builds with or without cab simulation (headphones, PA or interface, or an
  amp's FX return). With "without cab simulation" the assistant never turns a CAB or IR on, adds one or swaps the model of one that is on (`edit_preset` refuses it on every pedal, and so does the Matribox's `build_tone`), and it does not use a full-rig CLONE.

### Clones & IRs

Turn a NAM capture (`.nam`) into a CLONE slot (10 slots) by choosing a `.nam` (or a ready `.clo`): the
conversion runs in the browser and asks for confirmation before anything is sent. Search
[TONE3000](https://www.tone3000.com) from the tab (sign in with a code you approve on the site),
pick a capture and load it into a CLONE slot, or an IR into one of the 20 user IR slots. The Clones and User IRs panels each show how many slots are in use and open a sheet (*CLONE slots…*, *User IR slots…*) with two tables, CLONE 1–5 and 6–10, IR 1–10 and 11–20, where each slot is renamed in place.

To put a capture in another CLONE slot, open *CLONE slots…* and press the small ⇄ on its row (*Move CLONE n…*). The editor finds the
presets that play it (it reads all 240, so save or revert your edits first), writes the capture to the
new slot and points those presets at it, each preset backed up first and read back. To a filled slot the two
captures swap. The editor keeps a copy of every capture it writes in this browser; for one written before, or by
another app, it asks for the `.nam`/`.clo` again. Checked on the owner's unit (2026-12-15).

![The Clones & IRs tab](media/matribox-clones.jpg)

The site needs a TONE3000 publishable key at build time: `NEXT_PUBLIC_TONE3000_CLIENT_ID` (in
`apps/web/.env.local` for `npm run dev`; the `TONE3000_CLIENT_ID` repository variable for the
release image).

### Practice and preset settings

The **Practice** tab is on every pedal; the tuner is in the header. On the Matribox it has three panels side by side:

- **Looper:** open and close it, record and auto record (starts when you play), which
  open the looper first so that the unit shows it, play, stop, remove or restore the last
  overdub, delete the loop (asks first), record the guitar with effects (Post) or without (Pre), and the recording
  and playback levels. The unit does not report what the looper is doing, so the panel shows no state and the levels
  start empty: follow it on the unit's screen.
- **Tempo:** BPM and tap tempo.
- **Drum machine:** play and stop, style, rhythm, tempo and volume, read back from the unit.

On the Pocket Master and the Smart Box it has the looper (without auto record and overdub undo, which are not in
their MIDI list) and a **metronome**: play, stop, ten time signatures from 1/4 to 9/8, and the volume. Neither pedal
reports any of it back, so no state is shown.

**Preset settings…** (in the preset header) opens the loaded preset's assignments as tabs,
like the official editor's window: CTRL 1–4 and the preset CTRL (preset mode: pressing the active
preset's footswitch again) with a checkbox on each block, the three expression modes (EXP 1 A,
EXP 1 B, EXP 2: three targets each), the three quick knobs, and the footswitches (tap, hold, the
pairs pressed together, Reset to the factory layout). Changes go to the unit at once and are kept
when you save the preset. The preset CTRL, hold, pairs and Reset follow waveod's firmware and are
checked on the owner's unit (2026-12-15).

![The Matribox Preset settings window, Footswitches tab](media/matribox-controls.jpg)

### Backups, Global & EQ

- **Backups:** *Back up all presets* downloads all 240 presets in one file; *Restore all…* puts
  them back (explicit confirmation, and by default all 240 are backed up first). Every save backs
  up the slot it overwrites first. Each backup carries a pedal badge (Smart Box, Pocket Master,
  Matribox II Pro); with a pedal connected the list shows its own backups first, with a "This
  pedal / All pedals" switch. Restoring (one slot or all) shows a "What changes" list before you
  confirm: the name, each block's model, on/off and parameters, and, when a model changed, the
  parameters the old and new models share.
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

On a phone the same editor stacks into one column, with the tabs at the bottom of the screen:

![The Matribox editor on a phone](media/matribox-phone.jpg)

### MIDI

The MIDI tab shows the pedal's MIDI implementation (the Control Change and SysEx messages it
understands, from its manual, with the firmware and pages it comes from) and helps you set up a
controller: say how many buttons it has and the MIDI channel, pick what each one does, and it shows
the CC and SysEx bytes to set on each button. The layout is kept in this browser for this pedal. A
monitor shows, read only, what a connected controller sends and what it does on the pedal.

![The MIDI tab with Set up my controller filled in for a four-button controller](media/midi-controller.jpg)

## The Pocket Master

The Pocket Master gets the same workstation look: the preset list (Factory and User), the chain,
the selected block's knobs and the same dock as the Matribox II Pro (Clones & IRs, Controls, AI,
Backups, Global; Controls stays disabled here) under the same header actions.

![The Pocket Master in the workstation editor](media/pocket-master.jpg)

- Finds the plugged-in pedal by itself: on load (the browser asks for MIDI access the first time
  only), when plugged in later, and again after it is unplugged or power-cycled. With both pedals
  plugged in, the Pocket Master is opened first. Bluetooth has its own button: the browser needs
  that click. A pedal that stops answering (Pocket Master and Smart Box) is detected by an idle
  heartbeat. A pedal already plugged in when the app opens that misses the first reads is read again (the USB ports are reopened once after 2 s, and the heartbeat retries) without a replug. A Bluetooth drop returns to the start screen like an unplug. A refused IR or
  capture upload chunk is resent, and errors follow the app language (Portuguese too).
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
- Global options (gear button, which also folds the dock when it is open on Global & EQ): input and USB/Bluetooth levels, boot protection, backlight. The factory reset is in the folded *Advanced* group at the end, behind the typed `RESET`.
- A SysEx log (hidden by default) with every message sent and received.

## What works where

- **Matribox II Pro, checked on the owner's unit:** reading presets, live edits (parameters,
  on/off, models, add, remove, move), saving to a slot, whole-preset import and export, backups,
  the patch volume, footswitch and expression assignments, user IRs and NAM clones, following the
  unit's knobs, tap tempo and expression pedal, and the snake layout with a long preset.

- **Pedal firmware:** tested on **V1.3.3** (Pocket Master), **V1.0.6** (Smart Box) and **V1.2.2** (Matribox II Pro). The editor reads the version from the pedal
  (shown in *Global options*) and warns when it is another one, which may behave differently.
- **Browsers:** Chrome, Edge and Opera on a computer, over USB. Bluetooth in Chrome and Edge,
  checked in desktop Chrome and in Chrome on an Android tablet (USB and Bluetooth).
- **Not supported:** Safari and every browser on iPhone and iPad (no Web MIDI there); Firefox is untested.
  The desktop app covers macOS, Windows and Linux without a browser.
- **Pocket Master firmware limits:** a tempo (BPM) per preset, Sync and Trail on delays and modulation,
  and per-preset footswitch assignments. The unit ignores those writes, so the editor does not
  offer them (on this firmware a footswitch toggles a block through the pedal's own
  Function 1/2 setting).
