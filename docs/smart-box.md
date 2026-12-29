# Sonicake Smart Box (QME-20): live edits, storing presets, settings and IR / capture slots, with readback

Status: **supported** (2.0.0, after the phases "read-only support", "live edits with readback", "storing
presets", "settings" and "IR and capture slots"). The web editor opens a Smart Box, reads it, follows it, and
sends it only the writes below, each read back from the unit, through the same frames and flows the
Pocket Master editor uses. The two destructive commands (slot clear, factory reset) go out only through
their dedicated link methods after a typed confirmation. Everything else stays refused. The plan and the desk research that came before the
unit are in [smart-box-2.0.md](smart-box-2.0.md).

## What is allowed and what is refused

| Allowed (each read back) | Refused, disabled in place with the reason |
|---|---|
| User IR upload `11 21` and rename `11 22`, capture upload `11 25` and rename `11 26`, slots 1..5; names read back (below) | Any firmware or bootloader message (never) |
| Deleting a slot: IR clear `11 23`, capture clear `11 27`, slots 1..5, only through `link.clearSlot` (`clearUserIr` / `clearUserProfile`) after typing the slot's label (`IR2`, `PROFILE1`); names read back | The clears on any other path (`edit`, `presetOperation`, `upload`) |
| A knob on the edit buffer: `11 48` module 0..9, alg 0..7, f32 (module 9: the knobs of a capture) | |
| Block on/off: `11 49` module 0..8, 0/1; amp-mode switch: `11 49` module 9, 0 (normal) / 1 (capture mode) | |
| Factory reset `11 3F`, only through `link.factoryReset` after typing `RESET` in Global options (as on the Pocket Master) | The reset on any other path |
| Model swap within a module: `11 47` module, module, code, the code a model of that block in the Smart Box catalog; module 9: the code of a capture (the AMP picker lists the occupied capture slots by name) | Battery-only and unidentified globals records |
| Chain order (drag and arrows): `11 44` nine modules + `09`, DRV-AMP-IR-EQ together | |
| Preset volume: `11 42 01 20 01 00` v, v 0..100 | |
| Loading a preset slot: `11 43` index 0..99, with the "Discard and load" question over unsaved edits | Sync/Trail switches not yet checked on the unit (below) |
| Save to a user slot and rename: `11 4A` index 0..49, a 1..10 character printable name, `00 00 00` | |
| Copy: `11 4B` destination 0..49, source 0..99, not the same | Any save or copy into F01..F50 (factory slots are never written) |
| Organize (setlist reorder) and Restore from a Backup: the save path above, slot by slot | |
| Import a preset file into the edit buffer (then Save…): the live edits above | |
| Undo / Redo / Revert (live edits and a `11 43`) | |
| Preset BPM: `11 42 02 20 01 00 lo hi`, 40..260; read back from the edit buffer's record `0x2002` | |
| Global settings: `11 11 a0 a1 00 00 int32` for master 0..100, input / FX rec / monitor / BT rec -20..20, USB recording 0/1, re-amp 0/1, ECO 0/1, boot protection 0/1, EXP/FS type 0..2, backlight 0..10; read back from `12 10` | Battery-only (`06 02`) and every unidentified globals record (`02 01`, `01 02`, `03 04`, `08 04`, `09 04`, the firmware record) |
| EXP/FS targets: `11 17 01 v` (0..7), `11 16 00|02|04 v` (0..17); the footswitch ones are read back from the `12 10` record `08 04` | The EXP target is sent but **not** read back: where the unit keeps it is unknown |
| Footswitch per block: `11 4D switch module on`, switch 0/1, module 0..8, on 0/1; read back from the edit buffer's group `0x0003` | Footswitch for module 9 (amp mode) |
| Tuner: the Control Change `B0 3A 7F` / `B0 3A 00`; not read back (the unit does not report it) | Any other Control Change |
| Tap tempo and the footswitch presses: `B0 46 7F`, `B0 47 7F` (FS1), `B0 48 7F` (FS2), checked on the owner's unit (2026-12-02); the unit reports the new BPM (`12 42`) or the blocks it switched (`12 49`). The footswitch mode: `B0 1D 00` (Preset), `B0 1D 7F` (Stomp), checked 2026-12-22; no message with the current mode is known | The same controllers with another value or channel |
| Looper and metronome (`POCKET_PRACTICE`, the Practice tab): CC 59, 62, 67, 93 at 0 or 127; 60 and 64 at 127; 65, 66 and 95 at 0..100; 94 at 0..9, all on channel 1, checked on the owner's unit (2026-12-22); the unit reports nothing back | Any other value; CC 61, 63 and 92; rhythms from 10 up (the unit ignores 10, 11 and 20, tried 2026-12-22) |

No test-phase notice is shown any more (2.0.0). A write refused by the allowlist reads "Smart Box: the
editor never sends this write to this pedal. Nothing was sent to the pedal."

TONE3000 installs use the Pocket Master's flow (search, pick a model, pick the slot and name, "Replace"
confirmation over an occupied slot) and add no write: the downloaded WAV or converted `.nam` goes out
as the same `11 21` / `11 25` upload blob through `isSmartBoxUpload`, with session `12 30` and the names
read back. Like the Pocket Master, nothing is selected afterwards: pick the IR on the IR block, or the
capture in the AMP model list (which switches to capture mode). Unconfirmed on the unit until the
checklist in the PR is run.

