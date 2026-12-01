# Sonicake Smart Box (QME-20): read-only support

Status: **experimental, read-only** (2.0 phase "read-only support"). The web editor opens a Smart
Box, reads it and follows it, and writes nothing to it. The plan and the desk research that came
before the unit are in [smart-box-2.0.md](smart-box-2.0.md).

## What works and what is refused

| Works (reads only) | Refused, disabled in place with the reason |
|---|---|
| Detection by the USB MIDI port name `Smart Box` (and `Smart Box BLE` over Bluetooth) | Every live edit: knobs, models, on/off, chain order, preset volume |
| Loaded preset: chain, blocks, models (Smart Box catalog), parameters | Undo, Redo, Revert, Save…, Copy…, Import preset…, Organize… |
| Preset names (100), current preset, the unit's "modified" flag | Loading another preset from the list (it is a set command, `11 43`) |
| Global settings and firmware version (shown, controls disabled) | Global-setting writes, factory reset |
| User IR and captured-profile names | IR / capture upload, rename, delete; TONE3000 install |
| Following the unit: knob, block switch, preset switch, modified flag | Tuner (a Control Change to the unit; untested on the Smart Box) |
| Export preset (a JSON file marked `"pedal": "smart-box"`) | Backups (backup files carry no pedal yet, so none are made from a Smart Box) |
| Convert preset to… the Pocket Master or the Matribox II Pro | Converting to the Smart Box only downloads a file; it never loads into the unit |
| | The tone assistant (it edits the sound) |

The refusal is enforced in the core, not only in the UI: `PocketMasterLink` takes the pedal
(`new PocketMasterLink(port, onLog, onNotify, 'smart-box')`), and for the Smart Box profile
(`packages/core/src/profile.ts`) every write path (`edit`, `presetOperation`, `upload`, `setTuner`,
`factoryReset`) throws `Smart Box: read-only in this test version. Nothing was sent to the pedal.`
before anything is queued, and the transmit path refuses any frame that is not a `12 xx` read query.
The editor shows it in Portuguese as "Smart Box: leitura apenas nesta versão de testes".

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

## Never sent (this phase and until each is checked on a test slot)

| Command | Why |
|---|---|
| Factory reset `11 3F` | wipes every preset and setting, the unit reboots. Owner's experience: a factory reset over Bluetooth hung the unit |
| User IR clear `11 23` | latching on the Pocket Master: the unit stops committing IR writes until a power cycle |
| Capture clear `11 27` | same mechanism, assume it latches |
| Firmware update / bootloader | the official app's native library (`deviceStartBoot`, `deviceStartUpdate`); could brick the unit |
| IR / capture upload and rename `11 21/22/25/26`, save `11 4A`, copy `11 4B` | flash writes |
| Select `11 43`, live edits `11 42/44/47/48/49`, globals `11 11`, EXP/FS `11 16/17`, BPM `11 42 02`, footswitch `11 4D` | not verified on the Smart Box |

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
7. Then, one write at a time on a test slot with read-back (phase 3 of smart-box-2.0.md).
