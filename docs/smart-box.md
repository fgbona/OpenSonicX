# Sonicake Smart Box (QME-20): live edits with readback

Status: **experimental** (2.0 phase "live edits with readback", after "read-only support"). The web
editor opens a Smart Box, reads it, follows it, and sends it only four kinds of write, each read
back from the unit. Everything else stays refused. The plan and the desk research that came before
the unit are in [smart-box-2.0.md](smart-box-2.0.md).

## What is allowed and what is refused

| Allowed (each read back) | Refused, disabled in place with the reason |
|---|---|
| A knob on the edit buffer: `11 48` module, alg, f32 | Save…, rename, Copy…, Import preset…, Organize… (`11 4A`, `11 4B`) |
| Block on/off: `11 49` module 0..8, 0/1 | Chain order (`11 44`): no drag, no move arrows |
| Model swap within a module: `11 47` module, module, code (module 0..8) | Preset volume and BPM (`11 42`) |
| Loading a preset slot: `11 43` index 0..99, with the "Discard and load" question over unsaved edits | Global settings (`11 11`), EXP/FS targets (`11 16/17`), factory reset (`11 3F`, never) |
| Undo / Redo (they send only the three live edits above; a step needing anything else is refused whole) | Footswitch per block (`11 4D`), tuner (CC 58) |
| Revert (it is a `11 43` of the current slot) | IR / capture upload and rename (`11 21/22/25/26`); IR clear `11 23` and capture clear `11 27` (never) |
| | Amp-mode switch to a captured profile (`11 49` module 9): the AMP picker lists no profiles |
| | Sync/Trail switches not yet checked on the unit (below) |
| | The tone assistant, backups |

The editor shows the notice "Smart Box: edições ao vivo liberadas para teste; salvar e o resto ainda
bloqueados" (EN "Smart Box: live edits enabled for testing; save and the rest still blocked.").

### The guard is an allowlist in the core

`POCKET_PROFILES['smart-box'].writes.allows` is `isSmartBoxWrite` (`packages/core/src/profile.ts`):
a frame passes only when it is a single-packet set command with a good CRC whose type is one of
`11 48`, `11 49`, `11 47`, `11 43`, with that type's exact payload length and in-range module, alg,
on/off or preset index. Anything not listed is refused, so a new builder elsewhere in the code can
never reach the unit by accident. `PocketMasterLink` checks it at every write path (`edit`,
`presetOperation`, `upload`, `setTuner`, `factoryReset`) before anything is queued, and again in the
transmit path as the last line of defence. The refusal is `Smart Box: this write is still blocked in
this test version (only live edits and preset selection are enabled). Nothing was sent to the
pedal.` The Pocket Master's profile has no allowlist (`writes: null`) and behaves as before.
`link.allows(bytes)` lets the editor check a whole Undo step before it queues any of it.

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
- **Preset load and Revert.** After `11 43` and its acknowledge, the editor reads the current preset
  (`12 43`) and must find the requested slot, then reads the edit buffer and the stored slot (`12 4F`)
  and compares them (`diffPresets`). Either failure names the slot and what differs; nothing is sent
  again.

### Unconfirmed Sync/Trail switches: refused until checked

The overlay's Sync and Trail switches came from SonicMaster and the official QME-20 data. Only the
reverbs' Trail and Sweep's S-Sync/D-Sync/Trail were checked on the unit (2026-12-01). Every other
Sync/Trail switch, including the Analog delay's (`0x0B000014`, added by analogy), is listed as
unconfirmed (`isUnconfirmedParam`, from `confirmedSwitches` in `catalog-smart-box.json`): the switch
shows disabled with "Smart Box: esta chave ainda não foi confirmada na unidade, então não é gravada",
and the editor refuses the edit before anything is sent. They are refused rather than only listed
because a wrong alg writes another parameter of the model (the Pocket Master's #55). To confirm one,
add its `block:code` to `confirmedSwitches` after checking it on a scratch slot.

Unconfirmed models: of the 36 models the overlay adds, the unit has shown Supero 2 OD (P02), Echo
and Bass 4x10. Swapping to the others is allowed (the frames are SonicMaster's, captured on a Smart
Box) and read back, so a model the unit lacks shows as "did not take AMP model".

The MCP server recognises the Smart Box (`which_pedal` names it) but no MCP tool drives it; the
Pocket Master tools match only "Pocket Master" ports and never open it.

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
| Extra globals records | `06 04` (re-amp), `04 02` (ECO), `01 05` (EXP/FS type), `08 04` (6 bytes), `09 04` (2 bytes), `06 02` (battery-only, per SonicMaster) | absent |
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
  It is not a Smart Box tell. Nothing in this phase uses the session (uploads are refused).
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

## Never sent (refused by the allowlist until each is checked on a test slot)

| Command | Why |
|---|---|
| Factory reset `11 3F` | wipes every preset and setting, the unit reboots. Owner's experience: a factory reset over Bluetooth hung the unit |
| User IR clear `11 23` | latching on the Pocket Master: the unit stops committing IR writes until a power cycle |
| Capture clear `11 27` | same mechanism, assume it latches |
| Firmware update / bootloader | the official app's native library (`deviceStartBoot`, `deviceStartUpdate`); could brick the unit |
| IR / capture upload and rename `11 21/22/25/26`, save `11 4A`, copy `11 4B` | flash writes |
| Chain `11 44`, preset volume `11 42 01`, globals `11 11`, EXP/FS `11 16/17`, BPM `11 42 02`, footswitch `11 4D`, amp mode `11 49` module 9 | not verified on the Smart Box (select `11 43` and live edits `11 47/48/49` are allowed in this phase, read back) |

Owner's experience (2026-12-01): importing a Pocket Master preset into the Smart Box with the
official app froze the unit; the factory reset over Bluetooth hung; the physical reset button
underneath the unit recovered it. This is why conversion to the Smart Box only downloads a file.

## Open questions

1. ~~TWD-P 1x10, Analog `0x0B000014`, Echo/Analog naming~~ Confirmed on the unit (2026-12-01, fw V1.0.6):
   `0x0B000001` is Echo and `0x0B000014` is Analog; no TWD-P 1x10, Bass 4x10 present.
2. ~~Reverb Trail, Sweep switches~~ Confirmed on the unit: reverbs have Trail; Sweep has S-Sync, D-Sync and Trail.
   Still open: are all 36 SonicMaster models on the unit (P02's Supero 2 OD is)?
3. ~~`0x0003` record~~ Confirmed: P02's record `0x0003` = FS1 DRV, FS2 DLY+RVB, so the masks decode as suspected. Still open: the stored preset's extra `0x0004` record.
   The owner's S1-S10 checklist passed and the SysEx log showed only `12 xx` reads.
4. What do globals `08 04` and `09 04` hold? Is backlight 0..5 on the Smart Box?
5. Does the tuner Control Change (CC 58) work on the Smart Box? Is there a notice for the tuner,
   the drum machine or the looper?
6. Bluetooth MIDI name (`Smart Box BLE`?), and does the Bluetooth link behave like USB?
7. Live edits with read-back (this phase): owner's checklist E1-E8 on a scratch slot (P50). Then chain
   order, Sync/Trail, save, copy, one at a time.
8. Does the Smart Box acknowledge `11 43` with `14 08` like the Pocket Master? The editor waits for it.