### Confirmed on the unit (2026-12-02, checklist I0-I9)

- IR upload (`11 21`, 112 packets, notice `12 1B 04`) and rename (`11 22`), capture upload (`11 25`, 146
  packets, notice `12 1B 03`) and rename (`11 26`) work and persist after a power cycle; the IR plays and
  the capture name list updates (`12 24`).
- A stored capture is played only when the AMP block is in capture mode (edit-buffer on/off mask bit 9,
  module 9 = `0x0F00000N` for capture N+1). Switching it on the unit sends the notice `12 49` module 9
  (value 1), confirmed reachable; the editor follows it and shows the capture by its slot name, with the
  capture icon. The editor switches it too: `11 49` module 9 (0/1) and `11 47` module 9 are allowed (2026-12-02,
  owner's approval), picking a capture in the AMP picker sends the mode switch, then the capture's code, read
  back; picking a normal amp switches back to normal mode.
- The exported log held no `11 23`, `11 27`, `11 3F` or firmware/bootloader frames.

### The guard is an allowlist in the core

`POCKET_PROFILES['smart-box'].writes.allows` is `isSmartBoxWrite` (`packages/core/src/profile.ts`):
a frame passes only when it is a single-packet set command with a good CRC whose type is one of
`11 48`, `11 49`, `11 47`, `11 44`, `11 42 01`, `11 42 02`, `11 43`, `11 4A`, `11 4B`, `11 4D`, `11 11`, `11 16`, `11 17`, with that type's exact
payload length and in-range values: module, alg, on/off, a model code the Smart Box catalog lists for
that block (so TWD-P 1x10 or any unknown code is refused), a valid chain, volume 0..100, preset
index, a user-slot destination (P01..P50) for a save or copy, and a name exactly as `encodeName`
writes it. Anything not listed is refused, so a new builder elsewhere in the code can
never reach the unit by accident. The Control Changes are matched byte for byte: the tuner (`B0 3A 7F` / `B0 3A 00`), tap tempo and FS1 / FS2 (`B0 46 7F`, `B0 47 7F`, `B0 48 7F`), the footswitch mode (`B0 1D 00`, `B0 1D 7F`), and the looper and metronome (`isPracticeMessage`). `PocketMasterLink` checks it at every write path (`edit`,
`presetOperation`, `upload`, `setTuner`, `press`, `practice`, `factoryReset`) before anything is queued, and again in the
transmit path as the last line of defence. The refusal is `Smart Box: this write is still blocked in
this test version. Nothing was sent to the pedal.` The Pocket Master's profile has no allowlist (`writes: null`) and behaves as before.
`link.allows(bytes)` lets the editor check a whole Undo step before it queues any of it.

The IR and capture slot writes are not single frames (a blob sent in 19-byte chunks, each
acknowledged), so they have their own allowlist, `isSmartBoxUpload(blob, domain)`
(`POCKET_PROFILES['smart-box'].writes.uploads`). `upload` checks the whole blob before anything is
queued; the transmit path then lets through only the chunk frames `upload` built from that blob (and
still refuses any other multi-packet frame). Exact shapes, as `irUploadBlob`, `irRenameBlob`,
`profileUploadBlob` and `profileRenameBlob` build them:

| Blob | Length | Header (after `11 xx`) | Slot | Name | Data | Flash-write domain |
|---|---|---|---|---|---|---|
| IR upload `11 21` | 2122 | `00 00 00 00 slot 00 10 0A` | byte 6, 0..4 | 64-byte field, 1..10 printable, zero padded | 512 x int32 LE, each within int24 | `12 1B 04` |
| IR rename `11 22` | 22 | `slot 00 10 0A` | byte 2, 0..4 | 16-byte field, 1..10 printable | none | `12 1B 04` |
| Capture upload `11 25` | 2770 | `00 00 00 00 slot 00 00 0F` | byte 6, 0..4 | 64-byte field, 1..15 printable | upload .clo: 2696 bytes, `VTSI`, size 2696, 512 arrayB taps, CRC-16/MODBUS good | `12 1B 03` |
| Capture rename `11 26` | 22 | `slot 00 00 0F` | byte 2, 0..4 | 16-byte field, 1..15 printable | none | `12 1B 03` |

Slot byte 0..4 is the unit's IR 1..5 / capture 1..5: the slot-name replies `12 20` / `12 24` read
from the unit are 87 bytes, 5 slots each (probe 2026-12-01), the same as the Pocket Master's. A blob
in the other domain, one byte longer or shorter, any header byte changed, a slot 5..255, an empty,
too long or non-ASCII name, a sample beyond int24 or a .clo with a wrong header or CRC is refused.

Why the same blobs as the Pocket Master's (SonicMaster, MIT, at 931a68f, which treats the Smart Box
as the full device):

