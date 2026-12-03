# sonicake-opensonicx-mcp

An MCP server that lets an AI assistant shape the sound of a **Sonicake
Pocket Master** guitar pedal over USB: "build the Black Album rhythm tone on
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
`copy_preset` and the Smart Box save) with `OPENSONICX_PROTECTED_SLOTS`, a range or
a list of user slots (`P01-P04`, `P01,P02,P05`). Unset, nothing is protected. A
protected slot is refused with nothing sent, and an invalid value stops the server
at startup.

```sh
claude mcp add opensonicx -e OPENSONICX_PROTECTED_SLOTS=P01-P04 -- npx -y sonicake-opensonicx-mcp
```

Claude Desktop and other clients: run `npx -y sonicake-opensonicx-mcp` as
a stdio server.

npm may warn that `@julusian/midi` has an install script that was not run;
that script only compiles the MIDI library when no prebuilt binary exists,
and macOS and Linux have one.

## What it does

- Reads the loaded preset, the 100 preset names and every model of the
  pedal, with the real gear each model is based on (from the Pocket Master
  manual) and its parameters.
- Edits by name (parameters, block on/off, models including user IRs and
  captured NAM profiles, chain order, volume), live in the edit buffer.
- Builds a tone from a reference (an artist, a record, a song) in one step.
- Saves to a user slot only with a confirmation naming the slot, after
  backing the slot up to `~/.pocket-master-editor/backups`;
  `restore_backup` undoes a save.
- Keeps approved tones as preset files with notes in
  `~/.pocket-master-editor/presets` and reuses them.
- Sonicake Matribox II Pro (the `matribox_` tools): reads
  and edits the loaded preset, builds a whole tone, saves with a confirmation
  after a backup. `matribox_export_preset` and `matribox_import_preset` move
  presets as `.prst` files (the format of Sonicake's own app) in
  `~/.pocket-master-editor/presets/matribox`; `matribox_restore_backup` puts a
  backup back into its slot. Both store the whole preset in a confirmed slot
  in one write, as Sonicake's own app does (chain, parameters, knob,
  expression-pedal and footswitch assignments, volume and tempo), after a
  backup of that slot.
  `matribox_load_ir` loads a WAV from `~/.pocket-master-editor/irs` into user
  IR slot 1..20 (confirmed; an occupied slot only with `replace: true`).

Tested on firmware V1.3.3. Source, protocol notes and the web editor:
<https://github.com/fgbona/OpenSonicX>.

## License

MIT
