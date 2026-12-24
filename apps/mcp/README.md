# sonicake-opensonicx-mcp

An MCP server that lets an AI assistant shape the sound of a **Sonicake
Pocket Master, Smart Box or Matribox II Pro** guitar pedal over USB: "build the Black Album rhythm tone on
P50 and save it", "more gain on the amp", "keep this tone".

The older name `sonicake-pocket-master-mcp` still works and is the same server.

Unofficial: not affiliated with or endorsed by Sonicake. Product names are
trademarks of their owners, used only to describe the modeled gear.

## Install

Plug the pedal in over USB (a data cable, directly rather than through a
hub), then add the server to your MCP client. Node 22.18 or newer, macOS or
Linux.

Claude Code:

```sh
claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp
```

Optional: protect slots from the write tools (`save_preset`, `restore_backup`,
`copy_preset` and the Smart Box save and copy) with `OPENSONICX_PROTECTED_SLOTS`, a range or
a list of user slots (`P01-P04`, `P01,P02,P05`). Unset, nothing is protected. A
protected slot is refused with nothing sent, and an invalid value stops the server
at startup.

```sh
claude mcp add opensonicx -e OPENSONICX_PROTECTED_SLOTS=P01-P04 -- npx -y sonicake-opensonicx-mcp
```

Claude Desktop and other clients: run `npx -y sonicake-opensonicx-mcp` as
a stdio server. The package is unofficial.

npm may warn that `@julusian/midi` has an install script that was not run;
that script only compiles the MIDI library when no prebuilt binary exists,
and macOS and Linux have one.

## What it does

Pocket Master reading, live edits, revert and saving with backup are checked on a pedal;
restores and preset files are checked against a simulated pedal. Smart Box and Matribox II Pro:
the write tools are checked on the owner's units. macOS and Linux (x64, arm64). The pedal must
be plugged into the machine running the assistant; close the web editor's connection first if
both would talk to the pedal at the same time. From a clone of the repository, use
`node apps/mcp/src/server.ts` instead of `npx`.

### Pocket Master

Tools: `get_preset`, `list_presets`, `list_models`, `edit_preset`, `select_preset`,
`revert_preset`, `undo_edit`, `save_preset`, `restore_backup`, `export_preset`,
`list_preset_files`, `import_preset`, `load_ir`, `load_nam`, `tone3000_login`,
`search_tone3000`, `install_tone`, `rename_slot`, `delete_slot`, `copy_preset`, `set_tuner`, `looper`, `metronome`,
`backup_all_presets`, `get_global_settings`, `set_global_settings`, `convert_preset`.

- Reads the loaded preset, the 100 preset names and every model of the pedal, with the real
  gear each model is based on (from the Pocket Master manual) and its parameters.
- Blocks, parameters and models are named as on the pedal; user IRs and captured profiles go
  by the names of the files you loaded. The server knows the real gear behind each model, so
  "build me the Black Album rhythm tone on P50 and save it" works without naming models. A name
  that is unknown or ambiguous fails with the valid choices, and nothing is sent.
- Edits by name (parameters, block on/off, models including user IRs and captured NAM
  profiles, chain order, volume), live in the edit buffer. Edits only change the edit buffer.
- Builds a tone from a reference (an artist, a record, a song) in one step.
- `save_preset` overwrites a user slot only with `confirm` repeating that slot (e.g. `"P12"`),
  and first backs the slot up to `~/.pocket-master-editor/backups`; `restore_backup` undoes it.
- `load_ir` writes a WAV impulse response from `~/.pocket-master-editor/irs` into a user IR
  slot. The pedal cannot send an IR back, so an occupied slot is only overwritten when you say
  so; keep the WAVs you load.