- `app/lib/protocol/ir_upload_frame.dart:5-7` describes the IR upload as "for the Sonicake Smart Box";
  lines 21-25 give 44.1 kHz and 512 taps, lines 43-44 slots 0..4, lines 85-92 the 22-byte rename.
- `app/lib/protocol/clo_upload_frame.dart:7-15` and `app/lib/protocol/clo_codec.dart:51-54`: the
  capture upload is one format, a 2696-byte .clo with 512 arrayB taps, with no per-device branch; the
  only per-device data in SonicMaster is the effect list (`app/assets/data/device_capabilities.json`,
  `"smartBox": { "effects": null }`, used by `app/lib/ui/module_editor.dart:47` alone).
- `app/lib/device/device_service.dart:95-103` and `105-140`: one upload routine and the same commit
  notices (`…0B0004` IR, `…0B0003` profile) for both pedals; `187-200`: the `12 30` session first.
- `README.md:80` and `104`: five User Profile and five User IR slots.

So capture upload is enabled on the Smart Box with the Pocket Master's format; neither SonicMaster nor
our captures show a difference. If the unit does not report the flash write (`12 1B 03`/`04`), the
editor says it was not saved; the owner's hardware check (I0-I9, in the PR) settles it.

### Readback

- **Live edits.** Every knob, on/off and model edit sent to a Smart Box is remembered (the latest
  per parameter, block or model; a model swap drops the knob edits of that block before it). Once the
  editor has been quiet for 400 ms (a knob drag sends many values) it reads the edit buffer (`12 41`)
  and checks each remembered edit on its own field: the parameter's value, the block's on/off, the
  module's model code (`editsNotTaken` in `packages/core/src/edit.ts`). A model swap is not failed by
  the unit's own defaults for the new model's parameters. If an edit went out while the read was in
  flight, that read is dropped and the next one checks everything. On a mismatch the screen takes
  what the unit holds and the error names what did not take, e.g. "Smart Box: a unidade não aceitou
  DLY Time, AMP model. A tela mostra o que ela tem agora; nada foi reenviado." Nothing is retried.
- **Chain order, preset volume, BPM and footswitches.** Checked like the live edits: the whole order,
  the volume value, the BPM (record `0x2002`), and the block's bit in the FS1 / FS2 mask (group `0x0003`).
- **At most 3 blocks per footswitch (confirmed on the unit, 2026-12-01).** With FS1 already on DRV, AMP and
  DLY, `11 4D 00 08 01` (RVB on FS1) was acknowledged and not taken (readback showed it unset). The limit is
  `SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH` (`POCKET_PROFILES['smart-box'].maxBlocksPerFootswitch`, 3). The core
  refuses a fourth block before building any frame (`editToCommands` / `applyEdit`, "FS1 already controls 3
  blocks (the Smart Box maximum); nothing was sent"), and the block's FS1/FS2 toggle is disabled with a tooltip
  when that footswitch is full and the block is not on it. Taking a block off, or using the other footswitch,
  is unaffected.
- **Copy readback.** After `11 4B` the unit can still be committing the slot when it is first read back (P01 to
  P32 failed the check once; pressing Copy again passed). The source is read once; if the destination differs
  it is read again up to 3 times, 300 ms apart (`COPY_READBACK_RETRIES`, `COPY_READBACK_RETRY_MS`), and
  the copy is named as failed only if it still differs.
- **IR and capture slots** (`uploadUserIr`, `uploadUserProfile`, `renameUserIr`, `renameUserProfile`,
  the Pocket Master's flow): the session `12 30`, the slot names (`12 20` or `12 24`), the chunks (each
  acknowledged with `14 08 00`, a dropped acknowledge sends the chunk again up to 10 times), the
  flash-write notice `12 1B 04` (IR) or `12 1B 03` (capture), then the names again: the slot must report
  the new name, or the error names what it reports instead. The panel then reads both name lists again.
  An occupied slot (or names not read yet) needs the "Replace" confirmation before Install is enabled.
  There is no backup of the slot: the unit has no query that sends an IR or a capture back (neither the
  official tool nor SonicMaster has one), so the dialog says to keep the file.
- **Settings.** Before the first write of a batch the editor reads `12 10`; once it has been quiet
  400 ms it reads it again and `globalsNotTaken` checks that every written setting holds its value and
  that every other record is byte for byte as it was. Settings are written one record at a time (`11 11`
  carries one record), so the 107-byte reply round-trips unchanged except the edited fields by
  construction, and the check proves it on the unit. A setting that did not take is named ("Smart Box:
  não aplicado: Master."), a record that moved on its own is named by address ("08 04"), the open dialog
  shows what the unit holds, nothing is sent again. The footswitch targets are in the
  reply (record `08 04`). The EXP target and the tuner are not reported, so those two are sent and
  cannot be read back.
- **Save and rename** (`saveToSlot`, the Pocket Master's flow): the target slot is read without
  loading it (`12 4F`) and kept in Backups first (a backup the browser will not keep stops the save),
  then `11 4A`, then the names are read until the slot has the new one, the slot is loaded and its
  edit buffer compared with what was edited, and, on the Smart Box only, the stored slot (`12 4F`) is
  read again and compared with that buffer. A rename is a save of the loaded slot under a new name.
- **Copy**: on the Smart Box the destination is backed up first (`backupStoredSlot`), then `11 4B`,
  then both stored slots are read and compared.
- **Organize and Restore**: each changed slot is backed up first, then written with the save flow
  above. Slot backups read from a Smart Box carry `"pedal": "smart-box"`; the core refuses to restore
  one into a Pocket Master or the other way round ("P48 is a backup of a Smart Box, not of this
  pedal; nothing was restored.").
- **Import.** A Smart Box preset file is decoded in the Smart Box catalog. A Pocket Master file
  (`.json` or `.prst`) is not taken as is: it opens the conversion (Pocket Master to Smart Box),
  which maps models the Smart Box lacks (TWD-P 1x10 and the rest) and only then offers "Load into the
  edit buffer". `loadIntoEditBuffer` refuses a preset of the other pedal and any model its catalog
  does not list before anything is sent, and the allowlist refuses an unknown model code again on
  the wire. The edit buffer is read back; Save… then stores it as above.
- **Preset load and Revert.** After `11 43` and its acknowledge, the editor reads the current preset
  (`12 43`) and must find the requested slot, then reads the edit buffer and the stored slot (`12 4F`)
  and compares them (`diffPresets`). Either failure names the slot and what differs; nothing is sent
  again.

### Sync/Trail switches: enabled for testing, to confirm on the unit

The overlay's Sync and Trail switches came from SonicMaster and the official QME-20 data. Only the
reverbs' Trail and Sweep's S-Sync/D-Sync/Trail were checked on the unit (2026-12-01). Every other
Sync/Trail switch, including the Analog delay's (`0x0B000014`, added by analogy), is **enabled for
testing, to confirm on the unit** (owner's approval, 2026-12-02): it is written as an ordinary
`11 48 module alg f32` frame, read back like any knob, and a switch the unit does not take shows the
usual "the unit did not take DLY Sync" notice. The earlier refusal (`isUnconfirmedParam`,
`confirmedSwitches`) is gone. The risk it covered stays: a wrong alg writes another parameter of the
model (the Pocket Master's #55), so the alg numbers are the overlay's and the allowlist still takes
only `alg < 8` on modules 0..9. Hardware checklist: for each delay and modulation model with Sync or
Trail, toggle each, confirm the unit changes and no "not taken" banner appears, list any that fail,
export the SysEx log.

Tempo divisions (owner's unit, 2026-12-02): with Sync on, the unit stores the parameter the switch
controls (a delay's Time, a modulation's Rate, Sweep's S-Rate for S-Sync) as a division index, 4.0 =
1/4 right after Sync on; with Sync off it holds ms again. The firmware V1.0.6 lists the divisions
1/1, 1/2, 1/2D, 1/2T, 1/4, 1/4D, 1/4T, 1/8, 1/8D, 1/8T, 1/16, the Matribox's table in the same order,
so the editor shows a synced Time or Rate as that list and writes the index. The Rate of the
modulations is treated the same way by analogy, still to confirm on the unit.

Unconfirmed models: of the 36 models the overlay adds, the unit has shown Supero 2 OD (P02), Echo
and Bass 4x10. Swapping to the others is allowed (the frames are SonicMaster's, captured on a Smart
Box) and read back, so a model the unit lacks shows as "did not take AMP model".

### The tone assistant

The AI tab (and the desktop app's AI connection) is enabled on the Smart Box. It is the Pocket Master's
assistant over the Smart Box's own catalog: the first message and `list_models` offer only the models
the Smart Box has (`smartBoxCatalog`, the overlay), and a model the unit lacks (TWD-P 1x10, say) is
refused before anything is sent. The assistant's tools build the same edits as the knobs and pickers
(`param`, `on`, `model`, `chain`, `volume`) and the editor sends them through the one path above: every
frame is checked against `isSmartBoxWrite` and the edit buffer is read back, with the "did not take" banner when the unit kept something else. Loading a preset
(`select_preset`) goes through the Discard question and the load check, and `save_preset` only opens
the Save dialog (a user slot, P01..P50, backed up first) for the person to confirm. Its `edit_preset` also
takes `footswitch` (FS1/FS2, a block and on/off) and `bpm` (40..260) changes; the
three-blocks-per-footswitch rule (`SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH`) applies, and `applyEdit` refuses a fourth block before a frame is built. No new frame type.
The tests use scripted fakes: no key, no provider call.

The MCP server drives the Smart Box with the `smart_box_` tools (`get_preset`, `list_presets`,
`list_models` (grouped by sound type), `edit_preset`, `set_controls` (FS1/FS2 block assignment), `undo_edit`, `select_preset`, `revert_preset`, `save_preset`, `copy_preset`, `load_ir`, `load_nam`, `install_tone`, `rename_slot`, `set_tuner`, `looper`, `metronome`, `get_global_settings`, `set_global_settings`): the
Pocket Master's session over the Smart Box's ports and profile, so the same catalog and the same link
allowlist apply; `smart_box_edit_preset` reads the edit buffer back and names an edit the unit did not
take, and `smart_box_save_preset` needs the slot label as `confirm` and backs the slot up first and refuses the slots listed in `OPENSONICX_PROTECTED_SLOTS` (none by default; the Pocket Master tools honour the same list). To keep your own tones safe, set it when adding the server, for example `claude mcp add opensonicx -e OPENSONICX_PROTECTED_SLOTS=P01-P04 -- npx -y sonicake-opensonicx-mcp`; the value is a range (`P01-P04`) or a list (`P01,P02,P05`), and an invalid value stops the server at startup. `smart_box_copy_preset`
asks for the same confirmation and backup and honours the same list; `smart_box_load_ir` and `smart_box_load_nam` ask for `IR<slot>` / `PROFILE<slot>`, and for `replace` on an occupied slot; `smart_box_install_tone` does the same with a TONE3000 model, under the sign-in shared with the Pocket Master's tools, and `smart_box_rename_slot` renames a loaded IR or capture slot (`11 22` / `11 26`). `smart_box_set_global_settings`
writes only the records in `SMART_BOX_GLOBAL_LIMITS` and the EXP/FS targets, then reads them back (the unit does not report the EXP target). Slot deletes, the factory reset and file import are web-editor only (the
MCP has no factory reset for either pedal). The Pocket Master tools match
only "Pocket Master" ports and never open the Smart Box.

## Protocol facts confirmed on the unit (firmware V1.0.6)

Source: the owner's read-only probe on 2026-12-01 (`apps/mcp/scripts/probe-pedal.ts`, report kept
locally, not in the repo) and a receive-only listen while the owner used the unit. Nothing was sent
to the unit but the read queries below.

| Item | Smart Box V1.0.6 | Pocket Master V1.3.3 (probes 2026-11-22/23) |
|---|---|---|
| USB MIDI port | `Smart Box` | `Pocket Master` |
| Unsolicited traffic on a quiet port (3 s) | none | none |
| Framing, CRC, multi-packet replies | identical | — |
| Globals `12 10` | **107 bytes**, firmware record `01 01` = V1.0.6 | 71 bytes |
| Extra globals records | `06 04` (re-amp), `04 02` (ECO), `01 05` (EXP/FS type), `08 04` (6 bytes, the footswitch targets), `09 04` (2 bytes), `06 02` (battery-only, per SonicMaster) | absent |
| Backlight `03 02` | 5 | 100 (scale may differ: to confirm) |
| User IR names `12 20` / capture names `12 24` | 87 bytes each, 5 slots | same |
| Preset names `12 40` | 2002 bytes, 100 names | same |
| Edit buffer `12 41` | 476 bytes, decoded by `decodePreset` | same size |
| Current preset `12 43` / modified `12 45` | 4 / 3 bytes | same |
| Stored preset `12 4F` | **508 bytes** (P02), same sound as the edit buffer | 496 bytes |
| Session `12 30` | answered with `11 30 01 00` | answered the same way |

Notes:

- **12 30 is answered**, on both pedals, with a set-type frame `11 30 01 00` (what SonicMaster
  expects). The probe and `enterSession` wait for a `12 30` reply, so the probe reported "no reply".
  It is not a Smart Box tell. The IR and capture slot writes open the session first, as on the Pocket
  Master; `enterSession` goes on after that reply's one-second wait.
- The stored-preset reply is 12 bytes longer: one more record, tag `0x0004`, 8 bytes
  (`01 00 00 00 01 00 00 00` on P02). Meaning unknown; `decodePreset` skips it.
- The edit buffer ends with record `0x0003` (8 bytes). On the Pocket Master it is all zeros; on the
  Smart Box's P02 it is `04 00 00 00 80 01 00 00`. It is probably the per-block footswitch masks
  (FS1 = bit 2, DRV; FS2 = bits 7 and 8, DLY and RVB; SonicMaster reads FS masks from the dump
  tail). Not decoded yet: to confirm on the unit.
- P02's AMP is effect code `0x07000028`, SonicMaster's "Supero 2 OD", a model the official app's
  1.3.0 data does not list. So firmware V1.0.6 has at least part of SonicMaster's larger catalog.

Notices the unit sent on its own (receive-only listen), all decoded by the existing code:
`12 1B 01 …` then `12 43 <index>` on a preset switch, `12 48` on a knob, `12 45 01` when edited,
`12 49` on a block switch. Nothing was seen for the tuner or the drum machine.

What the editor does with them (`notifyRef` in `usePocketMaster.ts`, `decodeNotification` in `notify.ts`),
pinned by e2e tests that count the frames the simulated unit receives:

| Notice | Editor | Frames sent |
|---|---|---|
| `12 48` knob, `12 49` block switch | applied to the screen at once (`applyEdit`) | none |
| `12 45 xx` modified flag | shown, nothing else | none |
| `12 43` preset switch | one re-read after 250 ms of quiet (`12 43`, `12 41`, `12 45`); a burst of switches is one re-read | 3 |
| `12 47` model swap, `12 49` on the capture module | one re-read (the unit applies model defaults) | 3 |
| `12 44` chain reordered on the unit, `12 1B 01` (or any `12 1B` kind other than the flash-write notices `02`/`03`/`04`) | one re-read of the edit buffer (`12 41`) after 250 ms of quiet; a burst is one read. The `12 44` payload layout is unconfirmed (assumed as the `11 44` write: nine block ids and `09`); it is written to the debug console as `chain order ...` and the raw frame is in the SysEx log | 1 |
| `12 4E mask` footswitch toggle in stomp mode (FS1/FS2 flipping the blocks assigned to them) | applied to the screen at once (`applyStates`), so quick presses all show, then one re-read of the edit buffer (`12 41`) after 250 ms of quiet as the check; a burst is one read. The u32 LE is the whole block on/off mask, laid out like the dump's `0x3001` record (bit n = module n): on the unit (2026-12-02) FS1 flipped bit 1 (FX1, `BF 01` to `BD 01`) and FS2 flipped bits 6, 7, 8 together (FX2, DLY, RVB, `BD 01` to `7D 00`); on 2026-12-23 FS1 flipped bit 2 (DRV, `BD 01` to `B9 01`) | 1 |
| `12 1B 02`/`03`/`04` flash-write notices, anything else | ignored (the IR and capture flows consume `03`/`04`) | none |

The re-reads of the editor's own writes (the 400 ms `12 41` read-back, plus the re-read after its own
model or chain edit) are separate and stay. `12 4F` is read only by save, copy, Organize and load checks, never by a notice.

## Catalog

`packages/core/src/catalog-smart-box.json` is an overlay on the Pocket Master catalog
(`smartBoxCatalog` in `catalog.ts`): models removed, models added, and switches added to shared
models. Sources: SonicMaster's effect library and prebaked model-swap frames (the 36 models it adds,
with their parameters), and the official Sonicake Manager 1.3.0 `qme20` data for the facts it holds
(names, slots, ranges, codes; no descriptions copied). Where the two disagree, the unit decided,
**checked on the unit (fw V1.0.6, 2026-12-01)**:

| Item | SonicMaster | Official QME-20 | On the unit (used) |
|---|---|---|---|
| IR `0x0A000002` TWD-P 1x10 | kept | absent (replaced by Bass 4x10 `0x0A00001E`) | confirmed: Bass 4x10, no TWD-P 1x10 |
| DLY `0x0B000001` | "Echo" | "Analog" | **Echo** (SonicMaster was right; the official data mislabels it). The unit set to Analog sent `0x0B000014` |
| DLY `0x0B000014` (Pocket Master's Analog) | kept as Analog | absent | **Analog**, with Sync and Trail |
| Reverb Trail | none | Trail on every reverb (Room/Hall/Church/Spring alg 3, Light/Ocean 2, Air/Plate 1/Plate 2/Dream 6) | confirmed |
| Sweep delay switches | Trail 5, Sync 6 | S-Sync 5, D-Sync 6, Trail 7 | confirmed |

Added on top of the Pocket Master: FX1/FX2 Fullchor, Phaser ST, Crystal Chorus, C-Wah, Whirlcho, Jet,
Flanser, Phaser M, Vibrato ST, BBD Phaser, Lofi Vibrato, Flanger ST; AMP Doctor CL/OD, Flyman B1,
Calif IIC+/Star CL/Bass/IV LD, Supero 2 OD, Bog SV CL, Bog XT M, Superb CL/OD, Brit 900/50, Dizzy VH+,
Tanger R100; IR Bass 4x10; DLY Flash, Damage, Flutter, Glost, Dark, Shiny, Echo. Sync switches on the
modulation models and Sync/Trail on the delays (the alg numbers agree between the two sources except
Sweep). The Pocket Master catalog is unchanged.

A decoded preset carries `pedal: 'smart-box'`, so its models and parameters resolve in the Smart Box
catalog everywhere (notices, edits, conversion). Preset files carry it too (`"pedal": "smart-box"`);
the Pocket Master editor refuses such a file as its own and offers the conversion instead.

## Refused by both allowlists (the tests assert `11 3F`, `11 23` and `11 27` by frame and as upload blobs, every slot, and sweep every other command id)

| Command | How it leaves the link, if at all | Why |
|---|---|---|
| Factory reset `11 3F` (`F0 04 0B 00 01 00 00 00 02 01 01 03 0F F7`) | only `link.factoryReset`, after `RESET` is typed; never from the MCP | wipes every preset and setting, the unit reboots. Owner's experience: a factory reset over Bluetooth hung the unit (use USB) |
| User IR clear `11 23` (6-byte blob `11 23 slot 00 10 0A`, one packet) | only `link.clearSlot`, after the slot label is typed | empties the slot. SonicMaster saw the Pocket Master then refuse IR writes until a power cycle; the owner's Pocket Master did not. Unconfirmed on the Smart Box |
| Capture clear `11 27` (6-byte blob `11 27 slot 00 00 0F`, one packet) | only `link.clearSlot`, after the slot label is typed | same mechanism; unconfirmed on the Smart Box |
| Firmware update / bootloader | never | the official app's native library (`deviceStartBoot`, `deviceStartUpdate`); could brick the unit |
| Battery-only `11 11 06 02` and the unidentified globals records | never | meaning not confirmed on the Smart Box |

Owner's experience (2026-12-01): importing a Pocket Master preset into the Smart Box with the
official app froze the unit; the factory reset over Bluetooth hung; the physical reset button
underneath the unit recovered it. This is why a Pocket Master preset never reaches the Smart Box
raw: it is converted first, every model code is checked against the Smart Box catalog, and only
live edits of known models are sent.

## Open questions

1. ~~TWD-P 1x10, Analog `0x0B000014`, Echo/Analog naming~~ Confirmed on the unit (2026-12-01, fw V1.0.6):
   `0x0B000001` is Echo and `0x0B000014` is Analog; no TWD-P 1x10, Bass 4x10 present.
2. ~~Reverb Trail, Sweep switches~~ Confirmed on the unit: reverbs have Trail; Sweep has S-Sync, D-Sync and Trail.
   Still open: are all 36 SonicMaster models on the unit (P02's Supero 2 OD is)?
3. ~~`0x0003` record~~ Confirmed: P02's record `0x0003` = FS1 DRV, FS2 DLY+RVB, so the masks decode as suspected. Still open: the stored preset's extra `0x0004` record.
   The owner's S1-S10 checklist passed and the SysEx log showed only `12 xx` reads.
4. ~~What does the global `08 04` hold?~~ The footswitch targets: single FS, dual FS 1 and dual FS 2, u16 each (#340).
   Still open: what `09 04` holds (it stays read-only) and where the unit keeps the EXP target (#425).
   The allowlist takes backlight 0..10 because the unit reports 5, a guess to confirm (H3).
5. The tuner Control Change (CC 58) works on the Smart Box (owner's check, 2026-12-02) and the unit sends
   nothing back. No notice came for the looper or the drum machine either when they were driven by Control Changes (2026-12-22).
   Do `11 42 02` (BPM), `11 4D` (footswitch), USB recording mode and re-amp take on the Smart Box (the
   Pocket Master ignores all four)? All of it is in the owner's checklist H0-H9 (PR for this phase).
6. Bluetooth MIDI name (`Smart Box BLE`?) is still open. ~~Does the Bluetooth link behave like USB?~~ Yes
   (owner's hardware test, 2026-12-04, fw V1.0.6): over Bluetooth the unit answered every query as over
   USB: names `12 40` (about 18 BLE packets in about 1 s), globals `12 10`, current preset `12 43`, and
   `12 41`/`12 45`/`12 20`/`12 24`. Replies took 40-90 ms over BLE versus 10-20 ms over USB. Once the BLE
   link went silent while still "connected" (`12 40` and `12 10` both got no answer after 3 tries); it
   could not be reproduced, and the idle heartbeat (#354, GET `12 43` every 5 s) now detects such a silent
   link. Switching the unit off over BLE fires `gattserverdisconnected` at once; since #357 the app
   returns to the start screen.
7. ~~Live edits with read-back~~ Owner's checklist E1-E8 passed on the unit (2026-12-01). Storing presets
   (save, rename, copy, chain order, volume, Organize, import): owner's checklist G1-G8 on scratch slots
   P48-P50, still to run. Sync/Trail switches and BPM remain, one at a time.
8. ~~Does the Smart Box acknowledge `11 43` with `14 08`?~~ Yes: the owner's SysEx log of the E1-E8 run
   (2026-12-01) shows `14 08` after every `11 43`, as on the Pocket Master.