- [TONE3000](https://www.tone3000.com) captures go straight to the pedal: `tone3000_login`
  signs you in with a code you approve on the site, `search_tone3000` finds NAM amp captures or
  cabinet IRs (for gear the pedal has no model of), and `install_tone` downloads one, converts
  a NAM capture into the pedal's captured-profile format (about a minute or more) and writes it
  to a profile slot, or writes an IR to a user IR slot. `load_nam` does the same with a `.nam`
  in `~/.pocket-master-editor/nams`. You sign in with your own TONE3000 account; the package
  already carries the editor's app key. To use an app key of your own instead, put
  `TONE3000_CLIENT_ID=...` in `~/.pocket-master-editor/tone3000.env`. The conversion downloads
  a reference DI signal from SonicMaster's repository once (it is not part of this project) and
  checks it by SHA-256.
- `get_global_settings` and `set_global_settings` read and change the device-wide options
  (master volume, input/FX-rec/monitor/BT-rec levels, backlight, boot anti-touch protection).
  They affect every preset. Factory reset is only in the web editor, behind a typed
  confirmation.
- Say "keep this tone" and the assistant exports it with notes (e.g. which record it matches).
  `list_preset_files` shows them, and asking for the same tone again loads it at once instead
  of rebuilding it.
- Building a tone takes about a minute, almost all of it the assistant's reasoning; the pedal
  side takes a fraction of a second per call (each call is logged in
  `~/.pocket-master-editor/timings.log`). For quicker answers, start the session with
  `claude --effort low`.
- Preset files use the same [format](https://github.com/fgbona/OpenSonicX/blob/main/docs/preset-file-format.md) as the web editor's
  Export/Import and live in `~/.pocket-master-editor/presets` (set `POCKET_MASTER_HOME` to move
  both folders). The server reads and writes files only inside these folders. `.prst` files
  exported by Sonicake's own app can be imported too, here and in the web editor's Import
  preset.

### Smart Box

Officially supported as of 2.0.0: the write tools below are checked on the owner's unit.
Deleting an IR or capture slot and the factory reset are done in the web editor, behind a typed
confirmation, and are not exposed as tools.

Tools: `smart_box_get_preset`, `smart_box_list_presets`, `smart_box_list_models`,
`smart_box_edit_preset`, `smart_box_select_preset`, `smart_box_set_controls`,
`smart_box_undo_edit`, `smart_box_revert_preset`, `smart_box_save_preset`,
`smart_box_copy_preset`, `smart_box_load_ir`, `smart_box_load_nam`, `smart_box_install_tone`,
`smart_box_rename_slot`, `smart_box_set_tuner`,
`smart_box_get_global_settings`, `smart_box_set_global_settings`, `smart_box_looper`,
`smart_box_metronome`.

- `smart_box_looper` and `smart_box_metronome` (`looper` and `metronome` on the Pocket Master) do what
  the editor's Practice tab does. The pedals report nothing back, so a reply says only what was sent;
  deleting the loop needs `confirm: "DELETE"`.
- Copying backs the destination up to `~/.pocket-master-editor/backups` first; the web editor's
  Backups tab restores it. `confirm` repeats the slot (`"P31"`).
- `smart_box_load_ir` and `smart_box_load_nam` read the same `irs` and `nams` folders as the Pocket
  Master's tools; `confirm` is `IR<slot>` or `PROFILE<slot>`, and an occupied slot needs
  `replace: true`, since the unit cannot send its content back.
- `smart_box_install_tone` does the same with a TONE3000 tone (a NAM capture or a cabinet IR), found
  with `search_tone3000` after `tone3000_login`: one sign-in serves every pedal.
  `smart_box_rename_slot` renames a loaded IR or capture slot.
- The global settings include USB recording, re-amp, ECO and the EXP / FS jack with its targets.
  They are read back and one the unit did not take is named; the unit does not report the EXP
  target, so that one is only sent.

See
[docs/smart-box.md](https://github.com/fgbona/OpenSonicX/blob/main/docs/smart-box.md).

### Matribox II Pro

The same server reads and edits a Matribox II Pro. `which_pedal` says which pedal is plugged in.

- Reading: `matribox_get_preset`, `matribox_list_presets`, `matribox_list_models`,
  `matribox_list_irs`, `matribox_list_captures`.
- Editing the loaded preset live: `matribox_set_param`, `matribox_set_module_on`,
  `matribox_set_model`, `matribox_add_block`, `matribox_remove_block`, `matribox_move_block`,
  `matribox_select_preset`, and `matribox_build_tone`, which builds a whole chain in one call
  ("Appetite for Destruction rhythm tone"), picking models by the real gear they are based on.
  `matribox_save_preset` stores it with `confirm` repeating the slot label (e.g. `"58D"`) after
  a backup to `~/.pocket-master-editor/backups`.
- Whole presets: `matribox_export_preset` writes the loaded preset or a slot as a `.prst` (the
  format of Sonicake's own app) in `~/.pocket-master-editor/presets/matribox`,
  `matribox_import_preset` stores one in a slot you confirm, and `matribox_restore_backup` puts
  a backup back into its slot. Import and restore send the whole preset in one write, as the
  official app does (chain, parameters, knob, expression-pedal and footswitch assignments,
  volume and tempo), and the unit keeps it in that slot at once; the slot is backed up first.
  Checked on one unit so far, the official app's write and ours (the same data, uncompressed).
- `matribox_backup_all_presets` keeps all 240 presets in one file in
  `~/.pocket-master-editor/backups` and `matribox_restore_all_presets` writes them back
  (`confirm: "ALL"`; all 240 are backed up first unless `backup: false`). The unit only shows
  what a slot stores once it is loaded, so these load slots in turn: unsaved edits of the loaded
  preset are lost.
- Live controls: `matribox_get_assignments`, `matribox_set_volume`,
  `matribox_assign_footswitch`, `matribox_assign_expression`,
  `matribox_set_expression_range` (decoded from the official app), and the manual's MIDI
  Control Changes `matribox_tuner`, `matribox_tap_tempo`, `matribox_set_bpm`,
  `matribox_looper`, `matribox_drum`, `matribox_ctrl`, `matribox_quick_knob` (on the unit's MIDI
  channel, default 1; its MIDI In Source must include USB). The model list is built in.
- `matribox_get_global_settings` reads the device-wide settings (input, footswitch mode, Global Tempo,
  MIDI, USB audio, the EXP 2 jack) and the global EQ. It only reads: they are changed in the editor or on
  the unit.
- `matribox_load_ir` loads a WAV from `~/.pocket-master-editor/irs` into user IR slot 1..20,
  converted the way the official editor does it and rebuilt byte for byte from its uploads;
  `confirm` repeats `IR<slot>` and an occupied slot is only overwritten with `replace: true`.
  `matribox_upload_clone` writes a NAM capture (found with `search_tone3000`, or a `.nam` in
  `~/.pocket-master-editor/nams`) to a CLONE slot, converted and checked first; `confirm`
  repeats `CLONE<slot>` and an occupied slot is only overwritten with `replace: true`. Also
  `matribox_set_drums`, `matribox_assign_ctrl`, `matribox_assign_quick_knob`,
  `matribox_set_footswitch_function`, `matribox_rename_ir` and `matribox_rename_clone` (renames a
  filled CLONE slot 1..10; the capture and its type stay). See
  [docs/matribox.md](https://github.com/fgbona/OpenSonicX/blob/main/docs/matribox.md).

### How you play (rig, guitar, capture types)

The editor's assistant knows whether you play into a real amp's FX return ("without cab
simulation"), your guitar and what each Matribox capture holds. This server cannot read the
editor's settings (they live in the browser, and the server owns the MIDI port while it runs), so
it keeps its own in `~/.pocket-master-editor/player.json`:

- `set_rig`: `rig` (`full`, the default: headphones, PA or interface; or `amp-return`) and `gear`
  (your guitar as text, `''` clears it). No pedal needed.
- `matribox_set_capture_kind`: what CLONE slot 1..10 holds (`amp`, `full-rig`, `pedal`, `unknown`),
  kept by the slot's name (a renamed or replaced capture is unknown again).

`get_preset`, `smart_box_get_preset` and `matribox_get_preset` report them. With `amp-return` the
edit tools refuse what the editor's assistant refuses, before anything is sent: turning on,
adding or swapping the model of a CAB or IR, and turning on, adding or switching to a full-rig
capture. Nothing set refuses nothing.

Tested on firmware V1.3.3 (Pocket Master), V1.0.6 (Smart Box) and V1.2.2 (Matribox II Pro). Source, protocol notes and the web editor:
<https://github.com/fgbona/OpenSonicX>.

## License

MIT
