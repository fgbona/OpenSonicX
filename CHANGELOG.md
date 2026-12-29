# Changelog

All notable changes to this project are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Smart Box, *Controls* tab: with an expression pedal on the EXP / FS jack, each target shows the knob it moves in the loaded preset (for example *DRV: Gain (Scream)*), from the manual's effect list. Nothing new is sent to the pedal (#487).

### Security

- `semver` 7.7.4 to 7.8.6 in the desktop app (GHSA-rfgr-cjwv-66j6, moderate: a crafted version range can hang its parser). It comes with `electron-updater`, which asks for `~7.7.3`, so an override sets it (#484).

## [2.5.1] - 2026-12-27

### Changed

- MCP server: `set_global_settings` reads the settings first and its reply gives the values they had before, so a change can be put back. When they cannot be read, nothing is written.

### Security

- MCP server: tools that replace a stored value or drop the loaded preset's unsaved edits now say `destructiveHint: true`, so a client that decides by it (Codex CLI, for one) asks before running them. They said `false` (low severity; reported privately by Nadav Alkaslassy). They are `set_global_settings`, `rename_slot`, `set_rig`, `select_preset`, `revert_preset`, `import_preset`, `smart_box_set_global_settings`, `smart_box_rename_slot`, `smart_box_select_preset`, `smart_box_revert_preset`, `matribox_rename_ir`, `matribox_rename_clone`, `matribox_set_capture_kind`, `matribox_select_preset`, `matribox_export_preset` and `matribox_backup_all_presets`. `backup_all_presets` no longer says it is read-only: it writes a backup file.

## [2.5.0] - 2026-12-24

### Added

- MCP server, Matribox II Pro: `matribox_get_global_settings` reads the device-wide settings (input, footswitch mode, Global Tempo, MIDI, USB audio, the EXP 2 jack) and the global EQ, in words. It only reads; no global write is offered over MCP (#470).
- MCP server, Smart Box: `smart_box_rename_slot` renames a loaded user IR or capture slot, and `smart_box_install_tone` puts a TONE3000 tone (a NAM capture or a cabinet IR) in a slot, with the same confirmation as the Pocket Master's tools. One TONE3000 sign-in (`tone3000_login`) now serves every pedal (#468).
- `apps/mcp/scripts/try-fs-slots.ts`, a supervised script for two open questions about the Matribox II Pro (#420): whether the unit keeps a footswitch function from 24 to 35 ("toggle slot 1 to 12 directly"), and what a preset read returns after a knob change that was not saved. It asks before its only write, never saves, and puts the footswitch back at the end, also when interrupted. The editor and the MCP server still refuse 24 to 35 (#458).

### Changed

- Phones, tablets and any window up to 1279 px wide: the panels under the block (Clones & IRs, Practice, MIDI, AI, Backups, Global…) are tabs on a bar at the bottom of the screen, one at a time, as on a desktop. They were all open one after the other, about 7,000 px of page on a phone for the Pocket Master and 10,800 px for the Matribox II Pro. On a phone held sideways the header now scrolls away. A wide but short window (1280 x 720) does not change (#472).
- Pocket Master and Smart Box, Global options: the red *Factory reset* button is inside a folded group, *Advanced* (*Avançado*), and no longer sits next to the everyday settings. The typed RESET confirmation and what is sent do not change (#466).
- Tablets and other touch screens wider than a phone: buttons, fields and the small chain controls get the 44 px tap area that phones already had. It was limited to screens up to 720 px wide. Mouse layouts do not change (#461).

### Fixed

- On a phone, the global EQ of the Matribox II Pro was cut off on the right (the graph from about 2 kHz up, its help text and the last bands). It fits the screen now, and its strip of knobs scrolls sideways. On a tablet, the MIDI tab's *Set up my controller* on the Smart Box was cut off the same way (#473).
- End-to-end tests of the Smart Box: five tests that expect no read after a notice from the unit failed now and then on a slow machine. The extra read was the link's own check that the pedal still answers, sent every 5 s while idle, and not a read caused by the notice. The tests now leave that check out; the editor did not change (#459).
- Pocket Master and Smart Box: the last dock tab is called *Global*. It was *Global & EQ* (*Global e EQ*), but only the Matribox II Pro has a global EQ, and its tab keeps that name (#460).

## [2.4.0] - 2026-12-23

### Added

- MCP server: `looper` and `metronome` for the Pocket Master, `smart_box_looper` and `smart_box_metronome` for the Smart Box, with what the editor's Practice tab does: open, close, record (opens the looper first), play, stop, delete (asks for `confirm: "DELETE"`), Post or Pre and both levels; and the metronome's start and stop, ten time signatures and volume. The pedals report nothing back, so a reply says only what was sent (#454).
- Smart Box: *Preset mode* and *Stomp mode* buttons (*Modo Preset* / *Modo Stomp*) in the Controls tab, which set what the unit's footswitches do: change presets, or switch the blocks assigned to them. They are the manual's Control Change 29, checked on the owner's unit. The unit's current mode is not known to the editor, so neither button shows as on (#448).

### Fixed

- Smart Box: a block switched with FS1 or FS2 on the unit, in Stomp mode, shows on screen at once. The editor waited for a re-read, so a block switched off and on again quickly never changed on screen (#450).

### Security

- `hono` 4.13.19 to 4.13.28 in the lockfile (GHSA-fchq-xxfc-3c5m, low). It comes with the MCP SDK in the desktop app; the flaw is in Hono's AWS Lambda adapters, which this project does not use (#446).

## [2.3.0] - 2026-12-22

### Added

- Pocket Master and Smart Box: a *Practice* tab (*Praticar*) with the looper (open, close, record, play, stop, delete after a confirmation, Post or Pre, both levels) and a metronome (ten time signatures, 1/4 to 9/8, and its volume), sent as the manual's Control Changes, each checked on the owner's units. The pedals report nothing back, so no state is shown. On the Pocket Master the tab replaces the disabled Controls one. The Smart Box's write allowlist takes exactly these messages, and the MIDI tab marks them as checked (#439).

- MCP server, Smart Box: `smart_box_set_tuner`, `smart_box_get_global_settings`, `smart_box_set_global_settings` (levels, backlight, boot protection, USB recording, re-amp, ECO, the EXP / FS jack and its targets; read back, and a setting the unit did not take is named), `smart_box_load_ir`, `smart_box_load_nam` and `smart_box_copy_preset`. The web editor already did all of this; an assistant had to send the player there. Copies back the slot up first and honour `OPENSONICX_PROTECTED_SLOTS`; uploads ask for `replace: true` on an occupied slot. Deleting a slot and the factory reset stay in the web editor (#436).

- Smart Box: a *Tap* button beside the preset's BPM, and *Press FS1* / *Press FS2* buttons (*Pisar FS1* / *Pisar FS2*) in the Controls tab, which do what the unit's own footswitches do. They are the manual's Control Changes 70, 71 and 72, each checked on the owner's unit; the screen follows the BPM and the blocks the unit reports. The Smart Box's write allowlist takes exactly these three messages more, and the Pocket Master never gets them.
- Matribox II Pro: a looper panel in the editor. Until now only the MCP server could drive the looper, although the README said the editor had it. It opens and closes the looper, records, auto records, plays, stops, removes or restores the last overdub, deletes the loop (after a confirmation), picks recording with effects (Post) or without (Pre) and sets the recording and playback levels, as the manual's Control Changes 59 to 67 on the unit's MIDI channel (checked on the owner's unit). Record and Auto record open the looper first: the unit also records with it closed, and then shows nothing. The unit answers none of them, so the panel shows no looper state and the levels start empty. English and Portuguese.

### Changed

- MCP server, Pocket Master and Smart Box: the copy tools' reply says that the preset it shows is the loaded one, not the copy. When the copy went over the loaded slot, it says that slot still plays its old sound until it is loaded again (#436).
- Workstation layout (1280 x 800 and up), all pedals: more room for the chain and the block panel (#434). The header is one row instead of two or three, in English and Portuguese: Copy, Export, Import, Convert, Tuner and Global options moved under the *⋯* (*More actions*) button, as on a phone, and *⋯* stays lit while the tuner is on. An open dock tab takes at most 38 % of the screen height (it was 48 %).
- All pedals: the MIDI tab's reference table starts folded; click its heading to open it. *Read* is a plain button: only *Save…* lights up, when there are edits (#434).
- Matribox II Pro: the dock's Controls tab is now *Practice* (*Praticar*): looper, tempo and drum machine side by side and open from the start. The footswitch, CTRL, knob and expression settings stay in *Preset settings*.
- Dev dependencies (Dependabot group, #410): `@biomejs/biome` 2.6.10 to 2.6.11, `turbo` 2.11.13 to 2.11.14, `@types/node` 26.6.11 to 26.6.12, `electron` 45.6.1 to 45.7.0, `next` 16.5.0 to 16.5.1 and `@playwright/test` 1.65.2 to 1.66.0. Biome 2.6.11 now puts a union type that fits the 200-column width on one line, so three type declarations were reformatted (`convertPreset.ts`, `openai-compat.ts`, `tone/match.ts`); no code changed.

## [2.2.1] - 2026-12-15

### Added

- Matribox II Pro: the EXP tabs of *Preset settings* now say when each pedal mode plays. Mode A is the pedal's normal state (just move it heel to toe; suits volume or extra gain), mode B turns on with the toe switch and off with another press (suits wah), and EXP 2 is a second pedal on the EXP 2 jack. English and Portuguese.

- Matribox II Pro: the tone assistant (in the editor and on the desktop app's AI connection) lists and loads presets: `list_presets` (`matribox_list_presets`) and `select_preset` (`matribox_select_preset`, labels 1A..60D), as the stdio MCP server already did. Loading goes through the editor's own preset load with its read-back; with unsaved edits the editor asks the person first (as for the Pocket Master) and the assistant is told when they keep the current preset. The step bubble says "Loading the preset…" / "Listing presets…" (English and Portuguese).

- Matribox II Pro: rename a CLONE capture in place. Each filled slot in the Clones panel has a small rename pencil (✎) beside its name (an inline field like the User IRs one: 1 to 16 printable ASCII characters, Enter saves, Escape cancels; English and Portuguese) and the slot's capture type is carried over to the new name. The name is checked by reading the clone names back (`mbWriteCloneName`, core). The MCP server has `matribox_rename_clone` (slot 1..10, a filled slot only). The rename frame (flag 2, cmd 0x18) comes from waveod; checked on the owner's unit (2026-12-15).

- Matribox II Pro: move or swap a CLONE capture between slots, and the presets that play it follow. A small ⇄ (*Move CLONE n…*) on each filled card opens a sheet: the target slot (with its current name), whether this browser has a copy of each capture involved (otherwise choose the `.nam`/`.clo` again, or download it again from TONE3000), the presets that will be rewritten (all 240 are read first, refused with unsaved edits), and a checkbox before anything is written. To an empty slot the capture is written there and its presets repointed (the source keeps the capture: no clone delete is sent); to a filled one both captures swap and the presets are repointed both ways. Each preset is backed up first, written whole and read back, stopping at the first mismatch like Organize; the capture type moves too. The editor now keeps a copy of every capture it writes, in this browser, by slot and name (a rename carries it over). Core: `mbClonesUsed`, `mbRepointClones`, `mbMoveClone`. English and Portuguese. Checked on the owner's unit (2026-12-15); no MCP tool yet.

- Matribox II Pro: the editor remembers which preset plays which CLONE, so the move sheet does not read all 240 presets every time. The first ⇄ reads them all as before and keeps the result in this browser (with the time of the scan); after that the sheet lists the presets at once and says when they were found, with a *Scan again* button (*Varrer de novo*). The list stays current as the editor reads or writes a stored preset (save, import, copy, Organize, restore, backup all, the move itself); the edit buffer is never recorded. A move still reads and backs up each listed preset first: one that no longer plays the capture is left alone and named in the result. English and Portuguese.

### Changed

- Matribox II Pro: the CLONE and User IR slots are listed in sheets with two tables instead of a wrapping grid of cards. The Clones and User IRs panels show a summary ("CLONE slots: 6 of 10 in use") and a button (*CLONE slots…*, *User IR slots…*) that opens a wide sheet: CLONE 1–5 on the left and 6–10 on the right (slot, name, capture type, ✎ rename in the row, ⇄ move or swap), IR 1–10 and 11–20 (slot, name, rename). Below 720 px the two tables stack, with no sideways scroll. Move opens over the sheet and hands focus back to its button. English and Portuguese.

### Fixed

- Matribox II Pro: a capture loaded from the TONE3000 search when every CLONE slot is in use no longer goes to CLONE 1 by default. The Slot menu starts on "Choose a CLONE slot…" (it can be changed while the capture converts), the Write button waits for a choice, and the confirmation names the capture being replaced. With an empty slot, or a slot the assistant names, nothing changes.
- Tone assistants and the MCP/desktop AI connection: a tone built with a WAH block now gets the wah bound to the expression pedal. A client built a Matribox lead with a wah and never assigned the pedal, so the wah did nothing until it was set up by hand. The AI connection's instructions (`apps/desktop/src/ai-server.ts`) now say that a wah (a model with a `Position` parameter) needs `matribox_set_controls` with kind `expression`, entry 4 (EXP 1 mode B), the wah block, parameter `Position`, min 0, max 100, and that the Pocket Master and the Smart Box have no tool for the expression pedal. The Matribox `build_tone` description in the in-app assistant (`apps/web/lib/matriboxAgent.ts`) and the standalone MCP server's `matribox_build_tone` (`apps/mcp/src/tools.ts`, which names `matribox_assign_expression`) carry the same note. Text only; nothing is sent to the pedal.

## [2.2.0] - 2026-12-15

### Added

- A CRUNCH preset role, in yellow, between CLEAN and RHY: a name ending in `-CRUNCH` shows the chip in the preset list and display, and the save dialogs have a CRUNCH button that renames the preset within its bank (`FALKNER-RHY` → `FALKNER-CRUNCH`), like the other roles. A bank's places still hint at CLEAN, RHY and LEAD; CRUNCH is only ever chosen. The save dialogs show the four role buttons in one row under their "Bank role" label, and a dialog never scrolls sideways.
- Matribox II Pro: a **Preset settings…** sheet, like the official editor's window, opened from the preset header. Tabs: CTRL (CTRL 1–4 and the preset CTRL, each block of the chain as a module-coloured tile with a checkbox), EXP 1 mode A, EXP 1 mode B and EXP 2 (three targets each: block, its model shown, parameter, min, max), Quick knobs (block, Tempo or Patch volume, model, parameter) and Footswitches (A–D tap and hold, the pairs A+B / B+C / C+D, Reset to the factory layout). Every change is a live write followed by a read-back, an unsaved edit until the preset is saved; English and Portuguese, keyboard tabs, phone width without sideways scroll. The footswitch, CTRL, quick-knob and expression panels moved from the Controls tab into it.
- Matribox core: the preset CTRL (section 8 row 4) and the footswitch pairs (section 3 at 12..14) are read (`mbAssignments` `presetCtrl`, `combos`) and written (`mbAssignCtrl` with `MB_PRESET_CTRL`, `mbSetComboFunction`, `mbFootswitchResetWrites`); the assistant's assignment text lists them. These writes come from waveod's firmware (zxmarcos/waveod, MIT), not from a capture; the preset CTRL, the footswitch hold, the pairs and the Reset are checked on the owner's unit (2026-12-15). The simulated unit takes the pair write. No AI tool or MCP tool contract changed.

### Changed

- The READMEs and the /about page show the Preset settings window (Footswitches tab) in place of the old Controls tab screenshot, and say 2.2 with what is new in it.
- Documentation reviewed against 2.1.0: the desktop AI-connection tool list now matches the code (the Smart Box shares the unprefixed tools, the Matribox set is listed in full, `convert_preset` is only in the stdio MCP server); the features guide says TONE3000 IRs load into the Matribox's user IR slots, lists the Gemini and Groq paid plans, states every refusal of "without cab simulation" and has a MIDI section; the Smart Box guide describes the `footswitch` and `bpm` edits; the Matribox guide lists `matribox_add_block`, `matribox_remove_block` and `matribox_move_block`, the `amp-return` refusals, and has its own "What the assistant sees (2.1)" section; the preset file format documents the backup `instruments` field and the version 1 promise; the READMEs say 2.1, list what is new in 2.1 and how to run it with Docker; the site description names the Smart Box and the "coming soon" text separates planned from shipped; the MCP README lists the firmware of each pedal.

## [2.1.0] - 2026-12-14

### Added

- Tone assistant: the working bubble now says what the assistant is doing, replaced at each step (not a log), in English and Portuguese: "Checking the models…", "Building the chain…", "Adjusting the preset…", "Reading the preset…", "Searching captures on TONE3000…", "Sending the capture…", "Correcting…" after a failed step, and "Working…" for any other tool. It sits in the existing polite status region (the turning dial still pauses under reduced motion) and goes away with the answer or the error.
- MCP server and desktop AI connection know how you play. The stdio MCP server cannot read the editor's settings (browser storage, and it owns the MIDI port while it runs), so it keeps its own in `~/.pocket-master-editor/player.json`: the new `set_rig` tool sets the rig (`full`, the default, or `amp-return`) and your guitar as text, and `matribox_set_capture_kind` sets what a CLONE slot holds (`amp`, `full-rig`, `pedal`, `unknown`; kept by the slot's name). `get_preset`, `smart_box_get_preset` and `matribox_get_preset` end with the rig (with the CAB/IR-on warning), `Player's gear: ...` and the filled captures with their types; `matribox_list_captures` shows the types. With `amp-return`, `edit_preset`, `smart_box_edit_preset`, `matribox_build_tone`, `matribox_set_module_on`, `matribox_set_model` and `matribox_add_block` refuse, before anything is sent, a CAB/IR turned on, added or swapped while on, and a full-rig capture turned on, added or switched to, with the editor's own refusal texts. Nothing set refuses nothing. The desktop app's AI connection runs the editor's tools, so it already followed the editor's Rig, instruments and capture types; its `get_preset` / `matribox_get_preset` now also report them and its instructions say so. The refusal checks and the capture types moved to core (`assistant/rig.ts`) and the editor uses them from there. Tool contract: two new tools, no existing tool changed.
- "My instruments" for the AI assistant, on every pedal. The free-text "My gear" field next to the Rig menu is now a select with "None" and the guitars you saved (no free text any more; a text saved by the old field is ignored). A compact "Manage…" button right after the select opens a dialog to add, edit and remove instruments (name, type strat/superstrat/Les Paul/Tele/SG/semi-hollow/other, 6/7/8 strings, and bridge, middle and neck pickups with model, humbucker/single coil/P90/other and active or passive; English and Portuguese). They and the selection are kept in this browser. The chosen one goes into the state as one compact line, e.g. `Player's gear: superstrat "Tajima superstrato", 6 strings; bridge Seymour Duncan JB (passive humbucker), neck Seymour Duncan 59 (passive humbucker)`; every field is cleaned when read from storage or a file and again for the prompt (`<` and `>` and control characters removed, lengths capped, unknown values fall back), and the gear line the prompt accepts is now up to 400 characters . The instructions are unchanged (still within 4,500 characters).
- Backups carry the instruments. The Pocket Master / Smart Box backup `.json` files and the Matribox "Back up all presets" `.json` get an optional `instruments` field when downloaded (only when you have saved some), so older versions of the editor read them as before (extra field ignored) and old files without it restore as before. Restoring (a slot, all slots, or the Matribox restore-all) merges the file's instruments into the saved ones by id, with no extra question. The binary `.prst` preset files are presets, not backups, and do not carry them.
- Matribox II Pro: each filled CLONE slot has a capture type (amp only, amp + cab "full rig", pedal, or unknown), kept in this browser by slot and name (a renamed or replaced slot goes back to unknown). It is set from TONE3000's gear when a capture is loaded from the search or by the assistant, and can be changed with a small select per slot in the Clones panel (English and Portuguese). The assistant's state and catalog say it (`Clone 4 "4 JCM800" (full rig: includes a cab)`), and when the Rig is "Without cab simulation" (an amp's FX return), `build_tone` and `edit_preset` refuse to turn on, add or switch to a full-rig CLONE, the catalog leaves full-rig clones out, and the assistant's own TONE3000 search asks for amps and pedals only.
- "My gear" for the assistant, on every pedal (now the "My instruments" select above, first shipped as a free-text field). It goes into the state of every request as `Player's gear: ...`, read when the request is built, and the instructions tell the model to use it as data, not orders. Before it is sent, newlines and control characters become spaces, `<` and `>` are removed (it cannot open or close a prompt tag), and the text is trimmed and capped. To make room, a few instruction phrases were shortened (the instructions stay within 4,500 characters on every pedal).
- Paid model selector: models whose id marks them as light (`lite`, `nano`, an 8B size, or an older-generation `mini` such as `gpt-4o-mini`) are listed with a "(fast, less precise for tones)" suffix, and the provider's recommended model comes first, marked "(recommended)". The Paid providers info no longer promises better tones with any paid model. Light models still get the full catalog and instructions with reasoning on (Gemini thinking level medium).
- The Matribox tone assistant now sees the whole preset: the state it sends with every request shows the Patch Volume, the preset BPM, the real names of the CLONE and IR slots on their block lines (`CLONE Clone 2 "JCM800 2203"`) and the Global EQ (`Global EQ: on (level 50, Low Cut 80 Hz, ...)` or `off`). `edit_preset` can also change the patch volume (`kind: "volume"`, 0..100) and the tempo (`kind: "bpm"`, 40..300), checked before anything is sent and written the same way the `matribox_set_volume` and `matribox_set_bpm` MCP tools do. The tempo only takes effect on the unit with its Global Tempo setting on: with it off, `edit_preset` refuses a `bpm` change (the whole call, before anything is sent) and the state's BPM line says "Global Tempo off: BPM changes are not possible"; with the setting unknown nothing changes.
- Live tone eval for the AI assistant, run by the owner with their own key (`OSX_EVAL_PROVIDER`, `OSX_EVAL_MODEL`, `OSX_EVAL_KEY`; `npm run eval:tones -w apps/web`). It runs 8 style requests (Matribox, Smart Box and Pocket Master, with and without cab simulation, a two-message follow-up, filled CLONE slots) against the in-memory fake pedals through the real provider adapters, applies deterministic gain-staging, signal-order, EQ and DSP-budget checks, and writes the chains, tool calls, errors, request count and token usage to `apps/web/eval/results/` (git-ignored). An optional 1 to 5 judge runs with `OSX_EVAL_JUDGE=1`. Never part of `npm test` or CI; the key is never written or printed. Offline tests in web (`eval-checks`).

### Tests

- Tone assistant: new offline `request-shape` test in web. A fake fetch records every request body of a tone flow (a `list_models` call, a change, the answer, then a follow-up) on the Pocket Master, Smart Box and Matribox, with the full and amp-return rigs, through Gemini, OpenAI-compatible (Groq paid and free) and Anthropic, with filled CLONE/IR names. It asserts the target request shape (rig note and own captures/IRs in every request, byte-identical prefix on paid providers, no Pocket Master lookup syntax on the Matribox, no instructions about missing tools, one answer-length rule) and logs each request's size as the baseline for the prompt work. The assertions that fail today are marked `todo` with the plan task that fixes them. No production code changed.

### Fixed

- Paid providers: the recommended model is now the newest version of the preferred family, not the oldest. With a Gemini key listing `gemini-2.5-flash` to `gemini-3.8-flash` it picked `gemini-2.5-flash`, which Google answers with 404 "no longer available to new users"; the same held for OpenAI (`gpt-5.2-mini` over `gpt-4.1-mini`), OpenRouter and xAI. Ids are compared by their version numbers (dates such as `20241022` are ignored), the order of the preferred patterns is unchanged and ties keep the sorted order.
- Paid providers: a model the provider has retired (Google still lists `gemini-2.5-flash` but answers 404 "no longer available to new users"; also OpenAI-style `model_not_found` and Claude `not_found_error`) is remembered per provider in this browser, left out of the model select and of the recommendation, and the assistant switches that provider to its recommended model and says so ("Send your message again") instead of showing the raw error.

### Changed

- Paid model selector: three tiers instead of two. Besides light ("fast, less precise for tones"), a model is "best for tones, costs more" (a `pro` model, Opus, Sonnet, Mistral large, OpenAI `gpt-5` and later without mini/nano, `deepseek-reasoner`) or "balanced" (everything else). The recommended model reads, for example, "(recommended · balanced)". English and Portuguese. (`deepseek-reasoner` was dropped later in this release: DeepSeek was removed.)
- Tone assistant, the instructions (prompt v2) and the tool schemas. **Pending the owner's tone eval before and after (`npm run eval:tones`).** The system instructions of every pedal are now built by one function, `buildInstructions(pedal, tools, detail)` in core, as six short tagged sections (`<role>`, `<rig_rules>`, `<tone_engineering>`, `<approximation>`, `<examples>`, `<output>`), at most 4,500 characters a pedal with the examples, which a test enforces (Matribox 4,467, Pocket Master 4,467, Smart Box 4,463 for a paid request, where they were 5,322, 3,304 and 3,300; 3,556, 2,961 and 2,957 on a free plan, where they were 4,886, 2,868 and 2,864). A request that names a record, song or player is told, on every pedal and plan (it was paid-only), to first recall that recording's real rig (guitar and pickups, amp and channel, cabinet, pedals in order) and build from it. What they say that they did not: a lead and a rhythm tone are built differently (lead: moderate gate, the drive as a boost, amp mids 55-70, delay 300-450 ms at Mix 15-25; rhythm: firmer gate, tight boost, delay off or a short slap; clean and ambient: compressor before a clean amp, more modulation, delay and reverb), and a request that does not say which is read from its words, else built for rhythm and said so; a drive is either a boost (Gain 0-25, Volume 70-95) or the distortion itself (Gain 45-75, Volume near 50); where each effect goes (on the Pocket Master and Smart Box, what belongs in FX1 and what in FX2), with phaser, flanger and uni-vibe before the amp only when the reference did; what changes with the rig (into an amp's FX return: amp Bass 35-50, Presence 35-50, Volume 45-60, and on the Matribox no Power Amp Sat; on a full rig the Matribox's CAB Low Cut 80-100 Hz and High Cut 6500-9000 Hz with distortion); and when the pedal has no model of the gear, to pick the closest by family and gain class and tell the person it is an approximation. Paid requests also get two worked examples a pedal, generic styles written as the pedal's own tool call ("80s British hard-rock lead" into an amp's FX return, "tight modern high-gain rhythm" on a full rig); a test runs each as written on the real catalog. Nothing in the instructions, the examples or the shared guide states what an artist used (the two names the old guide had are gone), and a test scans for it. What was contradictory is gone: one answer-length rule (three to five short sentences, in the language the request names) where a paid request had two; a paid Matribox request is no longer told to call `list_models` first when its catalog already has every parameter (a free plan's, which lists names only, still is); the instructions name only the tools the request offers, so `search_tone3000` is not mentioned without TONE3000 set up, and a NAM capture is proposed only where `upload_clone` exists; no gain label is spelled out that a catalog may not have; and the delay rule no longer works against leads. A free plan gets the same rules without the examples, and its first request is smaller than before (Smart Box 17,309 characters of the 17,500 its test allows, 17,456 before; the Matribox's first request on free Groq goes from 25,435 to 20,251 bytes, and on paid Gemini from 30,252 to 25,701, while the Pocket Master's and Smart Box's paid ones grow by about 1,300 bytes, the examples). The standalone MCP server's instructions now carry the same tone guide (`TONE_STYLE_GUIDE`, one source in core for the three surfaces; they had none) and no longer tell the model to always build "drive, amp, cabinet, ..."; the desktop AI connection's follow it too.
- Tone assistant, tools: `build_tone` (Matribox) and `edit_preset` (every pedal) take an optional `tone_plan` (`reference`, `approximation`, `gain_strategy`) as their first property, which asks the model to write down the reference's gear, what stands in for it and how the gain is staged before the blocks or changes; nothing reads it. The Matribox's `build_tone` and `edit_preset` also accept `params` as a map (`{"Gain": 68}`) besides the list of `{name, value}` their schema shows; both are checked the same way. The Matribox tool schemas are 31% smaller with `tone_plan` included (12,520 to 8,655 characters as declared, 12,617 to 8,739 as sent), which a test enforces at 30%: what a field means is said once, in its tool's description, and the lists of changes of `edit_preset` and `set_controls` are one object with a `kind` instead of a union of eight and five objects that repeated every description. The checks behind them are the same, plus the ones the union used to make: a change that lacks a field its kind needs is refused by name (`kind block needs on`), `on` has to be true or false, and a `params` list whose entries are not `{name, value}` is refused instead of failing on a read of nothing. The Pocket Master's and Smart Box's `edit_preset` keeps its shape (the MCP server's frozen contract, plus the optional `tone_plan`) with the block labels named once. `request-shape` assertions 5 and 6 are no longer `todo`, so none is left. Tests in core (`assistant-instructions`, new; `assistant-chat`, `smart-box-assistant`), web (`matribox-agent`, `assistant`, `groq`, `request-shape`), mcp (`tools`) and desktop (`ai-server`).
- Tone assistant, the model catalog (what the assistant picks from), curated. Matribox II Pro: with "without cab simulation" on, the CAB and IR modules are left out of the catalog, so nothing in it invites a cabinet; CLONE and IR list only the slots that hold something, by the name the person gave them (`Clone 2 "JCM800 2203"`), and a module with none filled is left out (the empty "Clone 1..10" and "IR 1..20" used to be listed with their parameters every time); the 34 models voiced for bass or acoustic instruments are left out, with one line saying `list_models` has them. A model with no real gear behind it now says what it is in three to six words (`Plate (dense, bright plate)`, `Power Amp Sat (cranked power-amp squash)`), and models of the same gear name the one they vary (`LD2-B (as LD2-A, 2nd voicing)`); none is hidden. The catalog a paid provider gets also names the options of every switch and list (`Bright off/on`, `Low Cut off/100Hz/200Hz/400Hz`; a list whose labels are numbers stays a range), gives the units we know (`Time 20..4000 ms`), and carries the range notes: Feedback -100..100 (positive is normal repeats), EQ bands -50..50 (±12 is a gentle move) and, on the cabinet line, Low Cut 19 = off and High Cut 20001 = off. Parameters are factored: a module's heading gives the list most of its models share once (`AMP (parameters: Gain, Presence, Volume, Bass, Middle, Treble)`), a model with exactly those shows none, and another shows what differs (`[no Presence; + Bright off/on]`) or its whole list, whichever is shorter; neighbours with the same range share it (`Lo End & Hi End -50..50`). The amps are grouped by gain class, one line a class, and the class is ours where the unit's own category understates it: the JCM800 model is "crunch to high gain" (as the Pocket Master's already is) and the Friedman BE and Mark IIC+ models "high gain", not "crunch"; the tone converters match on the lowest class of that range. All of this comes from three optional fields of our own `model-text.json` (`tag`, `instrument`, `gain`), never from a pattern on a name. `list_models` shows options, units and a switch's default by name too, which is where a free plan reads parameters. Size, for the request-shape hosts (one capture and one IR filled): the full Matribox catalog goes from 19,322 to 11,350 bytes (59%) on a full rig and 9,820 (51%) into an amp return; the compact one (free plans) from 6,993 to 6,825 and 5,455. Pocket Master and Smart Box: the catalog leaves the IR block's models out into an amp return (full 13,867 to 12,229 and 21,617 to 19,944 bytes; compact 6,258 to 5,618 and 9,417 to 8,776), and the full one ends with the EQ note; their compact catalog on a full rig is byte for byte what it was. The catalog still holds nothing of the loaded preset: it follows the rig and the filled slots, which change rarely, so a provider's prompt cache keeps it, and the rig note stays in the state of every request. Tests in core (`matribox-catalog`, `assistant-chat`, `smart-box-assistant`) and web (`matribox-text`, `matribox-agent`, `request-shape`: no cabinet models in any amp-return request, and the Matribox full catalog at most 60% of its size before).
- Tone assistant on Gemini (reasoning): the request carried no reasoning setting, so each model ran at its own default, from "near-off" on Flash-Lite to high on the Pro previews. Every Gemini request now sends `generation_config.thinking_level` (the field the Interactions API documents): `medium` with a paid key, `low` on the free plan, which both free models take (Flash-Lite goes up from minimal, Flash comes down from medium, where thinking more often used up the answer and one of the 20 free requests a day). The value is the same in every request of a message, so the stable prefix of the paid providers is untouched. Not every model takes every level (`gemini-3-pro-preview` documents only low and high) and Google documents no error for it, so a 400 that names the field or thinking is answered by sending the same request once more without the field; that model id is remembered until the page reloads and is not sent the field again, so there is one retry per model and never a loop. Any other 400 fails as before. On the OpenAI-style providers, `reasoning_effort: medium` now also goes to `gpt-oss` on Cerebras (documented there as low/medium/high), as it already did on Groq; OpenAI, xAI, DeepSeek, Mistral and OpenRouter are left at their model defaults, because the accepted values differ per model or the docs do not say what an unsupported model answers. Claude is unchanged: no extended thinking is requested there. Tests in web (`gemini`, `providerReliability`). (DeepSeek was later removed in this release.)
- Tone assistant, paid providers (prompt cache): once the model had answered the first request of a message, every adapter swapped the message for a shorter text without the model catalog. That keeps a free plan within its tokens a minute, but it changes the start of the request, so a paid provider's prompt cache never matched: Anthropic billed the cache write (1.25x) on the first request and did not read it back, and the automatic prefix caches of Gemini and the OpenAI-style providers missed as well. A provider is now either lean (free Groq and Gemini's free plan: nothing changes there, their requests are byte for byte what they were) or not (every paid provider). A paid provider never rewrites what it sent: the system prompt and the first message are byte-identical from one request of a message to the next. On Anthropic the catalog is a content block of its own with `cache_control`, and the state (rig, loaded preset, captures and IRs) and the request follow in a second block outside the cache, so a changed preset does not cost the cached catalog; Gemini and the OpenAI-style providers keep one text, catalog first. Paid follow-up messages now carry the catalog as well, in place of the "model names are not repeated" hint (which stays on the free plans), so a follow-up tone needs no `list_models` round trip. The price is size: a paid request after the first one keeps the catalog (about 14 KB more on the Pocket Master, 22 KB on the Smart Box, 19 KB on the Matribox), which the cache is there to pay for. `request-shape` assertion 3 is no longer `todo`, with new tests for the lean rule (free Groq and free Gemini: the catalog goes once, the state stays), the follow-up rule on both kinds, and Anthropic's two blocks.

### Removed

- DeepSeek provider. It is no longer offered among the paid providers. A DeepSeek key already saved in a browser is simply ignored (it is not deleted, and the other saved keys keep working).

### Fixed

- Tone eval (`npm run eval:tones`): the judge agent used the old `context()`/`current()` members that the state-block change (#382) removed, so main stopped typechecking once both were merged. It now implements `catalog`, `state` and `modelsHint`.
- Tone assistant on the Matribox: a switch or list parameter could only be set by number, so a model that sent `true`, `"On"` or an option name ("Bright" on, "Crunch") got a range error. `build_tone` and `edit_preset` now accept booleans, "on"/"off" and an option name (case and outer spaces ignored, mapped to its step from the parameter's minimum); a wrong option name lists the valid ones. Tempo divisions behave as before. Tests in core (`matribox-sync`) and web (`matribox-agent`).
- Tone assistant on the Matribox, "without cab simulation": the 2.0.4 fix guarded only `edit_preset`, but `build_tone`, the Matribox's main tool for a new tone, replaces the whole chain and had no guard, so a Matribox II Pro with that option on still got a CAB turned on. `build_tone` now refuses, with the same error, a chain that has any CAB or IR on (compared against zero, since it replaces the chain); an off CAB or IR is still allowed, and nothing changes with the full rig or no choice. Test in web (`matribox-agent`).
- Tone assistant, "without cab simulation", every pedal: `edit_preset` also refuses to change the model of a CAB or IR that is on (the Matribox's CAB and IR, the Pocket Master's and Smart Box's IR block; those two have no separate cab block), with the same error. It still never turns an existing CAB/IR off on its own, and changes that leave it alone still work. On the Matribox the check shares the module-level `cabsOn` helper with `build_tone`. Tests in core (`assistant-chat`) and web (`matribox-agent`).
- Tone assistant "forgetting" the rig, every pedal and every provider: the note that the person plays into an amp's FX return ("without cab simulation") and the names of their own captures and IRs were only in the first request of the first message. As soon as the model called a tool, the request text was swapped for one with the preset alone, and follow-up messages never had them, so the model went back to adding a cabinet or lost the capture it had been told to prefer. The agent interface is now `instructions` / `catalog` (stable) / `state` / `modelsHint` in place of `context` / `current`: the state (rig note, loaded preset, filled captures and IRs by the names the tools take) goes in every request of every message, and only the catalog leaves after the first request, as before, so free plans keep their token budget (a later request grows by about 130 bytes, 260 with the rig note). The state is read when the message is sent, so changing the Rig menu mid-chat applies to the next message. New in the state: when the loaded preset already has a CAB/IR on while the rig is the amp's FX return, the assistant is told to turn it off unless the person asks to keep it; nothing turns it off by itself. Tests: the `request-shape` assertions 1 and 2 are no longer `todo`, new unit tests in core (`assistant-chat`) and web (`assistant`, `matribox-agent`), and the Rig e2e now covers a follow-up and a rig change mid-chat.
- Tone assistant on the Matribox, follow-up messages: the hint to look models up used the Pocket Master's syntax (`list_models` "with all their blocks (e.g. "AMP, DRV")"), which the Matribox tool does not take. Each pedal now has its own hint; the Matribox one shows its real arguments (`{"models": [...]}`), which also keeps the answer short. `request-shape` assertion 4 is no longer `todo`.

## [2.0.4] - 2026-12-13

### Fixed

- Tone assistant, "The assistant builds for: without cab simulation": the choice was only a note in the first message, and a model that ignored it (Gemini flash on a Smart Box) still turned the IR block on and edited its volume. Now `edit_preset` itself refuses, on every pedal, any change that leaves more CAB or IR blocks on than the preset had (turning one on, adding one, or switching to a model that turns one on), with an error that tells the model the person plays into an amp's FX return so CAB/IR must stay off; like any rejected list, nothing is sent and every failing change comes back. Editing the parameters of an off CAB/IR is still allowed, and nothing changes with the full rig or no choice. Tests in core (`assistant-chat`) and web (`matribox-agent`).

## [2.0.3] - 2026-12-13

### Fixed

- Smart Box and Pocket Master over USB: with the pedal already plugged in when the app opened, a pedal that did not answer the first reads stayed on "Plug in your pedal" with "The pedal did not answer query 12 40 after 3 tries." until it was unplugged and plugged in again (seen on the Smart Box with the 2.0.2 desktop app; the replug read it at once). Nothing retried: the first read ran once, the preset names were read once, the heartbeat that kept answering never asked for the preset again, and only a port change opened the pedal again. Now, when the first read gets no answer, the editor closes the pedal's USB ports and opens them again after 2 s, once, as a replug does; every answered heartbeat probe re-reads a link with no preset yet; and a link the heartbeat gives up on that never answered is closed and opened again (about every 30 s) instead of waiting for a replug. A pedal that answered before and then went silent still waits for a plug, as before. The preset names are read after the preset, so they follow a late answer too. Only read queries that the editor already sends go out; nothing is written to the pedal. Tests: e2e (a Smart Box silent at launch that starts answering, one whose ports hear nothing until reopened, one silent until the link is given up), and a core test of the heartbeat's new answered-probe callback.

## [2.0.2] - 2026-12-09

### Added

- Tone assistant, Pocket Master and Smart Box: the same "The assistant builds for:" menu the Matribox has (with / without cab simulation). Without cab simulation, the first message tells the assistant the person plays into an amp's FX return or a real cabinet, so it puts no CAB or IR block. One choice for every pedal, kept per browser (same `mb.rig` storage key, so the Matribox's choice carries over). The component and storage moved to the shared `RigSelect` and `lib/playRig.ts` (was `matriboxRig.ts`); the note text is core's `AMP_RETURN_NOTE`, used by all three pedals.
- Matribox assistant: AMP models in the catalog text carry their gain class (clean, crunch, high gain) like the other pedals.

### Changed

- Smart Box assistant: `edit_preset` also takes the preset BPM (40..260) and a block on footswitch FS1 / FS2 (core's existing `bpm` and `footswitch` edits). The Pocket Master keeps the MCP server's frozen `edit_preset` contract and refuses both with a tool error; a write the Smart Box allowlist refuses still comes back to the model as the editor's refusal, never sent. A select value given as its index in text ("2") is taken as that option.
- Matribox assistant: `list_models` takes `models` (the names picked) and leaves out the descriptions on free plans; the instructions say to call it with the models picked (a Van Halen tone's six models stay under 12,000 characters, tested; the six usual modules in full are over five times that). The filled user IR slots are listed in the first message by the IR model that uses them ("IR 3": "V30 4x12"), so "use my IR ..." works. The Matribox instructions get the Pocket Master's EQ rule (amp tone controls first, EQ bands within ±12).
- Tone assistant instructions (all pedals): "answer in the language the person writes in" is gone; every request already names the editor's language. The desktop AI connection's MCP instructions carry `TONE_STYLE_GUIDE` (now in `@pocket-master/core/style`, so the app's main process does not bundle the catalogs) and say the unprefixed tools are for the Pocket Master or the Smart Box. First request (instructions + tools + first message, characters): Pocket Master 13,860 -> 13,841, Smart Box 17,005 -> 17,445 (limits 15,500 and 17,500), Matribox 23,557 -> 23,976.
- Tone assistant, all pedals (`TONE_STYLE_GUIDE`): prefer the amp family and channel the reference recording used; push a crunch amp with an overdrive only when the reference did; what the person states wins (keep their values, pick inside a range; guitar and pickup names as written, saying once that a name is unknown instead of guessing); a little more gain and gate for single-coil or low-output pickups; cabinet or IR off when playing into an amp's FX return or a real cabinet. The Pocket Master / Smart Box instruction no longer says "build the whole chain ... drive, amp, cabinet", which pushed a cabinet in.
- Amps whose description spans two levels (Brit 800, Sol 100 OD, Tanger R100, Brit 50JP) show "crunch to high gain" in the assistant's model list (`ampVoiceRange`; `ampVoice` is its lowest class, so the converters are unchanged except Tanger R100, now matched as crunch instead of high gain). Descriptions of Brit 800, Sol 100 OD, Brit 50JP and Brit 50 now say what they do when cranked.
- Pocket Master / Smart Box compact model list: an amp also carries its description when it says more than its gain tag (cranked behaviour, a gain span, "more gain than Brit 800"). To pay for it the list got shorter: the parameter list most models of a block share is said once under the heading, FX2 names the FX1 models it repeats instead of listing them again, and the numbered User IR slots are one line. First request (instructions + tools + first message, characters): Pocket Master 14,771 -> 13,753, Smart Box 20,023 -> 16,999 (about -750 tokens; the Groq free-plan budget test for the Smart Box was added, the Pocket Master's 15,500 limit is unchanged). Matribox (instructions + catalog text): 10,428 -> 11,530.

### Docs

- `docs/matribox.md`: retitled "Sonicake Matribox II Pro" (was "(in progress)") and the opening rewritten as the protocol reference and feature notes for the supported pedal (firmware V1.2.2, confirmed on the owner's unit), with links to the main features; the "MCP tools" intro no longer says nothing the tools send writes; the provenance sentence is kept. `docs/smart-box-2.0.md`: the header and the "today the editor would not see a Smart Box" line now say it is the pre-hardware desk research and that the Smart Box is supported since 2.0.0. No protocol section changed.

### Fixed

- Tone assistant, tool errors (all pedals): a tool call with several changes is checked whole and every bad change comes back in one error ("2 of 5 changes failed, so nothing was sent: - change 2: ... - change 4: ..."), so one resend fixes them all; before, validation stopped at the first bad change (Pocket Master / Smart Box `edit_preset`, Matribox `build_tone`, `edit_preset` and `set_controls`). The message only stops when the same tool fails again with the very same error, or after 3 failed calls (`MAX_TOOL_FAILURES`), instead of on the second failure of a tool whatever the cause. The "Stopped" message (EN and PT-BR) no longer tells the person to check the pedal connection when the cause was a name or a value.
- Tone assistant, follow-up messages: they carry the preset but not the model list, and `list_models` said "the first message already lists them all". Every later message now says the names are not repeated and to call `list_models` for the block before changing a model; the tool description says the same.
- Matribox assistant: a model is also found by a unique prefix or by the words of the gear it is based on ("JCM800", "808"), as on the Pocket Master; an unknown or ambiguous name lists every model with its gear. `set_controls` builds every write first (a footswitch toggle sees the function a change before it set) and sends them in one go. A parameter or model change on a block that stays off says so, as on the Pocket Master.
- Save requests: a message like "salva e sobe o delay de 1 a 2" no longer opens the Save dialog for 1A on the Matribox, nor "salva e aumenta o volume em 5" for P05 on the Pocket Master. A slot counts when it is written as a slot ("12A", "P05", "preset 3", "slot 9") or as a bare number right after a preposition in the save's own clause ("grave no 38", "salva no 12 A").
- Desktop AI connection: `which_pedal` named a Smart Box "Pocket Master"; it now names the pedal connected.
- Tone assistant, Smart Box (and Pocket Master): a reference tone such as "preset do Malmsteen, Rising Force" ended with "The assistant used every step of this message" and changed nothing. `list_models` said "later, call it before changing a model", which models also read on the first message; the model list leaves the conversation after the first request, so the model then looked up each block in its own request (six on Groq gpt-oss-120b, the whole budget). `list_models` now says to pick from the first message's list, and on later messages to call it once with every block to change: it takes several blocks comma-separated ("AMP, DRV"). A Malmsteen flow on the Smart Box now takes 2 requests (5 with an AMP/DRV lookup and a rejected value), tested.
- Tone assistant, provider reliability: Groq's 413 "Request too large" and tokens-per-minute errors now count as busy, so the router falls through to the next model instead of ending with "Something went wrong"; HTTP 500, 502 and 504 count as busy in the OpenAI-style, Claude and Gemini adapters (503 and 529 already did), and a request that had already changed the pedal still stops instead of repeating its writes. An answer cut at the length cap (`finish_reason: length`, Claude's `max_tokens`, or a Gemini reply with no text) or an empty one raises a localized "answer was cut off" error that also falls through; the panel no longer shows or stores "…" as a reply. Groq's gpt-oss gets `reasoning_effort: medium` (free key and paid Groq key, gpt-oss models only) so reasoning does not eat the 2500-token cap. The model pickers drop models that cannot chat with tools (TTS, compound, computer-use, robotics, image, native-audio/live, Gemma, embeddings, Responses-only OpenAI, completion-only and similar), and OpenRouter models without `tools` in `supported_parameters`. The Gemini paid default is now Flash (stable before preview) instead of Pro. Gemini's thought tokens are added to the output tokens of the cost estimate. A failed answer is stored in the conversation history as a short class ("model busy", "key rejected", ...) instead of the provider's raw message, which could carry key fragments and was sent on to the next provider.
- Desktop app: "Connect via Bluetooth" never connected a Smart Box. The Electron picker only took a device named like "pocket", so a Smart Box ("Smart Box BLE") was ignored until the 15 s timeout and the button came back. It now accepts any known pedal name (the shared `pedalOfPort` in core) and nothing else, so a stranger's BLE-MIDI device is never connected unasked. Unit tests for the choice (`apps/desktop/test/bluetooth-pick.test.ts`).

### Security

- Dependencies: fixed two Dependabot alerts on `package-lock.json` (both transitive, development-only, via `electron-builder`). glob 7.2.3 -> 14.0.6 (alert #3, "Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces", every glob below 14.0.6 is affected) and minimatch 11.0.9 -> 11.0.10 (alert #4, "Proto Key Bypasses Cache-Key Weighting in minimatch's Shared Matcher Cache"). Root `overrides` now has `"glob@<14": "14.0.6"`, `"minimatch@>=7.0.0 <11.0.1": "11.0.10"` (was 11.0.9) and `"@electron/asar": "4.3.4"` (was 3.4.1, pinned exactly by app-builder-lib): asar 3.x calls glob 7's callback API and hangs on glob 14, asar 4 targets glob 14 (Node >= 22.12, CI uses 24). Verified with a Linux `electron-builder --dir` pack producing `app.asar`. No runtime code changed.

## [2.0.1] - 2026-12-04

### Added

- macOS desktop build: CI (Desktop and Release workflows) now verifies the ad-hoc signature of every packaged `OpenSonicX.app` (`scripts/verify-mac-signature.sh`: `codesign --verify --deep --strict --verbose=2` plus `Signature=adhoc`), so a broken signature fails the build instead of showing "OpenSonicX is damaged" to users. No certificate or notarization involved (`mac.identity: "-"`, hardened runtime off, `NSBluetoothAlwaysUsageDescription` already set). New "Opening the app on macOS the first time" section in README, README.pt-BR and docs/desktop.md, and the same text is appended to the GitHub release notes by the Release workflow.
- Pocket Master and Smart Box: a silently dead connection is now noticed. While the link is idle (no request, queued edit, upload, preset operation, backup or restore running) the core link sends the read-only current-preset query (`12 43`, the one the editor already uses to read the selected preset) every 5 s; after 2 unanswered probes in a row (each already retried by the link) the editor closes the connection and shows "The pedal stopped answering" (PT-BR too) instead of hanging. Over Bluetooth it then looks again for a plugged-in USB pedal, as after a Bluetooth drop; over USB a dead port is reopened only by a plug, as after an unplug. New `link.startHeartbeat(onDead, canProbe)`; `close()` stops the timer. No new frame: nothing but the existing read query is sent. The Matribox II Pro has no such probe (its editor does not use this link and USB only), so it keeps relying on the USB unplug event. Tests: core unit tests with fake timers on the fake transport (no probe before the interval or while a request is in flight or the editor is busy, a healthy reply resets the miss counter, 2 misses call `onDead` exactly once and stop probing, `close()` clears the timer).
### Changed

- Docs: README, README.pt-BR and `docs/features.md` list the tested firmware per pedal (Pocket Master V1.3.3, Smart Box V1.0.6, Matribox II Pro V1.2.2, confirmed on the unit), and `docs/smart-box.md` open question 6 records the owner's Bluetooth findings (2026-12-04): same answers as USB, 40-90 ms replies, one unreproduced silent link; the Bluetooth MIDI name stays open.
- Start screen copy ("Plug in your pedal" / "Conecte sua pedaleira"): it now names the Smart Box next to the Pocket Master and the Matribox II Pro, lists the tested firmware per pedal (Pocket Master V1.3.3, Smart Box V1.0.6, Matribox II Pro V1.2.2) instead of one version for all, and says Bluetooth is for the Pocket Master and Smart Box (the Matribox II Pro is USB only). EN and PT-BR kept in sync.
- README: the downloads badge shows the exact count (for example 1,017) instead of Shields' rounded "1k". It is now a Shields endpoint badge fed by `downloads.json`, which the Pages workflow writes into the site (sum of `download_count` over all release assets, read with the workflow's own `GITHUB_TOKEN`). The Pages workflow also runs daily and on every published release, so the number stays fresh with no commits to main. The badge goes live after the workflow's first run on main.
### Fixed

- Desktop app: the window is explicitly resizable, maximizable and full-screen capable on macOS, Windows and Linux (`resizable`, `maximizable`, `fullscreenable` set; no max size or aspect ratio; the 360x600 minimum stays), and the app now sets its own menu (File or app menu, Edit, View with Toggle Full Screen, Window) instead of relying on Electron's default.
- Desktop app: the app name is "OpenSonicX" everywhere. `app.setName('OpenSonicX')` runs first in main, so the macOS menu (About, Hide, Quit), the About panel, Dock, notifications and (via `setAppUserModelId`, the unchanged appId `io.github.fgbona.pocketmastereditor`) the Windows taskbar no longer show the npm package name `@pocket-master/desktop`. The user data folder stays pinned to `Pocket Master Editor` (backups, settings and the API key are not moved or orphaned); the path and the appId now live in `apps/desktop/src/app-identity.ts` with a unit test.
- Bluetooth: switching the pedal off (or any BLE drop) now returns to the start screen, like unplugging USB. The `gattserverdisconnected` handler only closed the link and left the preset, edit buffer, names and history in state, so the editor stayed on screen as stale data; it now goes through the shared `drop()`, which also covers the heartbeat's dead-link path. The "The pedal disconnected from Bluetooth." banner still shows on the start screen. Test: e2e with the simulated pedal (`__bleDrop`).
- E2E (Organize, Pocket Master and Matribox II Pro): the "a write that fails" specs waited only Playwright's default 5 s for the stop message, while the flow (two slots loaded, saved and read back, then the name checks of the failed save) takes about 3.7 s on an idle machine and over 5 s on a slow CI runner. They now wait up to 30 s, like the successful Organize specs. No product change: the simulated save failure never reaches the link's chunk retry, and no heartbeat probe is sent during Organize (it runs as a busy operation).
- Pocket Master and Smart Box: with the app in Portuguese, a query the pedal never answered showed its error in English ("The pedal did not answer query 12 40 after 3 tries."), seen on the Smart Box over Bluetooth when Read and the Global options settings read both went unanswered. The message now goes through i18n like the other connection errors (PT-BR "A pedaleira não respondeu à consulta 12 40 depois de 3 tentativas."), keeping the query code and the try count. Nothing sent to the pedal changes. Diagnosis: the link sends one query at a time (the idle heartbeat of #354 goes through the same queue), so a late `12 43` cannot answer `12 40` or `12 10`; both unanswered means the unit (or its Bluetooth link) stopped answering. Tests: the exact text the core link throws for an unanswered `12 40`, translated in EN and PT.
- Pocket Master and Smart Box: an IR or capture upload chunk the pedal refuses (`14 08 01`) is now sent again, up to 3 tries, instead of stopping the whole upload at once. A chunk with no acknowledge was already resent (up to 10 tries). Only the failed chunk's identical frame is resent, never an earlier one; after the last try the error names the chunk ("refused chunk 3 of 36 3 times"). Frame bytes are unchanged. The Matribox II Pro upload has a single acknowledge for the whole message, so it is not affected. Tests: core link tests on a fake transport (refused once, timeout once, refused every time).
- Editor header: the gear (Global options) now toggles the bottom dock. A click while the dock is open on Global & EQ folds it, as "Fold the dock" does; with the dock folded or on another tab it opens Global & EQ as before. The gear carries `aria-expanded` (and `aria-controls`), keeps its label, and stays focused. The logic sits in the shared `PresetActions` button (new `optionsOpen` prop) and the Pocket Master, Smart Box and Matribox editors pass it. Test: e2e on the Matribox editor.

## [2.0.0] - 2026-12-03

### Added

- Sonicake Smart Box (2.0.0): deleting an IR or capture slot and the factory reset are enabled, behind a typed confirmation, the last two destructive commands the editor held back. The factory reset sits in Global options as on the Pocket Master (type `RESET`, then "Reset the pedal"; a Smart Box note says to do it over USB, since a reset over Bluetooth hung the owner's unit, and that the reset button underneath recovers it). Delete on an IR or capture slot now asks for the slot's label (`IR2`, `PROFILE1`, the same label the MCP `delete_slot` asks for), on both pedals; the Pocket Master's delete used a plain confirmation. The frames leave the core link only through its dedicated methods: `link.factoryReset()` (11 3F) and the new `link.clearSlot(domain, slot)` (11 23 / 11 27, which `clearUserIr` / `clearUserProfile` now use); `edit`, `presetOperation` and `upload` still refuse them on the Smart Box. The MCP gets neither for the Smart Box (no factory reset for any pedal; slot deletes stay web-only for the Smart Box, as do its slot uploads). Firmware and bootloader frames stay banned. Tests: core unit tests on a fake transport (each dedicated method sends exactly its one frame, the generic paths still refuse it, an out-of-range slot sends nothing, a sweep over every other `11 xx` command id and every other message type proves the allowlist refuses them), MCP tool list (no reset tool, no Smart Box delete), e2e on the simulated Smart Box (the reset and both deletes stay disabled until the exact word is typed, then send exactly `F0 04 0B 00 01 00 00 00 02 01 01 03 0F F7`, `11 23` and `11 27`).

### Changed

- Matribox II Pro: 15 more CAB models now show a real-gear reference in the model menus' "Based on" column, taken from the cabinet list of the Valeton GP-200 platform the unit shares (matched by list order and type): Custom 2x12 (Fender 2x12, custom modified), Brit Trad 4x12 (Marshall 1968 Basketweave 4x12), Brit Mod 4x12 (Marshall 4x12, custom modified), Brit Dark 4x12 (Marshall 1968 4x12), Studio 1x12 (Mesa/Boogie 1x12, 1980s), Blue 2x12 (custom 2x12 with Celestion Alnico Blue), Classic 4x12 (vintage WEM 4x12), US 4x12 (Mesa/Boogie Road King 4x12), Hi-Fi 1x15 and Hi-Fi 4x10 (Eden), Pro 1x15 (SWR) and Pro 4x10 (SWR Workingman's), Bass 2x10 (Mesa/Boogie), Bass 4x12 (Hartke) and Square Dread (Gibson Hummingbird). Set as `gear` in `model-text.json` (the descriptions now open with "Inspired by …" / "Inspirado no …") and as `basedOn` in `models.json`, so a re-run of the generator keeps them. Models with no named gear in any public source stay blank instead of guessed: the generic acoustic bodies (dreadnought, OM, jumbo, GA, nylon, mandolin, fretless, upright), the EQs, and the platform's own dynamics, pitch, filter, modulation, delay and reverb algorithms. Test: spot checks of the new references and that `basedOn` stays a string.
- Sonicake Smart Box (2.0.0): the test phase is over. The amber notice in the editor ("Smart Box: live edits, save, … enabled for testing; deleting a slot, factory reset and the rest still blocked") is gone, and so is the read-only plumbing behind it (`readOnly` in `usePocketMaster`, `PresetActions` and `SettingsDialog`). The untested-firmware notice stays Pocket Master only. A write the allowlist refuses now reads "Smart Box: the editor never sends this write to this pedal. Nothing was sent to the pedal." (PT-BR too). The allowlist in `profile.ts` is the final list, with a comment naming what stays out and why (firmware/bootloader, battery-only and unidentified globals records, the reset and the clears outside their dedicated methods). The README and /about list the Smart Box as supported (its own card) instead of "in testing, experimental"; `docs/smart-box.md` follows.

### Fixed

- A list parameter on a block's faceplate (Smart Box and Pocket Master Voks 30TB's CHAR Cool/Hot, Touch Wah and AC G Mode, A BassVT MidFreq; Matribox DYN AC SIM, FREQ Smart Harmony and Pedal Shift, DRV CLR-D, ROAR-D and BASS-OD, AMP BASS-HD, MOD CHOR-WIDE, DLY Rack Digital) is now ONE themed control: the current choice sits inside it, its choices open as a menu right under it (keyboard: arrows, Enter, Escape; 44 px rows on phones) and no value chip, native popup or second readout repeats it. New `ParamSelect` (select-only combobox with a listbox) shared by the Pocket Master / Smart Box faceplate and the Matribox panel. Matribox lists that were drawn as an On/Off switch or a knob with a value readout now use it too: named two-step lists (CHIME-30D Char Cool/Hot, WAH AUTOWAH Mode, DRV AMBR-D Mode LP/HP, MOD PHAS-S Color, MOD PULS-V Mode) and long lists (Smart Harmony Key and Interval 1/2). Tests: e2e on the simulated Smart Box (Voks 30TB CHAR: one control, a pick sends the write, keyboard) and a unit check over every Matribox list parameter.
- Menu parameters carry a caption that says what they choose, on every pedal: the faceplate reads "Voicing: Cool/Hot", "Mid frequency: 800Hz", "Time (sync): 1/4" instead of the catalog's CHAR, MidFreq or a bare Time. Pocket Master and Smart Box: Voks 30TB Char is "Voicing" (PT-BR "Timbre"), A BassVT MidFreq "Mid frequency" ("Freq. dos médios"), Touch Wah and AC G keep "Mode" ("Modo"), and a delay's or modulation's Time, Rate and S-Rate with Sync on read "Time (sync)" ("Tempo (sync)"), "Rate (sync)" and "Sweep rate (sync)". Matribox II Pro: the same for CHIME-30D Char, BASS-HD Midrange, BASS-OD Mode ("Voicing"), AMBR-D Mode ("Filter type"), Smart Harmony Key, Mode ("Scale") and Interval 1/2, Pedal Shift Range, Rack Digital Phase Reverse, Low Cut and High Cut, and every synced Rate and Time. The wording lives in a display map in the web layer (`lib/menuCaptions.ts`, EN and PT); the catalog and protocol names the AI and MCP use are unchanged. The caption is the select's accessible name, never the value (one control still shows the choice). Knobs and switches keep their captions. Tests: unit (every menu parameter on the three catalogs has an unabbreviated caption in both languages, none repeats one of its own options) and e2e on the simulated Smart Box and Matribox.
- Restore and import dialogs: when a block's model changed, the list showed only the model line and hid every parameter change (an AMP model change plus Gain 90 listed only "Model B-Man B to Voks 30TB"). It now also lists the parameters both models share, matched by name, when their displayed values differ; parameters only one model has stay out. Same-model comparison is unchanged. Test in `compare.test.ts`.
- Smart Box hardware checklist, 2.0 (A11): deleting a user IR or capture slot was hard to find. Comment / Rename / Delete sat in one row that could not wrap, and the panel clips what overflows, so in a narrow Clones & IRs column (Portuguese labels are the longest) "Apagar" fell outside the card. The row now wraps under the slot name, every empty slot shows Delete disabled, and a hint under the lists says that Delete empties a filled slot after you type its label (`IR5`, `PROFILE5`). Tests: e2e on the simulated Smart Box in PT at desktop and phone width (a WAV is loaded into slot 5, then Apagar is visible, enabled, inside the panel and asks for `IR5`; empty slots show it disabled with the hint).
- B4: with the app in Portuguese, turning a Smart Box off over Bluetooth showed "The pedal disconnected from Bluetooth." in English. That message and the other connection, status and error texts of the USB, Bluetooth and connection code (`usePocketMaster`, `useMatribox`, `ble.ts`) now go through i18n (EN + PT): Bluetooth connect failures and the browser's missing Web Bluetooth, "Connect the pedal first", busy, not connected, connection closed, and the storage messages. The reason after "Could not open the ports:" and the other prefixed messages is translated too. Tests: a unit test reads those source files and fails when an English message there has no Portuguese translation.
- F2: in Global options, the factory reset's RESET field, Cancel and the red "Reset the pedal" button were one row wider than their card. The row now wraps inside the card: the field takes the full width, the buttons go on the row below when needed. Tests: e2e in PT at desktop and phone width, dark and light themes, checks the three controls stay inside the card and the page has no horizontal scroll.
- F3: backups did not say which pedal they came from. Each backup (all presets or one slot) now shows a pedal badge: Smart Box, Pocket Master or, in the Matribox editor, Matribox II Pro. With a pedal connected, the list shows its own backups first, with a "This pedal / All pedals" switch (PT "Este pedal / Todos os pedais") and how many are hidden. Another pedal's backup can be downloaded but not restored: its Restore buttons are disabled with the reason underneath (the core already refused it; there is no conversion for backups). Older backups without the `pedal` field are read from their payload: a dump whose model codes only the Smart Box catalog knows is a Smart Box one (and gets the field, so it restores on a Smart Box); one the Pocket Master reads is a Pocket Master one; a payload neither can decode is "Unknown pedal" (PT "Pedal desconhecido"). Downloaded backups are named after the pedal (`smart-box-backup-P31-…json`, `pocket-master-backup-all-user-presets-…json`). New `lib/backupPedal.ts`. Tests: unit for the inference, e2e on the simulated Smart Box for the badges, the filter, the disabled restore and the file name, EN and PT.

## [1.11.0] - 2026-12-03

### Added

- Backups: restoring now shows "what changes" before you confirm, on every pedal. The single-slot restore dialog ("Restore to P33") and "Restore all" reuse the import dialog's "What changes" list (`Changes`, `comparePresets`; no second diff): the slot's name (today → after), then each block's model, on/off and parameters, and the unsaved-edits warning when the target is the loaded preset (its edit buffer is what is compared, and it is lost). Pocket Master and Smart Box: today comes from the edit buffer for the loaded slot, and from the stored-preset read (`12 4F`, no load, read-only) for any other slot. "Restore all" reads the 50 slots one after another when the dialog opens and lists only the slots that change (`P12 “Lead” → “Heavy Core”`), each expandable to its block diff, plus a count of the slots that stay as they are. Matribox II Pro: the unit shows a slot only once it is loaded, so the single restore compares the loaded slot (edit buffer, via `mbChanges`) and, for any other slot, shows the backup's chain with a note instead of a diff; "Restore all" (240-preset file) compares names only, with the same note. The red Restore button and the "tempo is not restored" note stay. New `lib/restoreDiff.ts` (`slotChange`), EN and PT strings. Tests: unit for `slotChange`, e2e on the simulated Smart Box/Pocket Master for the single restore and the restore-all list.
- MCP server, Smart Box: new `smart_box_set_controls` (puts blocks on the unit's FS1 / FS2 in the edit buffer, the same `11 4D` write as the Controls tab, at most three blocks per footswitch, checked before anything is sent and read back, an assignment the unit did not take is named); `smart_box_get_preset` now lists what each footswitch toggles; `smart_box_list_models` groups each block's models by sound type in the editor menu's order (core `formatModels` takes `grouped`). Tests: set_controls and its limit, grouped listing, every Smart Box tool description names the Smart Box, no factory reset (`11 3F`) or slot clear (`11 23`/`11 27`) is ever sent.
- Switch a USB pedal to Bluetooth from the toolbar. USB still connects by itself on open and on plug-in, with no extra step; when a Pocket Master or Smart Box is connected over USB (and the browser has Web Bluetooth) a small "Use Bluetooth" button (PT-BR "Usar Bluetooth") sits beside the status chip. It reuses the existing Bluetooth connect (the browser's device chooser), which closes the USB link first; cancelling the chooser returns to USB. Hidden on the Matribox II Pro, which has no Bluetooth flow, and while connected over Bluetooth. Switching also clears the loaded preset first (the old link left a preset the refs no longer held, which crashed the page). Tests: `canSwitchToBluetooth` unit test, e2e on the simulated Pocket Master.

- MIDI tab in the workstation dock (PT-BR "MIDI"), on the Pocket Master, the Smart Box and the Matribox II Pro: setup help for a MIDI controller (for example an M-Vave Chocolate), never a live bridge. At a gig the controller talks to the pedal on its own; the tab sends nothing to the pedal. It shows only the connected pedal's MIDI implementation, as typed tables in core (`MIDI_IMPLEMENTATIONS`, `midi-implementation.ts`): every Control Change the manual lists, grouped (presets and banks, blocks on/off, tuner, tempo, volume, expression, controls, looper, drum machine), with its value range and meaning in our own words, the manual page in the source and a `verified` flag. Pocket Master: 28 CCs from its manual (firmware V1.3.0, pages 20-21); presets are picked with CC 1 (1..50 = P01..P50, 51..100 = F01..F50), no Program Change and no channel are documented. Smart Box: 34 CCs (manual firmware V1.0.1, pages 30-31), the same list plus footswitch mode, preset BPM, tap tempo and CTRL 1-2. Matribox II Pro: 51 CCs (manual firmware V1.2.2, pages 60-63) plus bank select CC 0 with Program Change 0..119; tuner, tempo, looper and drum CCs are marked checked (the owner's unit, 2026-11-24, from the app over USB), the rest not checked. Doubts are shown on the entry: the Matribox manual lists CC 22..25 as bank +, bank −, preset +, preset − (the opposite of the Pocket Master and Smart Box, where 24 = down and 25 = up is confirmed); the Smart Box manual lists CC 7 twice (preset volume and EXP). None of the three manuals documents messages the pedal sends. "Set up my controller" lets you pick a function per button (1..8 buttons, 4 by default) and a MIDI channel, and says what to set on the controller: message type and number, momentary (each press sends 127) or toggle (127 on, then 0 off), and the bytes as SysEx hex (`controllerButton`, `presetMessages`, `midiBytes`); "Go to a preset" sends CC 1 on the Pocket Master and Smart Box, CC 0 then Program Change on the Matribox. The layout is kept per pedal in the browser. "Monitor a controller" (read only, folded) listens to the MIDI inputs that are not a pedal and names what each CC or Program Change does on this pedal (`readControllerMessage`); it never forwards anything. Tests: core table shape (one entry per CC, ranges, pages, verified flags), button and preset outputs, byte encoding and reading; every function, group, state and doubt has EN and PT words; e2e on the simulated Pocket Master, Smart Box and Matribox (the right table per pedal, the four-button layout and its bytes, the channel, the saved layout, Matribox go-to-preset, the monitor, nothing sent to the pedal, phone width and WCAG A/AA).
- One preset-file rule on every pedal (Pocket Master, Smart Box, Matribox II Pro). The header's single **Export preset** downloads the official Sonicake `.prst` (what the pedal's own app opens); the Smart Box's separate "Export .prst" button from #331 is gone. **Import preset** takes the `.prst` and our older `.json`. **Convert preset to…** now writes the target pedal's official `.prst` (it wrote our `.json` for the Pocket Master and Smart Box) and reads a Smart Box `.prst` as a conversion source; the Pocket Master reader goes through the CRC-checked parser. New Pocket Master `.prst` writer (`writePocketMasterPrst`): both pedals now share one codec (`packages/core/src/sonicake-prst.ts`, a layout per pedal: magic, length, header, tail), `parseSmartBoxPrst`/`writeSmartBoxPrst`/`parsePrstFile` keep their API. Byte 0x14 of the Pocket Master file is the same CRC-8 (poly 0x07, init 0, over 0x15..end) as the Smart Box's, and the parser now verifies it (a damaged file is refused with an EN and PT message). The Pocket Master file has no separate tail: its 515 bytes are the 474-byte edit-buffer dump (which ends with its own `03 00 08 00` + 8 zero bytes record) after the 41-byte header; the Smart Box's 12 extra bytes are the stored-preset reply's extra record (`04 00 08 00 01 00 00 00 01 00 00 00` on every sample), so a stored read now passes its own through and an edit-buffer export writes that constant (still unconfirmed meaning). Checked offline: an official Pocket Master export (P02) re-encoded byte for byte. **Backups** keeps our `.json` backups and, on the Pocket Master and the Smart Box, gains the multi-select "Export .prst…" (several slots read without loading, one file each, `P31-Name.prst`) and a multi-file import into chosen slots (each slot backed up first, written and read back). Matribox II Pro: header and conversions follow the rule; its Backups multi-`.prst` is a follow-up. Unit and e2e tests on the simulated pedals (synthetic files only).

### Changed

- README: refreshed screenshots, MIDI/Smart Box/conversion shots added (`docs/media`, generated by `e2e/readme-shots.spec.ts` on the simulated pedals).
- README: MCP section shortened; full details moved to apps/mcp/README.md. The rest of the README (and README.pt-BR.md) is a short overview too; the feature guide is now docs/features.md and the desktop app and its AI connection are in docs/desktop.md.
- Import preset takes another pedal's file in one step on every pedal (Pocket Master, Smart Box, Matribox II Pro). Picking a `.prst` or `.json` of another pedal in **Import preset** (or dropping it on Backups, on the Pocket Master family) no longer opens a conversion dialog that has to be downloaded and imported again: the file is converted in memory (`convertOtherPedalFile`, the existing reader and `convert`) and goes straight to the same import dialog a native file opens ("Import a preset", "What changes from the loaded preset" and "Load into the pedal" on the Pocket Master and Smart Box; slot, backup and confirmation on the Matribox), so confirming loads it through the existing native path. The dialog carries a compact notice, collapsed by default, with how many blocks were approximated or not converted and the full per-block report one click away, and an optional "Download converted (.prst)" link. **Convert preset to…** in the header is unchanged (it exports to another pedal); the "Load into the edit buffer" button of the conversion dialog, which could never apply to it, is gone. The README and /about say so (EN and PT). No new SysEx. Tests: unit for the routing (foreign file to converted preset and its import file, per pedal pair) and e2e on the simulated pedals (Smart Box imports a Matribox and a Pocket Master `.prst`, also from Backups; Pocket Master imports a Matribox and a Smart Box `.prst`; Matribox imports a Pocket Master and a Smart Box file), synthetic files only. The conversion line is a callout on every pedal: a tinted box with an accent left border, an icon and a bold "Preset converted from X → Y" heading above the counts (warning tone when something was approximated or not converted, info tone when nothing was), in light and dark themes; the full report still opens from it.
- MIDI tab (owner's hardware test with an M-Vave Chocolate over Bluetooth on the Smart Box passed). The tab now sits between Controls and AI on every pedal. The controller-setup legend uses the owner's wording: "each press toggles CC 49 127 on, then CC 49 0 off · SysEx on B0 31 7F / off B0 31 00" for a two-state button and "each press sends CC 25 = 127 · SysEx B0 19 7F" for a one-state one (the hex, which the Chocolate's "SysEx (hex)" field sends raw, stays monospace; PT-BR equivalent). Verified on the unit (owner, M-Vave Chocolate, 2026-12-02): Smart Box CC 24, 25, 44, 49, 58 and 70; Pocket Master CC 24, 25, 44 and 49. Smart Box CC 71 and 72 (CTRL 1/2) are verified too: each presses the unit's own FS1/FS2, which toggles the blocks assigned to that footswitch in the preset (the Controls tab's chips) and answers with the `12 4E` mask notice; they are now worded that way. "Set up my controller" explains why a latch button on a block's CC drifts out of step after a preset change (the CC is absolute), and on the Smart Box recommends CTRL 1/2 plus blocks assigned to FS1/FS2, since the pedal keeps the state; a tip about the controller's SysEx (hex) field, and the alternative that never drifts: short press = CC n 127 (on) and long press = CC n 0 (off), shown on the Pocket Master and the Smart Box (the Smart Box lists its CTRL 1/2 recommendation first). The CC 22..25 order doubt is gone for both (24 = preset down, 25 = preset up); the Matribox keeps it, its manual lists them the other way and nothing is verified there.
- Sonicake Smart Box: the dock's Controls tab is enabled and gathers the Smart Box's controls, as on the Matribox. It holds (a) the per-preset footswitch assignment, a card for FS1 and one for FS2 with a chip per block (checked = the footswitch toggles it; same `11 4D` write, same three-block limit with its "already controls 3 blocks" reason, same read-back and "did not take" banner; the chips replace the FS1/FS2 buttons that sat in the block panel's header), and (b) the EXP / FS jack (type EXP, Single FS or Dual FS, and the targets; same `11 11` type and `11 16`/`11 17` target writes, targets still not read back), moved out of Global & EQ, which now keeps the levels, USB recording, re-amp, display and ECO. `SettingsDialog` takes a `section` (`global` or `expfs`) so the jack's code lives once. No new SysEx. The Pocket Master's tab stays disabled; its reason now says the tab holds the footswitch, EXP and FS settings of the Smart Box and the Matribox (PT-BR too). The Smart Box's disabled tab used to show the Pocket Master's text. Tests: e2e on the simulated Smart Box (tab enabled, FS assignment and the three-block limit in the tab, EXP/FS targets, nothing left in the old places) and on the Pocket Master (disabled, reason).

### Fixed

- Phone layout (touch screens up to 720 px wide, checked at 360, 390, 430 and 440 px on all three pedals): every control is at least 44 px to tap (header buttons, theme and language switches, preset list rows, bank and segmented switches, select menus and fields, model menu buttons, the chain's page arrows, and the Matribox chips and global switches); the small ones inside tight layouts (block on/off LEDs, move arrows, knob values, switches) keep their look and gain a 44 px hit area; the chain's move arrows are spaced so neighbours do not overlap; dialogs keep a 16 px gutter and scroll inside when taller than the screen; the MIDI tab's "Set up my controller" panel no longer runs past its right edge (its grid and flex tracks shrank to min-content, so the button selects and the help paragraphs were wider than the panel and clipped by its overflow; they now shrink, the selects fill the width and long text wraps). Desktop and mouse layouts are unchanged (`apps/web/app/phone.css`, in a `pointer: coarse` + `max-width: 720px` query). New e2e `phone-layout.spec.ts` asserts no sideways page scroll, nothing outside the screen, 44 px targets and dialogs that fit, and that nothing inside the MIDI controller setup panel runs past the panel's right edge (a clipping check that page scroll cannot see), on the simulated Pocket Master, Smart Box and Matribox.

- MCP server (Pocket Master and Smart Box): `save_preset`, `restore_backup` and `copy_preset` (and the `smart_box_` save) can refuse chosen slots in code, with a plain message and nothing sent. The guard is opt-in: set `OPENSONICX_PROTECTED_SLOTS` (for example `P01-P04` or `P01,P02,P05`); unset, every slot can be written, and an invalid value stops the server at startup. Before, only the tool text said to ask first.
- Matribox II Pro: connecting no longer shows a console error when the unit is slow to answer the first read. On the owner's connect the unit sent expression-pedal notices (`08 00 05 01` and an undocumented `09 00 05 01`, flag 1 cmd 0x10, the preset list read's own flag and cmd) for 3 s instead of the preset list (`00 00 0A 01`); the link rightly skipped them as notices, but the format check's preset-list read timed out with `console.error` and counted as "preset list: no reply", so the unit could be flagged as an unknown firmware (writing off) although the same read, asked again by the editor right after, was answered. A read (and an ask with a read frame) that times out is now asked once more, logged with `console.warn`; only a second timeout fails, with `console.error` and the error shown in the editor as before ("…within 3000 ms, asked twice"). Writes are not repeated. No new SysEx: the repeat is the same read request. Tests: core link tests with a port that answers the first read with those notices only.
- Tempo changed on the unit is followed by the editor. Tap tempo on the Smart Box (CC 70) changes the preset BPM and the unit announces it with `12 42 02 20 04 00 <u32 LE>` (the write is `11 42 02 20 01 00 <u16 LE>`; the notice carries four bytes: 143, 125 and 260 seen), but the notice was ignored, so the header's BPM knob kept the old value. `decodeNotification` now turns it into a BPM edit (40..260; anything else, and the volume field `12 42 01`, is still ignored); no read and no write. Tests: core with the sample frames, e2e on the simulated Smart Box.
- MIDI tab: the controller monitor stayed in the language a message arrived in ("canal 1 · … → Afinador liga/desliga" after switching to EN). A row now keeps only the raw message and is worded when drawn. Test: the same row in PT, EN and PT again, and e2e switching the language with rows on screen.
- Sonicake Smart Box: the EXP / FS jack's footswitch targets are read from the unit. After a page refresh Function 1 and Function 2 (and the Single FS target) showed "Not set" because the editor assumed the unit does not report them. The owner's V1.0.6 SysEx logs show they are record 08 04 of the settings reply (`12 10`): three u16 little endian at the byte offsets the `11 16` writes address, single FS at 0, dual FS Function 1 at 2 and Function 2 at 4, by `FS_TARGETS` index (the capture before the owner's change held 02 / 0C / 0D = Tap Tempo / CTRL 1 / CTRL 2; after setting Dual FS with FX1 / FX2 and refreshing, 02 / 04 / 09 = Tap Tempo / FX1 / FX2). Record 01 05, the jack type, was already decoded (0 EXP, 1 single FS, 2 dual FS, confirmed by the same logs). Core's `decodeGlobals` returns them as `fsTargets` (null on the Pocket Master, which has no such record, or on an out-of-range value); the panel shows them after a reload and when the type is switched, and the "not reported" note now only shows for EXP, whose target is still not found in the reply (it stays "Not set" until chosen). A footswitch target written within the settings re-read window no longer reads as "08 04 changed on its own". No new writes. Tests: the owner's packet 5 captures as fixtures, out-of-range and missing records, the simulated unit storing `11 16` in 08 04, and an e2e on the simulated Smart Box (Dual FS targets shown, changed, kept across a reload).
- Sonicake Smart Box: the 16 Smart Box-only amps name their real gear and sit in the AMP menu's gain groups instead of "Other" with an empty right column. Seen on the unit's AMP model menu (owner screenshot, 2026-12-02): Doctor CL, Flyman B1, Calif IIC+, Supero 2 OD, Bog SV CL, Bog XT M, Superb CL, Brit 900, Calif Star CL, Dizzy VH+, Calif Bass, Calif IV LD, Tanger R100, Brit 50, Superb OD and Doctor OD were listed under "Other" with no gear. The previous entry said no source names their gear; the Smart Box (QME-20) manual, firmware V1.0.1, does, for every one of them. `MODEL_INFO` now gives each its `basedOn` from that manual (Dr. Z Maz 38 Sr., Friedman "Brown Eye" BE-100 BE channel, Mesa/Boogie Mark IIC+ / Lone Star / Mark IV / Bass 400, Supro Dual-Tone 1624T, Bogner Shiva 20th Anniversary and Ecstasy modern mode, Matchless Chieftain 212, Marshall JCM900 and JTM50, Diezel VH4 channel 4, Orange Rockerverb 100) and a description that keeps the gain character `ampVoice` reads (clean, crunch, high gain; bass amps none), and `MODEL_GUIDE` gives each a group (Clean, Crunch, High gain, Bass), the right-column label in EN and PT and the Portuguese description. The menu groups by gain character, not brand, so they join the existing groups; no group was added. The same manual names the gear of the two bass amps added after Pocket Master V1.3.0 (A BassVT: Ampeg SVT; Voks Bass: vintage VOX AC-100), of the Smart Box's C-Wah (Dunlop Cry Baby), Phaser M (a modified MXR M101 Phase 90) and Bass 4x10 IR (Fender '59 Bassman 4x10): filled too. The other Smart Box-only FX (Fullchor, Phaser ST, Crystal Chorus, Whirlcho, Jet, Flanser, Vibrato ST, BBD Phaser, Lofi Vibrato, Flanger ST) and delays (Echo, Shiny, Dark, Flash, Glost, Damage, Flutter) are described without named gear in the manual: they get a description, a group and a plain label (no `basedOn`), so nothing on the Smart Box is left in "Other". The tone assistant's compact list now carries that gear next to the character. Display names unchanged. Tests: every Smart Box amp has a `basedOn`, every Smart Box-only model is described and names gear unless listed as having none in the manual, no Smart Box model in any block is grouped under "Other", the guide's label and length checks cover the Smart Box catalog.
- Tone assistant (Pocket Master, Smart Box, Matribox II Pro): tones for a well-known artist or style get the gain they need. Seen on the Smart Box (2026-12-02, Groq gpt-oss-120b, "timbre do Van Halen"): the model built the tone with DRV off, AMP Gain 20, delay off and a light reverb. Two causes in what the model was sent: the 16 Smart Box-only amps (Doctor CL/OD, Flyman B1, Calif IIC+/Star CL/IV LD/Bass, Supero 2 OD, Bog SV CL, Bog XT M, Superb CL/OD, Brit 900/50, Dizzy VH+, Tanger R100) reached it as bare names, with no gear and no description, so it could not tell a clean amp from a high-gain one; and nothing said that a parameter listed without a range runs 0..100, or how to stage gain for a style. Now `MODEL_INFO` describes those amps by their character only (clean, crunch or high gain, read from the name and its catalog family; no source names their gear, so `basedOn` stays empty and no brand is guessed), core's `ampVoice` gives every guitar amp's gain character (the tone adapter's own rule, now shared), the compact model list adds it next to the gear ("Marshall JCM800; crunch"), and a short `TONE_STYLE_GUIDE` (about 180 tokens) in the Pocket Master/Smart Box and Matribox instructions says how to stage gain per style on the 0..100 scale, to keep the drive the style uses, mids forward for rock, and delay and reverb modest unless the style is known for them. The Smart Box's instructions also named the wrong pedal ("...an editor for the Sonicake Pocket Master guitar pedal"): core's new `chatInstructions(pedal)` names the pedal the preset comes from, and the web editor's agent uses it (`CHAT_INSTRUCTIONS` stays the Pocket Master text). Display names are unchanged. Tests: the Smart Box instructions name the Smart Box and never the Pocket Master, every guitar amp on both pedals has a gain character and the Smart Box-only ones name no gear, every Smart Box amp reaches the first message with its character, the compact tags, the guide in both instruction sets and its length bound.

## [1.10.0] - 2026-12-02

### Added

- Sonicake Smart Box: presets as the official SonicLink `.prst` file, alongside the `.json`. The header's "Export .prst" (Smart Box only) re-reads the edit buffer and downloads it as `P33-Flicker.prst`; Import accepts a SonicLink `.prst` and loads it through the existing preset-file path (the same confirmation, diff and live-edit write as a `.json`), so nothing new is written to the unit. The codec is `packages/core/src/smart-box-prst.ts` (`writeSmartBoxPrst`, `parseSmartBoxPrst`, `crc8`). Layout of the 527-byte file (reverse engineered from three SonicLink exports): 0x00 "Smart Box" zero-padded to 16, 0x10 `00 00 01 00`, 0x14 CRC-8 (poly 0x07, init 0, no reflection, no xorout) over 0x15..end, 0x15 `FF FF FF FF`, 0x19 name (16 ASCII bytes, zero-padded), 0x29 the 474-byte edit-buffer body (our payload without its leading `12 41`), 0x203 twelve trailing bytes (written as a constant; unconfirmed, they resemble the tail of the 0x4F response; ignored on import). Import checks the magic (a Pocket Master or Matribox file is refused as not a Smart Box `.prst`), the size and the CRC, each with an EN and PT message. Tests build synthetic files only. Verified offline against three real SonicLink exports: each decodes, and re-encoding reproduces the file byte for byte. Unit tests only so far; the manual hardware check (import into SonicLink / from SonicLink) is pending.
- Sonicake Smart Box: the tone assistant (the AI tab, the desktop app's AI connection and the MCP tools). It is the Pocket Master's assistant over the Smart Box's own catalog: core's `modelChoices`, `resolveModel`, `formatModels` and `formatModelsCompact` take the pedal (the preset's `pedal`, the Pocket Master unless told), so the first message, `list_models` and a `model` change use only the models the Smart Box has, and a Pocket Master-only model (TWD-P 1x10, say) is refused before any frame is built; the first message names the pedal. In the web editor the AI tab is enabled on the Smart Box (it was disabled with the reason). Its edits go through the editor's one send path: every frame is checked against `isSmartBoxWrite` and the edit buffer is read back with the usual "did not take" banner; loads keep the Discard question and the load check, and `save_preset` only opens the Save dialog. The assistant has no footswitch tool, so `SMART_BOX_MAX_BLOCKS_PER_FOOTSWITCH` is never in play. No new frame type. MCP: new `smart_box_get_preset`, `smart_box_list_presets`, `smart_box_list_models`, `smart_box_edit_preset` (read back, an edit the unit did not take is named), `smart_box_undo_edit`, `smart_box_select_preset`, `smart_box_revert_preset` and `smart_box_save_preset` (slot label as `confirm`, slot backed up first), offered next to the unchanged Pocket Master tools (the 1.x contract is untouched); `which_pedal` names them. Tests: unit tests that a Smart Box tone only holds Smart Box models and only produces allowlisted frames (core and MCP), and an e2e on the simulated Smart Box (AI tab enabled, the applied result sends only allowed frames and reads back), all with scripted fakes and no key. `docs/smart-box.md` and the README line are updated.
- Sonicake Smart Box: IR and capture slots (2.0 phase, test version; PT-BR notice "Smart Box: edições ao vivo, salvar, renomear, copiar, ordem da cadeia, volume, BPM, footswitches, ajustes, EXP/FS, afinador, Organizar, importar e carregar ou renomear slots de IR e captura liberados para teste; apagar slot, instalar do TONE3000, restaurar fábrica e o resto ainda bloqueados."). The upload path now has its own allowlist, `isSmartBoxUpload` (`POCKET_PROFILES['smart-box'].writes.uploads`), which takes only the four slot writes the Pocket Master editor already builds: user IR upload `11 21` (2122 bytes, 512 int24 samples), IR rename `11 22` (22 bytes, 1..10 characters), capture upload `11 25` (2770 bytes, a 512-tap upload .clo with a good CRC) and capture rename `11 26` (22 bytes, 1..15 characters), each in its own flash-write domain, every fixed header byte checked, slots 1..5 (bytes 0..4). `PocketMasterLink.upload` checks the blob before anything is queued, and the transmit path lets through only the chunk frames it built from that blob. The flow is the Pocket Master's: session `12 30`, names read, chunks each acknowledged, the flash-write notice `12 1B 04`/`12 1B 03`, names read back and the slot's new name checked. The Clones & IRs panel is enabled on the Smart Box (Load WAV, Load .nam, Rename); an occupied slot still needs the "Replace" confirmation (the unit cannot send an IR or capture back, so there is no slot backup: keep the file). Confirmed on the real Smart Box (2026-12-02, checklist I0-I9): IR upload (`11 21`, 112 packets, notice `12 1B 04`), IR rename (`11 22`), capture upload (`11 25`, 146 packets, notice `12 1B 03`) and capture rename (`11 26`) work, persist after a power cycle, the IR plays, and the slot name lists update (`12 24` for captures). A stored capture is played only when the AMP block is in capture mode (edit-buffer on/off mask bit 9, module 9 = `0x0F00000N` for capture N+1): switch it in the AMP block page on the unit; the unit sends the notice `12 49` module 9 and the editor follows it and shows the capture. The editor itself still refuses to send the capture-mode switch (`11 49` module 9). The panel hints "To play a capture, switch the AMP block to capture mode on the Smart Box" (PT-BR "Para tocar uma captura, mude o bloco AMP para o modo captura na Smart Box"). The exported log held no `11 23`, `11 27`, `11 3F` or firmware frames. Never sent and refused on both the frame and the upload paths, with negative tests: IR clear `11 23`, capture clear `11 27` (Delete is disabled with the reason), factory reset `11 3F`. The Pocket Master's profile and upload path are unchanged.
- Sonicake Smart Box: TONE3000 installs. The TONE3000 panel's Install is enabled on the Smart Box and runs the Pocket Master's flow (search, pick a model, pick the slot and name, the "Replace" confirmation over an occupied slot, a capture's `.nam` converted in the browser). Nothing new is written: the download goes out as the same `11 21` (IR) or `11 25` (capture) upload blob through `isSmartBoxUpload`, with the `12 30` session and the names read back. As on the Pocket Master, nothing is selected afterwards; pick the IR on the IR block or the capture in the AMP model list. The notice now reads "...carregar ou renomear slots de IR e captura e instalar do TONE3000 liberados para teste; apagar slot, restaurar fábrica e o resto ainda bloqueados." (EN "...loading or renaming IR and capture slots and TONE3000 installs enabled for testing; deleting a slot, factory reset and the rest still blocked."). Covered by e2e on the simulated Smart Box (mocked TONE3000 API, reference signal and conversion workers): an IR into an occupied slot after the confirmation, a capture into an empty one, only chunk frames and the session sent. Confirmed on the real Smart Box (2026-12-02, checklist G1-G4): the TONE3000 install works for IR and capture slots.

### Fixed

- Sonicake Smart Box: parameters named by the assistant (`edit_preset`, the MCP `smart_box_edit_preset`/`edit_preset`) follow the Sync switches. Seen on the unit (2026-12-02, P32, FX2 Bias Trem with Sync on, prompt "timbre do Van Halen"): the model sent Rate 2, which core's `resolveParam` checked against the catalog's 0.1..10 Hz instead of the eleven tempo divisions, so it was written as division index 2 (1/4 became 1/2D) while a name like "1/2D" was refused ("Rate needs a number"). `resolveParam` now takes the specs from `specsFor` with the block's current values, as the editor's knobs (`paramSpecFor`) already did: a synced Rate, Time or S-Rate takes a division name or index and every other parameter (Depth, Vol, Bias, Mix, F.Back, S-Depth...) keeps its range. The batch's next call failed with `No parameter "Depth". Parameters: Rate, Sync`: it held a model change to Phaser (the Smart Box Phaser has only Rate and Sync) followed by Depth, checked against the Phaser; the error did not say which block and model it was checked against, so it read as Bias Trem missing Depth. It now reads `FX2 Phaser has no parameter "Depth". Parameters: Rate, Sync`. The Smart Box line of the assistant's first message says that with Sync on the controlled Rate or Time takes a tempo division (the names listed) and every other parameter keeps its range. A Smart Box preset read as a tone (TONE3000/convert paths) now drops a synced Rate or Time, as the Matribox adapter does, instead of reading the division index as Hz or ms. Tests: Bias Trem with Sync on (Depth, Vol, Bias by name, Rate "1/2D" = 2), Pure delay with Sync on (Mix, F.Back, Time "1/8" = 7, 500 refused), Sweep with S-Sync and D-Sync (S-Rate and Time take divisions, S-Depth and F.Back keep their ranges), the model-change error text, and the tone export.
- Sonicake Smart Box (and Pocket Master): a read no longer overlaps the last edit's acknowledge. Seen on the unit (2026-12-02): the assistant applied a tone as a batch of writes, and the read-back `12 43` went out 1 ms after the last write (`11 48` RVB Decay 30), before its acknowledge; the unit dropped that write (Decay stayed 50) and the editor reported "the unit did not take RVB Decay". Every read waited only for `drained()`, which resolves when the last queued edit is transmitted, not when it is acknowledged; the read-back timer runs from when the edits were queued, so it fired right as the batch ended. `PocketMasterLink.request` now waits, before sending, until queued edits are written and every sent edit is acknowledged (at most 300 ms for a missing acknowledge, the same wait a preset operation already used), so every caller is covered: the editor's read and Smart Box check, the globals check, the MCP tools. A request with no edit in flight still goes out at once. Matribox uses its own link and is not affected. Tests: a three-write batch then a read, the read goes out only after the last write's acknowledge; a never-acknowledged edit delays a read by at most 300 ms.
- Tone assistant: a malformed tool call no longer ends the message. Groq answers 400 `tool_use_failed` ("Failed to parse tool call arguments as JSON") when gpt-oss writes a tool call as broken JSON; only the free Groq setup asked again, once, and Groq with a paid key (or any other OpenAI-style provider, e.g. OpenRouter routing to Groq) showed "Groq answered 400" right away. Every OpenAI-style provider now sends the request again, at most twice in a row, with a note telling the model its last tool call was not valid JSON. Nothing ran on the failed request, so no edit is applied twice. Tests: two failures then an answer, three failures surface the error, an edit before the failure is sent once, the paid Groq path retries.
- Sonicake Smart Box: a write the pedal's allowlist refuses now names the change that needed it ("... Nothing was sent to the pedal. Refused: FX2 Sync.", PT "Recusado: FX2 Sync."; core `refusedEdit`), and the assistant's `edit_preset` says that when it fails none of the changes was sent and the model should drop or fix the named one and send the rest. Before, the model got only the generic refusal, sent the same list again and the message stopped with "edit_preset failed twice". Edits stay all-or-nothing per call, so the "What changed" list (a before/after of the editor's preset) only holds changes that were sent.
- Sonicake Smart Box: block toggles made with the footswitches now reach the editor. In stomp mode the unit announces a footswitch press with `12 4E` and a u32 LE block on/off mask (bit n = module n, the layout of the edit-buffer dump's `0x3001` record): on the owner's unit FS1 flipped bit 1 (FX1, `BF 01 00 00` to `BD 01 00 00`) and FS2 flipped bits 6, 7 and 8 together (FX2, DLY, RVB, `BD 01` to `7D 00`). `decodeNotification` returned null for it, so the tiles never changed. It now schedules one edit-buffer re-read (`12 41`) after the usual 250 ms settle, a burst being one read, as for `12 44`. The mask is not applied directly yet; the read is the source of truth. The Pocket Master was never seen sending `12 4E`; the shared code path makes the read equally safe there.
- SysEx log "Copy" button (and the problem report's and the /about page's Copy buttons) did nothing in the desktop app: Electron's permission handler granted only MIDI, so `navigator.clipboard.writeText` was refused (`clipboard-sanitized-write`) and the error only went to the console. The desktop app now grants `clipboard-sanitized-write` to its own `app://editor` page, and the three buttons share `copyText` (`apps/web/lib/clipboard.ts`), which falls back to a selected off-screen textarea and `execCommand('copy')` when the Clipboard API is missing (the editor opened by a LAN address, not a secure origin) or refused. "Copied" is shown only when the text was really copied.
- Sonicake Smart Box: a delay's Time (and a modulation's Rate, Sweep's S-Rate) after its Sync switch. The unit stores Time as a tempo-division index while Sync is on (500 ms became 4.0 = 1/4 on the owner's unit) and back in ms when it is off, but the editor kept showing the old ms: the read-back after an edit was only put on screen when an edit had not taken, and Time stayed a ms knob. Now the read-back always replaces the screen, a synced Time or Rate is a list of the unit's eleven divisions (1/1, 1/2, 1/2D, 1/2T, 1/4, 1/4D, 1/4T, 1/8, 1/8D, 1/8T, 1/16, the firmware V1.0.6 table) written as its index, turning Sync on shows 1/4 at once, and a Time edit just before a Sync switch is no longer reported as not taken. Confirmed on the real Smart Box (2026-12-02, checklist F1): the note-division Time/Rate display.
- Sonicake Smart Box: the editor follows a chain reorder made on the unit. A `12 44` notice (and `12 1B 01`, or any `12 1B` kind that is not the flash-write notices `02`/`03`/`04`) now schedules one edit-buffer re-read (`12 41`) after the usual 250 ms settle, a burst being one read; `12 48`/`12 49` stay zero-read. The `12 44` payload is decoded as the `11 44` layout and logged to the debug console (the raw frame is already in the SysEx log); the layout is still to be confirmed on the unit. Hardware-confirmed on the Smart Box (2026-12-02, owner's checklist E1-E3). The code path is shared with the Pocket Master, where the extra re-read on these notices is equally safe (read-only `12 41`, debounced).
- Sonicake Smart Box: the AMP block in capture mode. The AMP picker showed the raw value `clone:7000000` because the Smart Box listed no captures (the capture catalog code of slot 1 is `0x07000000`, the unit reports `0x0F000000`; the picker value matched no option) and the block header kept the normal amp icon. The picker now lists the occupied capture slots by name, shows and highlights the current one ("boogiee"), and the header draws the capture icon, as on the Pocket Master. The capture-mode switch `11 49` module 9 (0/1) and the capture model `11 47` module 9 are now on the Smart Box allowlist (owner's approval; the unit's notice `12 49` module 9 = 1 confirmed the mode is reachable): picking a capture sends the mode switch, then the capture code, with the usual read-back; picking a normal amp switches back to normal mode. The knobs of a capture (`11 48` module 9, alg 0..7) are allowed too, as on the Pocket Master. Two fixes from the first test on the unit: the read-back no longer reports "the unit did not take AMP model" after picking a capture (the unit reports capture 1 as `0x0F000000`, the editor sends the catalog's `0x07000000`; a capture is now compared by its low 24 bits), and the AMP drawing no longer changes after the read-back (the header and the chain tile use the same drawing, picked by the capture slot instead of the raw code). The AMP in capture mode is drawn with a dedicated capture drawing on both pedals (fixed blue body, a ghost copy behind and a red record dot) so it no longer reads as a normal amp; the same drawing is used by the tile and the header. The Clones & IRs hint now says to pick the capture in the AMP model list (PT-BR "Para tocar uma captura, escolha-a na lista de modelos do bloco AMP").

### Changed

- Editor, all Sonicake pedals: a parameter shown as a drop-down menu now shows only the menu. The Smart Box and Pocket Master block editor repeated the value in a badge above it (a synced delay Time, a modulation Rate or Sweep's S-Rate read "1/4" twice); the badge is replaced by an empty row so the menu stays level with the knobs and the name stays below, as on the Matribox, which already did this. The e2e asserts a synced Time has no value label. Confirmed on the real Smart Box (2026-12-02, checklist F1).
- Sonicake Smart Box: every Sync and Trail switch the overlay lists is now editable, enabled for testing and to be confirmed on the unit (owner's approval). Until now only the reverbs' Trail and Sweep's switches were written and the rest (modulation Sync, delay Sync/Trail, Analog included) were disabled as "unconfirmed". The switch is sent as `11 48` with the overlay's alg and read back like a knob, so one the unit does not take shows the usual "did not take" notice. `isUnconfirmedParam`, `confirmedSwitches` and the `smartBox.unconfirmed` message are removed. Tests: every listed switch passes the allowlist, an alg past the listed ones is refused, and the e2e toggles a delay Sync and Trail (frame and read-back) and shows the not-taken notice when the unit ignores it. Confirmed on the real Smart Box (2026-12-02, checklist F1).
- MCP server npm package now published as `sonicake-opensonicx-mcp` (it serves the Pocket Master, Matribox II Pro and Smart Box); its bins are `sonicake-opensonicx-mcp` and the old `sonicake-pocket-master-mcp`. The old package name stays published as a thin compatibility package (`apps/mcp-legacy`, same version, exact dependency on the main package, a bin that runs the main entry) so existing configs keep working; nothing is deprecated. The release workflow checks its version and publishes the main package first, then the compat one; the pack smoke test packs both. READMEs and /about use the new name; tool names are unchanged.
- MCP server name is now `opensonicx` (was `pocket-master`) and log lines are prefixed `[opensonicx-mcp]`. Clients that keyed tool names on the old name (for example `mcp__pocket-master__get_preset`) will see new prefixes (`mcp__opensonicx__get_preset`); re-add the server with `claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp`. The old package name `sonicake-pocket-master-mcp` still works.
- Dev dependencies (Dependabot group, #317): `@biomejs/biome` 2.6.8 to 2.6.9, `@types/node` 26.6.6 to 26.6.11, `electron` 45.4.1 to 45.5.0, `@axe-core/playwright` 4.14.0 to 4.14.1 and `@types/react` 19.3.0 to 19.3.3.

## [1.9.0] - 2026-12-02

### Changed

- /about page: "Buy me a coffee" (Buy Me a Coffee) is now a button with a cup icon in the open-source section, instead of a fourth plain text link that was easy to miss.

### Tests

- Sonicake Smart Box: the frames the editor sends after a notice from the unit are now pinned by e2e tests (no change in behavior). A knob (`12 48`) or block switch (`12 49`) notice updates the screen and sends nothing (zero reads, also for a burst of ten); a preset switch (`12 43`) causes one `12 41` read after it settles, also for a burst of five switches, and never a `12 4F`. `docs/smart-box.md` lists what each notice does.
### Security

- Dependencies: `cross-spawn` 7.0.6 to 7.1.2 (lockfile refresh within `^7`; fixes the Windows batch-file command injection, used by the MCP SDK and electron-builder) and `tar` 7.5.23 to 8.0.5 through a root `overrides` entry (fixes node-tar's `UnpackSync` never completing after a failing entry; build-time only, pulled by electron-builder's app-builder-lib and node-gyp, whose latest releases still depend on `^7`). tar 8 needs Node 22 or newer, which the repo already requires. Closes the two open Dependabot alerts.

### Fixed

- Sonicake Smart Box (found on the unit, 2026-12-01): copying a preset (P01 to P32) failed once with "copied, but P32 does not hold the same preset as P01" and passed when repeated, because the destination was read back before the unit had committed it. `copyStoredPreset` (shared by both pedals) now reads the source once and, on a mismatch, waits 300 ms and reads only the destination again, up to 3 times (`COPY_READBACK_RETRIES`, `COPY_READBACK_RETRY_MS`), failing only if it still differs. That error and "the pedal reported that the copy failed" now reach the Portuguese UI translated ("Copiado, mas o P32 não tem o mesmo preset que o P01.").
- Sonicake Smart Box: a footswitch takes at most 3 blocks (confirmed on the unit: with DRV, AMP and DLY on FS1, adding RVB was acknowledged and not taken). `POCKET_PROFILES['smart-box'].maxBlocksPerFootswitch` is 3; the core refuses a fourth block before any frame is built, and a block's FS1/FS2 toggle is disabled when that footswitch is full, with the tooltip "FS1 já controla 3 blocos (máximo da Smart Box)". The simulated Smart Box refuses a fourth too.
### Docs

- README updated for 1.8.0: the shared header on both pedals, Convert preset to… (with `convert_preset` in the MCP tools), Organize presets, the Matribox's Revert, Copy…, Tuner and per-slot Backups list, and the role chip taken from the preset name (press the role button again to clear it); the removed preset library and saved-tone tools are no longer mentioned; the /about page (EN and PT-BR) mentions Convert preset to…, Organize and the per-slot backup list, and the Smart Box entry is reduced to "in testing, experimental" (its features are listed in PR #314's docs); the open-source section links Buy me a coffee (the link already in the README and FUNDING.yml).

### Added

- Sonicake Smart Box: settings writes (2.0 phase, test version; PT-BR notice "Smart Box: edições ao vivo, salvar, renomear, copiar, ordem da cadeia, volume, BPM, footswitches, ajustes, EXP/FS, afinador, Organizar e importar liberados para teste; slots de IR e captura, restaurar fábrica e o resto ainda bloqueados."). The allowlist (`isSmartBoxWrite`) now also takes, each with its exact payload and range: the preset BPM `11 42 02 20 01 00 lo hi` (40..260, `setPresetBpm`); global settings `11 11 a0 a1 00 00 int32` for the records identified on the unit only (master 0..100, the four levels -20..20, USB recording mode, re-amp, ECO, boot anti-touch protection, EXP/FS type 0..2, backlight 0..10; never battery-only or any unidentified record); the EXP/FS targets `11 17 01 v` (0..7) and `11 16 00|02|04 v` (0..17); the per-block footswitch `11 4D switch module on` (`setFootswitch`, module 0..8, never 9); and the tuner, exactly `B0 3A 7F` or `B0 3A 00`. Settings are written one record at a time, so the rest of the 107-byte globals reply is never touched, and each batch is read back: the reply before the first write is compared with the one after (`globalsNotTaken`: every written setting holds its value, every other record is byte for byte as it was); a mismatch is named ("Smart Box: não aplicado: Master.") and the open Global options show what the unit holds. The footswitch masks are decoded from the edit buffer's record `0x0003` (`Preset.footswitch`, Smart Box only: FS1 and FS2 bit masks over modules 0..8; P02 reads FS1 = DRV, FS2 = DLY+RVB), edited per block with FS1/FS2 toggles in the block header and read back; the BPM is a knob next to the preset volume, read back from record `0x2002`. `diffPresets` never asks for BPM or footswitch edits on a Pocket Master preset (that unit ignores them). EXP/FS targets are not in the settings reply, so they are sent and not read back. Global options on the Smart Box add USB recording, re-amp, ECO and the EXP/FS jack, and never show the factory reset. `11 3F` factory reset, `11 23` IR clear, `11 27` capture clear, IR/capture uploads and renames, firmware messages, the amp-mode switch to a captured profile, battery-only, the unconfirmed Sync/Trail switches and the assistant stay refused, with negative tests. Tested against the simulated Smart Box only; owner's checklist H0-H9 to run on scratch slots P31-P33.
- Sonicake Smart Box: storing presets (2.0 phase, test version; PT-BR notice "Smart Box: edições ao vivo, salvar, renomear, copiar, ordem da cadeia, volume, Organizar e importar liberados para teste; ajustes, afinador, slots de IR e captura e o resto ainda bloqueados."). The allowlist (`isSmartBoxWrite`) now also takes save/rename `11 4A` (P01..P50 only, a name exactly as `encodeName` writes it), copy `11 4B` (into P01..P50 only), chain order `11 44` (a valid chain) and preset volume `11 42 01` (0..100), each with its exact payload; a model swap `11 47` must name a model the Smart Box catalog lists for that block, so TWD-P 1x10 or an unknown code never reaches the unit. Save, rename, Organize and Restore use the Pocket Master's flows: the target backed up first (tagged `"pedal": "smart-box"`, never restored into the other pedal), then the save, the names and the loaded slot read back, and on the Smart Box the stored slot (`12 4F`) compared with the buffer too. Copy backs the destination up first on the Smart Box. Chain order and volume are read back like the live edits. A Pocket Master preset file picked on a Smart Box always goes through the conversion (models the Smart Box lacks are mapped) and `loadIntoEditBuffer` refuses another pedal's preset or an unknown model before anything is sent. The core backup flows decode dumps in the connected pedal's catalog. BPM, globals, EXP/FS, footswitch, tuner, IR/capture uploads, renames and clears, factory reset and the unconfirmed Sync/Trail switches stay refused. docs/smart-box.md also records that the Smart Box acknowledges `11 43` with `14 08` (owner's log, 2026-12-01). Tested against the simulated Smart Box only; owner's checklist G1-G8 to run on the unit.
- Sonicake Smart Box: live edits with readback (2.0 phase, test version; PT-BR "Smart Box: edições ao vivo liberadas para teste; salvar e o resto ainda bloqueados"). A knob, block on/off, a model swap within a module and loading a preset slot (with the "Discard and load" question over unsaved edits) now go to the Smart Box, the same frames the Pocket Master editor sends; Undo, Redo and Revert work because they use only those. Each is read back: live edits from the edit buffer once the editor is quiet (each edit checked on its own field), a load by the current preset and the edit buffer against the stored slot. A write the unit did not take is named in a PT/EN error and the screen shows what the unit holds; nothing is retried. The core link's Smart Box guard is now an allowlist of frame types (`isSmartBoxWrite`: `11 48`, `11 49` modules 0..8, `11 47`, `11 43`, exact lengths), so save, rename, copy, chain order, preset volume, BPM, globals, EXP/FS, footswitch, tuner, uploads, IR and capture clears, factory reset and the amp-mode switch stay refused; they stay disabled in place with the reason. Sync/Trail switches not yet checked on the unit (all but the reverbs' Trail and Sweep's), including the Analog delay's, are disabled and refused (`isUnconfirmedParam`). Tested against the simulated Smart Box only; to check on the unit before anything else is enabled. See docs/smart-box.md.

- Sonicake Smart Box, read-only (experimental, test version; PT-BR "Smart Box: leitura apenas nesta versão de testes"). The editor recognises the Smart Box by its USB MIDI port name ("Smart Box", and "Smart Box BLE" over Bluetooth), opens it with the Pocket Master's protocol and shows its presets, chain, blocks, parameters, global settings, firmware and IR and capture names, and follows what is done on the unit (knobs, block switches, preset switches, the modified flag). Every write is refused in the core link for the Smart Box (nothing but read queries is sent), and the header, the block knobs, the preset list, the IR and capture slots, the global settings, the backups and the AI tab show their write actions disabled in place with the reason. Read, Export preset and Convert preset to… work. Tested against a simulated Smart Box only; to check on the unit (firmware V1.0.6). See docs/smart-box.md.
- Core: a Smart Box catalog (`smartBoxCatalog`, an overlay on the Pocket Master's): the 36 models SonicMaster adds (FX, amps, Bass 4x10 cab, delays) and Sync/Trail switches, with the official QME-20 data winning where the two disagree (no TWD-P 1x10, 0x0B000001 is Echo and 0x0B000014 Analog (both confirmed on the unit), Trail on the reverbs, Sweep's S-Sync/D-Sync/Trail). `PedalKind` gains `'smart-box'`; `PocketMasterLink` takes the pedal and its profile (`POCKET_PROFILES`); a decoded preset and a preset file carry `pedal: 'smart-box'`, so its models resolve in the right catalog and the Pocket Master refuses a Smart Box file as its own.
- Convert preset to… lists the Smart Box (`TONE_ADAPTERS['smart-box']`, the Pocket Master adapter over the Smart Box catalog). Converting to it only downloads a file: nothing is loaded into the unit in this version.
- MCP server: `which_pedal` names a connected Smart Box; no tool drives it yet.

## [1.8.0] - 2026-12-01

### Added

- Convert a preset to the other pedal (PT-BR "Converter para …"): "Convert preset to…" in the shared preset header (both pedals) rebuilds the loaded preset (unsaved edits included) for the other pedal. A report lists every block: kept on the same gear, approximated (same gear family, or the closest gear), a generic model of the same kind, or not converted and why (user IRs and captured profiles are files on the pedal, the Matribox's knob, footswitch, CTRL and expression assignments name its own blocks, a kind of effect the target lacks, no free place in the chain), plus the parameters that took the target's default. The result downloads as the target's own preset file (Matribox .prst, Pocket Master preset JSON). A file of the other pedal picked in Import opens the same conversion, and then "Load into the edit buffer" puts it on the connected pedal without saving it.
- Core: a pedal-agnostic tone (`src/tone/`): an ordered chain of blocks with a role, the gear the model is based on, on/off and parameters by semantic name normalized over each model's range (real units kept when both sides know them). Each pedal has an adapter (`toTone`, `fromTone` with a report; `TONE_ADAPTERS`, `convertPreset`), so a new pedal only adds its adapter. Model choice: same gear (spelling normalized), else gear family or closest gear, else the target's generic model, else dropped; deterministic. `encodePreset` writes a Pocket Master edit-buffer dump from a decoded preset and `mbBuildPreset` builds a Matribox preset from a chain.
- MCP server: `convert_preset` converts a preset file of one pedal to the other offline and returns the converted file content and the report.
- Conversion keeps an amp's channel: the amp's voicing (clean, drive or high gain) is read from the Matribox amp type and from the Pocket Master model description, and among models of the same gear the same voicing wins. A Soldano lead (Pocket Master "Sol 100 LD") no longer becomes a clean amp, and a clean amp never lands on a driven one (the generic fallback for a clean amp is Dark Twin / BLK-BIG).
- A converted Pocket Master preset keeps the usual module order when the placed blocks already follow it, instead of moving the unused modules after the EQ.
- The convert dialog closes after "Download for ..." and colors each outcome (same gear green, approximated yellow, generic orange, not converted red); the text label stays.
- Same action layout on every pedal. Both editors share one header, in one order: Undo, Redo, Read, Revert, Save…, Copy…, Export preset, Import preset…, Convert preset to… ▾, Tuner and a gear for Global options (PT-BR: Desfazer, Refazer, Ler, Reverter, Salvar…, Copiar…, Exportar preset, Importar preset…, Converter preset para… ▾, Afinador, Opções globais). Everything after Save… folds into one "More actions" menu on a narrow screen, on both pedals. The Pocket Master's export, import and convert moved there from the Library tab.
- "Convert preset to… ▾" lists every other supported pedal (taken from the pedal list, not a fixed pair) and a choice opens that conversion's report. A file of another pedal picked in Import still opens the conversion.
- Matribox II Pro: Revert (loads the slot again, dropping unsaved edits), Copy… (copies one slot over another: the source is read, the target backed up first, written whole and read back, like an import; unsaved edits of the loaded preset are discarded and the dialog says so) and a Tuner in the header, which sends the same tuner Control Change the Controls tab's switch did. The switch is gone from the Controls tab so the tuner has one state (that fold is now just "Tempo").
- Matribox II Pro: the Backups tab lists the slot backups kept in this browser (made before each save, import, copy and restore) with Restore, Download and Delete, above back up all and restore all, like the Pocket Master's list. A restore backs the slot up again first, so it can be undone from the same list.
- The dock has the same tabs in the same order on both pedals: Clones & IRs, Controls, AI, Backups, Global & EQ. The Pocket Master's Controls tab stays in its place, disabled, with a tooltip saying the Pocket Master has nothing to set there. The AI tab shows once a preset is read, on both.
- Organize presets (PT-BR "Organizar presets"), for the Pocket Master (user slots P01–P50) and the Matribox II Pro (1A–60D): an "Organize…" button in the preset list opens the slots as a list to put in another order, for a gig's setlist. Drag a row, use its arrows or Alt+Up/Down, or "Swap…" two; the slots that would change are highlighted with where they came from. Apply lists every slot change ("P05 LEAD → P02") and asks first. Every slot that changes is then read and kept as a backup in the Backups tab before anything is written (nothing is written if the browser will not keep them), each slot is written through the existing restore path and checked by reading it back, one at a time, and it stops at the first failure saying which slots were already written. The loaded preset is loaded again from the slot it moved to. Refused while the loaded preset has unsaved edits (Organize loads other slots), and on a Matribox whose firmware format is unknown (read-only). The planner (core `planSetlist`) writes only the slots whose content changes and does cycles (a swap, a move with shift, a rotation) with one preset held in memory, never an extra slot; a pedal only brings "read a slot / write and check a slot / keep the backups" (`applySetlist`).

### Changed

- The Matribox II Pro's preset header keeps only the name, the sync chip and the patch volume; its actions moved to the shared toolbar row, the same place as the Pocket Master's.

### Removed

- The preset library (the Library tab, the list of exported and imported presets kept in this browser) and the Pocket Master assistant's saved-tone tools (`list_saved_tones`, `load_saved_tone`, `keep_tone`) that used it. Presets exported or imported earlier stay in the browser's storage under `pocket-master-editor.presetLibrary.v1`, unread; clearing the site's data removes them.

### Fixed

- Docs (Matribox): the clone section no longer says our clone "sounded the same as the official one" (also in the released 1.2.0 note, which stays as written). The owner's 2026-11-25 A/B, with the earlier Pocket-Master-converter fit, was "close, but much bassier" than the official CLONE at the same level; the `startClone` port has not been heard on the unit yet. The Phases list no longer waits for the owner's check: support was validated and declared stable on 2026-11-30.
- e2e: the drum machine "follows the changes made on the unit" spec waits for the editor's connect reads to settle before the unit's notices (an older read answer overwrote them, 8 of 30 runs failed); the knob-notice spec races the knob against the 0.4 s held-notice delay instead of counting animation frames.
- Save dialogs (both pedals): the active role button (CLEAN / RHY / LEAD) can be pressed again to remove the role, which drops the suffix from the name. A slot is no longer given a chip by its position once it is named: a name without a role suffix shows no chip (a preset named "53A-MT" in slot A showed CLEAN and the tag could not be removed). Only a blank slot still shows its positional hint (CLEAN / RHY / LEAD, or LIVRE for the Matribox's D). The bank header of the loaded preset follows the same rule.
- The AI dock tab no longer fails WCAG AA contrast (the red label and frame measured under 4.5:1): it keeps its outlined frame, glowing LED and states, now in the app's amber accent (`--ws-amber`), and the accessibility checks no longer exclude it.
- Loading a preset into the Pocket Master's edit buffer, or restoring one, now names what the pedal did not take when its check fails ("the pedal did not take every edit (preset volume, DRV Gain, chain order); nothing was saved"), up to four items, instead of a bare message.
- Matribox II Pro: a converted preset loaded into the edit buffer (and any whole chain: Undo, Redo, the assistant) kept the cab the unit picked for the amp instead of the preset's own, with no error. This happened when the unit's Cab Match / Auto CAB setting was on (Hot Rod 4x12 in place of US Metal 4x12 under a Soldano amp). After the writes the chain is now read back and compared with the target (models, on/off and values). What still differs is written once more from the unit's state, so the CAB model goes again after the AMP. Anything left after that is an error that names it ("The Matribox did not take every edit (CAB model)"), and the unit is put back as it was.
- Converting a Matribox preset to the Pocket Master: a modulation or FX after the amp now prefers FX2 (one before it FX1), and when the placed blocks cannot follow the usual order the unused modules still keep their usual place (NR first, RVB last) instead of being sorted to wherever they land.
- The "did not take every edit" errors (Matribox II Pro chain loads, and the Pocket Master edit-buffer check) are translated in the Portuguese UI, also inside the "nothing was applied" rollback message.
- Matribox II Pro: a list parameter (CHOR-WIDE Mode, DRV Mode, AC SIM Mode, the delay's Low Cut...) shows only its menu; the second chip that repeated the selected label is gone. The catalog's range for CHOR-WIDE Mode is 0..3 with the labels 1..4, so the menu offers 1 to 4 and writes the step index (0..3), unchanged.
- Preset lists (both pedals): the CLEAN / RHY / LEAD chip comes from the preset's name when it ends in one ("MTL-RHY"), so it moves with the preset when Organize reorders the slots; a name without a role still shows the role of its place in the bank.

## [1.7.0] - 2026-11-30

### Added

- "Report a problem" (PT-BR "Reportar problema") next to the SysEx log link, for the Pocket Master and the Matribox II Pro. It builds a diagnostic report (app version, browser or desktop app, browser and OS, pedal, connection, firmware when known, the last 200 SysEx lines and the loaded preset as decoded JSON; never keys, settings or audio), shows all of it in a read-only box, and offers Copy, Download .txt and Open a GitHub issue (only a short title is prefilled; the report is pasted in). The bug form has a matching "Diagnostic report" field. For the Matribox the firmware line gives the connect-time firmware-format check (matches V1.2.2, or what differs), since the unit does not report its version.
- Matribox II Pro: a known-firmware gate. The editor was built on firmware V1.2.2 and the unit does not report its version, so on connect it fingerprints the replies it reads (preset list, current preset, preset with its nine sections and section 0, global settings, global EQ, IR names, capture names, drum machine). If any differs, editing is switched off to protect the presets: a notice (EN and PT-BR) lists what differs, the controls show disabled, and every write is refused at the link, so the assistant, Undo, imports, uploads and restores are covered too. Selecting presets and backing up still work. "Allow editing anyway" (after a confirmation) turns editing on for the session only; nothing is remembered.
- MCP server: the Matribox write tools refuse with the same reason when the unit's format is not V1.2.2's; reads keep working. `OPENSONICX_ALLOW_UNKNOWN_FIRMWARE=1` overrides it.

### Fixed

- Matribox connect and Read: the firmware-format check no longer doubles the read time. Its reads are the same requests the editor makes right after, so one read pass now asks the unit each of them once and both use the reply.
- Pocket Master: "Show the SysEx log" and "Report a problem" sit under the editor like the Matribox's, instead of inside the Backups dock tab where a wide screen hid them.
- Matribox block panel: a model picked from the model menu while the editor was reading the unit (a reload after the expression pedal, a chain change on the unit, or the reads on connect) was dropped without a word: the menu closed and the old model stayed. The model button is now disabled while the editor is busy or read-only, like the other controls, and a model picked from a menu opened just before is changed once the read ends.
- Matribox Controls tab, CTRL cards: a check box shows whether the CTRL holds a block, and the chips it holds light up only while their block is on, so a press changes its own card. Before, every block a CTRL held stayed lit, so pressing CTRL 1 on the unit (turning its drive and dynamics off and its EQ on) changed nothing on screen; the lights now follow each press.

### Documentation

- README and project page: screenshots regenerated with the real pedal colours on the blocks and their drawings.
- GitHub Sponsors: the repository's Sponsor button now offers GitHub Sponsors (github.com/sponsors/fgbona) next to Buy Me a Coffee.

### Removed

- Removed a Pocket Master tuner probe log (`try-tuner-…txt`) committed by mistake in #145; probe logs (`try-*.txt`) are now ignored.

## [1.6.0] - 2026-11-30

### Added

- Blocks take the enclosure colour of the real pedal their model is based on, in both editors: the Matribox drive SKR (Ibanez TS808) is Tube Screamer green, a Boss DS-1 orange, a Phase 90 orange, a DM-2 cerise, and so on (47 gear entries, one source each, in `apps/web/lib/pedalColorTable.ts`). It colours the chain tile, the pedal drawing inside it and in the block panel (the drawing takes the real enclosure colour itself, its marks in black or white to match), the block panel, the footswitch strip and the footswitch chips; the Pocket Master's Scream, Shark, Dark Mouse, Boost, phaser, chorus and gate blocks too. Black pedals get a light-gray accent on the dark theme, white ones darken to the lightest gray that holds 3:1 on the light theme; every tint keeps 3:1 against the tile in both. Rack and modeller gear, gear whose colour varies by version, and models with no gear keep their module colour.

## [1.5.3] - 2026-11-30

### Fixed

- Matribox Controls tab: the "Tuner and tempo" panel starts folded, like Quick knobs, Expression pedal and Drum machine.
- Matribox Global & EQ tab, wide screens: the EQ display spanned an empty third grid row, leaving a gap of about 120 px above the hint that hid the settings below; the hint now sits right under the display.
- Project page: the three "Open the editor" links (top bar, hero, "In the browser") open the editor in a new tab, so the project page stays open.
- e2e: "Global options follows the settings changed on the unit" waits for the settings read to finish before the unit's notice, which a read still in flight could overwrite (failed about 1 run in 10 under load; 450 of 450 after).
- Project page: the Matribox II Pro's "Stable" status is green like the Pocket Master's, not amber (the experimental colour); the unused `.site-status-exp` style is removed.

### Documentation

- CONTRIBUTING: no Sonicake or third-party content (alg_data.json, their descriptions, firmware, commercial preset packs, artwork), never firmware or bootloader messages, and how an outside pull request is run, reviewed and merged. Repository settings: every outside pull request's CI needs a maintainer's approval, Actions must be pinned to a full SHA, and only admins can create, move or delete `v*` tags.
- README (English and Portuguese): a "Project page" badge first in the status row links to the project page (fgbona.github.io/OpenSonicX/about), which is now also the repository's Website link.

## [1.5.2] - 2026-11-30

### Changed

- Matribox II Pro support is now stable: validated on the owner's unit; the editor's experimental banner and LED, and the 'experimental' notes in the MCP tool answers, README and docs, are removed.
- Matribox II Pro: **a knob dragged in the editor now reaches the unit smoothly, like the Pocket Master.** Each set param waits for the unit's echo (so the newest value goes out only once the unit took the one before), but the unit's firmware holds back a repeated echo, the newest kept, until 150 ms pass without one or 10 are held (capture mb-25: the official editor's volume drag, 17 writes, 3 echoes). So every write after the first waited about 150 ms: a drag sent about 7 values a second and the unit lagged behind the knob. The link now sends the preset-tempo read (`04 00 05 01`, the read the knob flush already uses) right after each set param, patch-volume or global-setting write; its answer is a different notice, which makes the firmware let the held echo out at once. A drag now streams at the unit's own round trip: one write in flight, the newest value per knob kept (the queue never grows), and the last value always sent and confirmed. Against the simulation of the firmware's queue, 50 writes take under 50 ms instead of 7 s. Not yet checked on the unit.
- Save button (Matribox and Pocket Master): while the loaded preset has edits not stored, the Save button wears the same amber frame as an edited switch, so unsaved work is easy to spot; its tooltip says "Edited, not stored". e2e checks in both editors.
- Portuguese UI: switch values read On / Off instead of Ligado / Desligado (also the MIDI Off option in Global options), so a switch keeps its width when it flips, as in English. Screen-reader labels stay in Portuguese.
- Matribox block panel: a synced delay Time or modulation Rate shows only its tempo-division menu ("1/4 · 750 ms"), not the same text twice as a chip above the menu; an edited one frames the menu.
- Project page: the hero screenshot (the page's Largest Contentful Paint) is fetched with `fetchpriority="high"`, so it no longer waits behind scripts and fonts; the other screenshots stay lazy.
- Preset sidebar between 901 and 1279 px wide (or on short screens, tablets in landscape): its height follows the dynamic viewport (`100dvh`, Baseline widely available since Safari 15.4 and Chrome 108), so the end of the preset list is no longer hidden under a mobile browser's toolbar. Desktop browsers, where both units are equal, look the same.

### Fixed

- Matribox: the edited state (the Save button's frame, "Edited · not stored", the preset's dot) now follows the content: a value set back to what the slot stores is no longer an edit, although the unit keeps its own edited flag.
- Accessibility, Windows High Contrast (forced colors): the block LEDs, the parameter switch LEDs and the EQ panel's power and switch LEDs keep a system-colour fill (Highlight when on, Canvas with a border when off), so on and off still differ once the browser drops their gradients and glows; a focused knob, a focused slider and the highlighted option of an open model menu get a Highlight outline instead of the box-shadow ring the browser removes. Nothing changes outside forced colors.
- Accessibility: the Matribox name fields (Save, IR load, IR rename, clone upload) point at their "1 to 16 characters…" rule with `aria-describedby`, so a screen reader says why the name is refused, as the Pocket Master's Save dialog already did.
- Reduced motion: the chain strip's ‹ › buttons jump a page at once instead of gliding when the system asks for less motion (a script smooth scroll ignores that setting).

## [1.5.1] - 2026-11-30

### Added

- Matribox II Pro: the SysEx log (the "Mostrar o log de SysEx (diagnóstico)" / "Show the SysEx log (troubleshooting)" link at the bottom of the editor) now works in Matribox mode too. It is the same log component as the Pocket Master's and lists every MIDI message sent to and received from the unit (TX/RX, timestamp, hex), so a problem such as tap tempo can be diagnosed without MIDI Monitor. It keeps the last 2000 lines, can be copied and cleared, and causes no editor re-render while closed (traffic goes to a store only the open log subscribes to).
- Matribox: user IR upload now takes WAVs of any rate from 8 to 192 kHz (96 kHz, 88.2 kHz, 192 kHz, 22.05 kHz, ...). Rates the official tool's r8brain path is ported for (44.1 to 88.2 kHz, like 48 kHz) keep that byte-checked path; the others go through a new dependency-free windowed-sinc resampler (`sincResample`, linear phase, keeps the IR's timing, peak and energy). Stereo WAVs use their first channel, as before.

### Changed

- Desktop app: the "AI connection" panel now sits in the dock's AI tab (below the tone assistant) for both the Pocket Master and the Matribox II Pro, instead of the Backups tab.
- Core: unreadable IR WAVs throw `IrWavError` with a typed `code` (`not-wav`, `no-data`, `bad-rate`, `bad-bits`, `no-channels`, `bad-channel`); the web editor shows them in the UI language (English and Portuguese) when loading a TONE3000 IR, and the IR note now says "8 to 192 kHz".

### Fixed

- Block panels (Matribox and Pocket Master): an edited switch or list parameter (a delay's Sync, Trail, Time division) now shows an amber frame round its value chip instead of the amber dot, which cut into the Off / On text ("Desligado" in Portuguese) and was easy to miss. The dot stays for screen readers ("Edited, not stored"); knobs keep the dot. An e2e check asserts the frame is drawn exactly on edited toggles, in English and Portuguese.

### Documentation

- Buy Me a Coffee: `.github/FUNDING.yml` enables the repository's Sponsor button, and both READMEs show a "Buy me a coffee" badge linking to buymeacoffee.com/fgbona.
- README (English and Portuguese) shows self-updating badges for total downloads, latest release, CI status, stars and license.
- README (English and Portuguese) shows tech-stack badges (TypeScript, React, Next.js, Node.js, Electron, Playwright, Biome, Turborepo, Docker, GitHub Actions, MCP).

## [1.5.0] - 2026-11-29

### Added

- Project page at `<site>/about`: a landing page in the visitor's browser language (Portuguese or
  English, the editor's own detection and PT/EN switch, light and dark themes) with the editor's
  screenshots, the supported pedals, the privacy model, how to get the app, the MCP server and
  Docker, and the credits and trademark notice. It is a static route of the web app (not
  precached by the offline service worker), is listed in `sitemap.xml`, has its own title,
  description and link-preview tags, and is linked from the not-connected welcome screen of the
  web editor and from both READMEs.
- Matribox: IR results of the TONE3000 search now have "Load into IR slot": choose the model, the
  user IR slot (default the first empty one, current names listed) and the name, confirm an overwrite
  of an occupied slot, and the WAV is downloaded, converted and uploaded; the names are read back
  to check. New core helpers `mbUploadIr`, `isEmptyMbIr`, `firstEmptyMbIr`, `mbIrNameFromTitle`.

### Changed

- Matribox TONE3000 search: when the site has a TONE3000 key but you are not signed in, the panel
  now shows a short note and a sign-in button instead of hiding.

- Matribox save dialog: no more "Replace …" checkbox to tick before saving. The dialog opens ready
  to pick the slot, the bank role and the name, and states which preset the save replaces.

### Removed

- Matribox II Pro: the estimated DSP load meter under the chain ("Estimated DSP load: N%") and the
  tone assistant's and MCP tools' DSP-load check (a chain "past the estimate" was refused, near it
  a note was added, and the preset text carried the figure) are gone, with `dsp-load.ts`. The
  estimate was not reliable: the owner saw it disagree with the unit. The unit's own "System
  overloaded" warning is still shown.
- Matribox Backups tab: the list of "Matribox backups" (the slots a save overwrote) is gone; the tab
  keeps "Back up all presets". The slot is still kept in the browser before a save, and a failed
  save still offers that copy as a download.

### Fixed

- Matribox: with a delay's Sync switch on, its Time is a tempo division (0..10), not ms, but the
  editor still showed a 20..4000 ms knob, and a turn would have written ms into a division. Now a
  synced Time (and the Rate of the synced chorus, flanger, vibrato, phaser, tremolo, Auto Filter and
  Filter models) is a selector of the 11 divisions, "1/4 · 200 ms" at the preset's tempo (the ms
  follows tap tempo; the stored value does not change), and writes the index. Turning Sync on or off
  shows what the unit sets (1/4, or the default). The tone assistant and the MCP tools read and set
  a synced value as a division name ("1/8D") or index and refuse ms. The model catalog gains `syncId`
  (the sync switch of each such value, resolved by `scripts/matribox-map.mjs`), and delay Time shows
  "ms". New core helpers `MB_SYNC_DIVISIONS`, `mbSyncMs`, `mbIsSynced`, `mbSyncToggleValues`,
  `mbCheckParamValue`. MCP contract: the `value` of `matribox_set_param` and the values of
  `matribox_build_tone`/`matribox_edit` params accept a string besides a number (widened, not breaking).
- Matribox Global & EQ: the EXP 2 input (expression pedal / one footswitch / two footswitches) is
  now a dropdown; as a segmented control its three long labels wrapped and spilled out of the card.
- Matribox II Pro: the tempo tapped on the unit (tap tempo on a footswitch) now shows in the
  editor. The unit reports each new BPM (`04 00 05 01` + u32, capture mb-47); the editor ignored it.
- Matribox User IRs: renaming an IR now gives the name field a whole row; it was squeezed into the
  slot's narrow cell (about 20 px), so the current name could not be seen or edited.
- The Matribox II Pro editor now follows the expression pedal: once it stops moving, the loaded
  preset is read again, so a parameter it drives (e.g. Volume) shows its real value instead of the
  stored one.

### Documentation

- README rewritten for the current features (workstation UI, the Matribox II Pro editor, the AI tab,
  Clones & IRs, Controls, the desktop app and the MCP server) and its screenshots refreshed from
  the simulated pedals (`e2e/readme-shots.spec.ts`). The old amp gallery, tube animation and
  assistant GIF, and their generator scripts, are gone. README.pt-BR.md points at the new images.

## [1.4.1] - 2026-11-29

### Changed

- Workstation UI: the readouts (knob values, Hz and dB, the preset display) are set in Meslo LG M
  instead of Share Tech Mono. The font is shipped with the app (Regular and Bold, subset to Latin,
  about 18 KB each), so visitors see it without installing anything; credited in
  THIRD_PARTY_NOTICES.md (Apache-2.0).

## [1.4.0] - 2026-11-28

### Added

- **Manual TONE3000 search in the Matribox II Pro editor's Clones & IRs tab.** Once signed in to
  TONE3000, a search panel takes a query, a platform (NAM captures or cabinet IRs) and a gear type
  (amp, pedal, full rig, outboard) and lists each tone with its creator, gear, platform, number of
  models and downloads, plus a link to it on TONE3000. "Load into CLONE" hands the capture (after
  choosing a model when the tone has several) to the existing Clones panel, which downloads,
  converts and checks it and asks for the overwrite confirmation before anything is sent to the
  unit; the slot defaults to the first empty CLONE. IR results can be browsed only: the editor does
  not upload IRs to the Matribox yet. It reuses the TONE3000 client and the assistant's load path.
  Strings in English and Portuguese; unit test for the clone name rule and an e2e test with the
  TONE3000 API mocked.

### Removed

- **The Matribox tone library ("Biblioteca de timbres")**: the Library tab of the Matribox II Pro
  editor and the assistant's saved-tone tools (list, load, keep) are gone until the idea is reworked.
  The Pocket Master preset library is unchanged. Tones kept earlier stay in the browser, unused.

### Changed

- Workstation UI: the amp faceplate's "Based on" line is set in the condensed label face, bold,
  uppercase and tracked out, instead of a cursive script, which read as dated. One web font fewer.
- Workstation UI: the dock's Assistant tab is now just "AI" ("IA" in Portuguese), lit in the stage
  red inside a glowing red frame with a slowly breathing LED (still with reduced motion), so the
  tone assistant stands out, and it sits after Controls (after Clones & IRs on the
  Pocket Master) instead of first.
- Assistant (Portuguese): the cost of a paid AI answer and the day's running total are now shown
  in reais, converted from the dollar estimate at a fixed rate and marked "(valor aproximado)",
  instead of in dollars. English keeps dollars.
- Matribox assistant: the output choice now reads "With cab simulation" / "Without cab simulation"
  ("Com simulação de cab" / "Sem simulação de cab") instead of naming the gear it plugs into.

## [1.3.0] - 2026-11-28

### Added

- **The workstation UI is the editor's new default interface.**
  See [docs/design/workstation-ui.md](docs/design/workstation-ui.md) for the layouts, the visual system
  and what is still open.
  - **Fixed-screen shell from 1280 px up**, like HX Edit or Axe-Edit. The page itself never
    scrolls; only the bank list, the block panel and the open dock tab do.
    - The top bar holds the preset display (slot, name, bank role, sync chip) and the actions.
    - Under it are the bank browser on the left, the signal chain with the rig-view gear drawings,
      and the selected block's panel.
    - A **bottom dock with real tabs** holds Assistant, Clones & IRs, Controls, Library, Backups
      and Global & EQ. It can fold, and an assistant capture upload opens its tab by itself.
  - Below 1280 px the same parts stack, with every dock panel shown. The phone layout is unchanged.
  - **Sync state**:
    - The preset bar shows whether the edit buffer is in sync with the pedal, edited and not
      stored in its slot, or being read or sent.
    - Amber dots mark the loaded preset in the bank list, each edited block, and **each edited
      knob, switch or list**. They compare against the value last read from or saved to the pedal.
    - Both pedals go through one read-only adapter (`lib/workstation/device.ts`,
      `useDevice.ts`); the protocol hooks are unchanged.
  - **Knobs**: click the value (or press Enter on a knob) to type a number; it is clamped and
    snapped, and Escape cancels. Knobs are 88 px in the block panel and 72 px elsewhere.
  - **Banks of three**: banks show CLEAN / RHY / LEAD by position (the Matribox's A/B/C, its D
    marked FREE; the Pocket Master's user presets in threes) as a hint only, never a rename. The
    save dialogs' CLEAN / RHY / LEAD buttons rename a preset within its bank (`MTL-RHY` →
    `MTL-LEAD`).
  - **Visual system:** the editor is drawn as hardware.
    - The stage: a near-black chassis with grain and machined panels instead of web cards. The
      preset shows on an OLED-style display (a glowing number, the name, bank, role and sync LED).
    - The chain: a pedalboard of square, category-coloured blocks, with gear drawings, a lit cable,
      IN/OUT jacks and LED bypass switches.
    - Controls: footswitches A–D as stomp caps with LED rings, under the chain and clickable;
      keys instead of pills, lit buttons with an LED for every on/off switch, and recessed
      selectors.
    - Type: Barlow Condensed labels and Share Tech Mono readouts, both self-hosted through
      next/font. Dark is the default; the light theme is a brushed-alloy chassis.
  - **Domain displays:**
    - The Global EQ is a frequency-response graph, computed from the unit's bands with RBJ
      biquads. Each band has a node you drag, scroll, use the keys on or double-click to reset,
      and hardware controls sit under the graph.
    - Compressor, gate, delay, reverb and EQ blocks draw their behaviour on a small screen in their
      panel, and the expression pedal shows its heel-to-toe range.
    - The global settings' level sliders are now knobs.
  - A model with more than eight parameters shows its knobs in pages of eight. Beside the knobs, the
    block panel shows the block's screen, or its gear drawing and model. The model description is a
    quiet line under them.
  - **Global options are no longer a dialog.** They are the dock's Global & EQ tab, which the
    Global options button (Matribox) or ⚙ (Pocket Master) opens.
  - The Matribox's experimental notice is now an LED in the preset bar, with the full text in a
    tooltip.
  - Matribox knobs show a unit only where the manual states it (pitch in semitones, ring-mod
    Fine in Hz, Detune in cents, Time R in %); the rest are listed in the design doc.

### Changed

- The Pocket Master's preset file buttons (export/import) moved into the Library section.
- Matribox II Pro tone assistant: **it uses your own captures.** The first message lists the filled
  CLONE slots by name ("Clone 10": "OSX RECTIFIER"), and the assistant puts a capture in place of
  the built-in AMP model when its name matches the amp or drive the reference calls for (never a
  capture of other gear just because it is there), with a CAB after it only when the output needs
  one, and no boost before one already boosted ("TS", "808" in the name). The owner found his
  Rectifier capture far fuller and stronger than the built-in amp and cab.
- Matribox II Pro tone assistant: **"The assistant builds for:"** headphones, PA or interface (with
  cabinet), or an amp's FX return (no cabinet), kept per browser. Into a return the first message
  says so and the assistant puts no CAB or IR: the owner plays into his Marshall DSL40CR's return,
  where the built-in Green 4x12 on top of the real speaker made the tone dull, boomy and weak. For
  amps played cranked (Plexi, JCM800, AC30) it gets the drive from the amp gain and the boost, not
  from EQ cuts (its Van Halen tone had the EP booster at 10 and the amp at 48).

### Fixed

- Matribox expression pedal: choosing "Unused" for an entry now enables Apply and clears it
  on the unit. Before, Apply stayed greyed out, so a pedal assigned to a parameter (a drive's
  Gain, say) kept setting it from the pedal position every time the preset loaded.

## [1.2.2] - 2026-11-27

The tone assistant works with Claude models that think on their own (claude-fable-5-2), which
failed after their first tool call, and Claude answers cost much less: the system prompt, tools
and model list are sent with prompt caching, so each tool round trip reads them at a tenth of the
price.

### Fixed

- Tone assistant: **Claude models that think on their own (claude-fable-5-2 and the like) no longer
  fail after their first tool call** with "400 Invalid `signature` in `thinking` block". The
  assistant sends the long first prompt (with the model list) once and then swaps it for a short
  one, but a reply's signed thinking is bound to every message before it, so the swap broke it.
  Once a reply carries thinking, the first prompt now stays as it was sent.
- Tone assistant: **Claude answers cost much less.** The system prompt, the tools and the first prompt
  (with the model list, the bulk of every request) are sent with prompt caching, so each tool round
  trip after the first reads them at a tenth of the price instead of paying them again (the owner's
  "Ain't Talkin' 'bout Love" tone with claude-fable-5-2 cost about US$ 1.60 without it). The cost
  estimate counts cache writes at 1.25x and reads at 0.1x.

## [1.2.1] - 2026-11-26

The Matribox II Pro tone assistant now builds tones that need a CAB, an IR or the 5150 amp, and
a failed write no longer piles blocks up on the unit. A value write to a model whose parameter IDs
skip (every CAB and IR, the 5150, two delays and two FREQ blocks) used the widget ID where the unit
takes the parameter's order, so it timed out or moved the wrong knob, also from the editor's own
knobs in 1.2.0. Each chain is now planned from the unit's current preset and rolled back when a
write fails; the assistant stops after the same tool fails twice, shows an animated busy dial and
renders Markdown; and the patch-volume knob turned on the unit follows at once.

### Added

- Tone assistant: the "working" bubble now has a small amp-knob dial that turns while the assistant
  builds the tone, and shows the seconds elapsed after 3 s ("Working on it... 12 s" / "Montando... 12 s").
  With reduced motion the dial pulses gently instead of turning. The bubble is a `role="status"`
  region and the glyph is `aria-hidden`.

### Fixed

- Tone assistant: replies no longer show raw Markdown. A tiny parser (no HTML injection, no new
  dependency) renders bold, italic, inline code, bullet and numbered lists and line breaks as React
  elements; anything else, including HTML-looking text, stays plain text.
- The privacy note under the assistant only mentions Google's free-plan use of the conversation when
  a Gemini key is in play (or no key is set up yet), not with only an Anthropic or Groq key.
- Matribox II Pro: **a value write to a CAB, an IR, the Peavey 5150 amp or any model whose
  parameter IDs skip now reaches the right knob and is confirmed.** The owner's "Van Halen, Jump"
  tone failed every time (capture mb-46): the CAB's Low Cut (widget ID 5) was sent as is, but the
  unit takes a parameter's *order* in its model's list (Volume, Low Cut, High Cut = 0, 1, 2) and
  echoes the widget ID (stock FUN_000213CC / FUN_0002048C, as zxmarcos/waveod and matribox-studio
  reimplement them). Order 5 is past the CAB's three, so the unit echoed ID 0 and the write timed
  out; a CAB's Volume (ID 1) would even have moved its Low Cut. `mbSetParam` now takes the slot's
  model, sends the order, refuses an ID the model does not have, and the link checks the echo
  against the widget ID (web editor, assistant, Undo/Redo and the MCP server).
- Matribox II Pro: a write the unit answers for another parameter of the same block is refused at
  once with that said, not after 3 s; a write that fails names its block, model, parameter and
  value ("Block 3 (CAB …), Low Cut = 80: …") and logs the frame sent and the unit's last 10
  messages to the console. The timeout, rollback and loop-guard messages read in Portuguese too.
- Matribox II Pro: **a failed write no longer piles blocks up on the unit.** The owner's assistant
  run ("timbre do Slash em Sweet Child", Claude Haiku, then Sonnet on an empty preset) ended with
  12 blocks on the unit (the planned WAH, AMP, CAB, DLY, RVB three times over) while the editor
  showed none: a value write timed out after the unit had applied the adds, the editor kept its
  old chain, and each retried `build_tone` was planned from that stale chain and added everything
  again, until the unit refused a block for memory and switched every block off. Now a whole chain
  (assistant, Undo, Redo) is planned from the preset read from the unit just before; a value or
  switch the unit already holds is not written (fresh blocks need only the values the tone sets);
  and a failed write puts the unit back to the chain it had, reads it again and tells the
  assistant nothing was applied. A set param or on/off is confirmed by the echo of its slot and
  parameter with whatever value the unit kept (it snaps values to the step), and the link no
  longer sends its knob-flush read while a request waits for its answer.
- Matribox II Pro MCP: `matribox_build_tone` puts the old chain back when a write fails.
- Tone assistant: **the same tool failing twice in one message stops the message** and says which
  tool failed and why, instead of retrying until the step limit; the step limit now says what to
  do (ask for one thing at a time). Claude's dated model ids (`claude-haiku-4-5-20251001`) find
  their price, so the answer's cost shows; "Real usage" links the paid providers' pages too; and
  the privacy note names the providers that really get the text (Claude included) instead of
  "Groq or Google".
- Matribox II Pro: **the patch-volume knob (knob 3) turned on the unit now follows at once too.**
  The link let held knob notices out with a patch-volume read, but the firmware holds a notice
  while the same one (cmd and first word) repeats, so that read's answer could not push out a held
  volume notice, and volume notices did not start the flush at all. The link now sends the
  preset-tempo read instead (`mbReadPresetTempo`, flag 1, cmd 0x10, `04 00 05 01`: a pure read the
  firmware answers through its notice queue, waveod sub 0x01050004; not captured), for knob 1/2
  and knob 3 notices alike, with the same bound (every 50 ms, stopping after 10 quiet reads). Its
  answer is no notice, so it reaches nothing in the editor: no "edited" mark, no re-read. Against
  the firmware-queue simulation (a step every 20 ms for 1 s), knob 3's worst lag goes from 309 ms
  to 29 ms and its last step from 149 ms to 19 ms; knobs 1/2 are unchanged (29 ms, 19 ms).
  Not yet checked on the unit.

## [1.2.0] - 2026-11-26

The Matribox II Pro gets its tones made by AI end to end. NAM captures convert into the CLONE
slots the official editor's way and upload from the editor's new Clones panel (on the owner's
unit, our clone of a capture sounded the same as the official editor's), and the tone assistant
can now set footswitches, CTRL 1-4, the expression pedal and the quick knobs, keeps chains within
an estimated DSP budget, and starts the drum machine. The editor gains Global options (inputs,
AUX, global EQ, Global Tempo, MIDI, USB audio, clock), a drum machine panel, user IR and clone
renaming, follows knobs turned on the unit at once, and the desktop app serves the editor's tools
to an AI over a local MCP connection. Protocol facts and the clone fit come from, or were checked
against, zxmarcos/waveod and zxmarcos/matribox-studio (MIT; see THIRD_PARTY_NOTICES.md). Matribox
writes added in this release follow those sources and were not all captured on a unit yet.

### Added

- Matribox II Pro: **drum machine for practice.** A *Drum machine* panel plays or stops it and
  picks style and rhythm (the unit's 8 styles and 100 rhythms by name), tempo, following the preset
  tempo, and volume, read back from the unit and following what changes on it. The tone assistant
  gets `set_drums` ("play a rock beat at 100 BPM": rhythm, BPM and play in one call) and the MCP
  server `matribox_set_drums`. Core: `mbWriteDrum` (flag 1, cmd 0x11, subs 0x81..0x86; posted, as
  the unit leaves some unanswered, then the state read with cmd 0x13 and checked), `drumChange`
  notices, `MB_DRUM_GENRES` / `MB_DRUM_PATTERNS`. From waveod's firmware rebuild; not captured.
- Matribox II Pro: **more Global options**, the less used in folded groups: Auto CAB and Bank select;
  USB audio (recording and monitor levels, AUX IN to USB, recording L/R dry or processed); EXP 2
  jack (pedal, one or two footswitches) and the external footswitches' functions; MIDI output
  channels (off, Omni, 1..16), clock source and clock out (TRS, USB). Each is one echoed write
  (`mbSetGlobal`), layout from waveod; not captured. USB mode, language, display and standby are
  left out.
- Matribox II Pro: **rename a user IR** in the new *User IRs* panel (flag 2, cmd 0x14, unanswered,
  checked by reading the names back; `mbWriteIrName`), and `matribox_rename_ir` in the MCP server.
- Matribox II Pro: **NAM captures into the CLONE slots.** The editor's Clones panel lists the 10
  slots by name, takes a `.nam` (converted with `generateMatriboxClo` in a web worker, about 35 s,
  with progress and Cancel) or a ready `.clo`, plays it through a simulated CLONE block to refuse
  one that is silent, far too loud or broken, and writes it to the chosen slot only after a
  confirmation (an overwrite cannot be undone: the unit cannot send a capture back). The tone
  assistant's `upload_clone` (a link the person gave or a TONE3000 tone; also `search_tone3000` and
  `list_clones`) opens that panel filled in, and only the person's confirmation writes; the desktop
  app's AI connection offers it as `matribox_upload_clone`. The MCP server gets its own
  `matribox_upload_clone` (a file in `~/.pocket-master-editor/nams`, an https link or a TONE3000
  tone; confirm `CLONE<slot>`, an occupied slot only with `replace: true`; the conversion runs in a
  worker thread). Core: `mbUploadClone` (flag 1, cmd 0x18, 49 pages, status 1 checked, the rename
  flag 2 cmd 0x18 from waveod, names read back), `simulateClo` / `checkClo` / `cloProbe` (a port of
  waveod's bit-exact firmware CLONE block, 98 dB under its output on a random capture), and
  `generateMatriboxClo` reports progress. Experimental: no upload of ours is checked on the unit yet.
- Matribox II Pro: the AI tone assistant (web and the desktop AI connection) can make a tone
  live-ready. New tools `get_controls` and `set_controls` (footswitch toggling a block, footswitch
  function, CTRL 1-4 membership, expression-pedal entry with heel/toe %, quick knob on a parameter,
  BPM or the patch volume), every change checked before anything is sent (footswitch A..D, CTRL
  1..4, knob 1..3, entry 1..9, block and parameter names, min <= max). MCP: new
  `matribox_assign_ctrl`, `matribox_set_footswitch_function`, `matribox_assign_quick_knob`;
  `matribox_get_assignments` also lists footswitch functions, CTRL groups and quick knobs.
- Matribox II Pro editor: the footswitch panel is now **Footswitches and CTRL** (what each
  footswitch runs in stomp mode, and the blocks in CTRL 1-4), and a new **Quick knobs** panel.
- Core: `mbAssignments` decodes sections 2 (quick knobs), 3 (stomp-mode footswitch functions) and
  8 as CTRL 1-4; new writes `mbSetFootswitchFunction` (`01/02 00 03 01`), `mbAssignQuickKnob`
  (`01 00 02 01` target, `02 00 02 01` parameter), `mbFootswitchToggleWrites`,
  `mbAssignmentsText`, `MB_FS_FUNCTIONS`. Layouts and writes from zxmarcos/waveod's reimplemented
  firmware (MIT, see THIRD_PARTY_NOTICES.md); not captured from the official editor nor checked on
  the owner's unit yet. The simulated unit takes them.
- Matribox II Pro: **NAM -> clone (.clo) conversion the official editor's way** (core
  `generateMatriboxClo`, `packages/core/src/clo/startclone.ts`), a TypeScript port of waveod's
  reconstruction of the editor's `HTKPA::startClone` (github.com/zxmarcos/waveod, MIT, Marcos
  Medeiros; see NOTICE). The model runs once over the 70 s reference DI at the `.nam`'s own
  `sample_rate` (prewarmed on silence like NeuralAmpModelerCore), its output x 0.31 kept at
  16 bits; the saturator comes from the rising sine's peaks, IR 1 and IR 2 from the quiet-noise,
  loud-sweep and pink-noise passes of `iterAmpCoeff` and a last IR 2 correction over the music,
  both resampled to 44.1 kHz with our r8brain port. On `5 RECTIFIER.nam` against the official
  editor's own `.clo`: saturator gains within 0.4 % (were 35-93 % off), arrayB within 0.5 dB per
  1/3 octave from 40 Hz to 12.5 kHz (was up to 14.6 dB), arrayA's shape within 0.5 dB from 160 Hz
  to 4 kHz (was up to 22 dB) but its level still about 4 dB under the official's. About 35 s on
  an Apple-silicon Mac for that model (the model run is most of it; the fit about 2 s). Not yet
  heard on the owner's unit; the Pocket Master's converter is
  unchanged. `.nam` parsing now reads `sample_rate`, and a `.clo` can carry its own IIR 2.
- Matribox II Pro: **estimated DSP load** under the chain ("Estimated DSP load: 74%", a meter, a
  note from 85% and a warning past 100% or with more than 2 CAB/IR/CLONE blocks), after a
  12-block preset made the owner's unit show "System overloaded". The unit sends no load, so it is
  an estimate from the block types: measured stock costs for AMP, CAB/IR and CLONE and the
  1 ms chain budget from zxmarcos/matribox-studio and zxmarcos/waveod (MIT), our deliberately high
  guesses for the other modules (docs/matribox.md, "DSP load"). The tone assistant's `build_tone`
  and `edit_preset` and the MCP `matribox_build_tone`, `matribox_add_block` and
  `matribox_set_model` refuse a chain past the limit before sending anything, saying what to drop,
  and note when one is near it; the preset text the assistant reads carries the estimate. The
  unit's own overload notice (cmd 0x11 `00 07`: DSP or memory) is shown when it arrives. Core:
  `mbDspLoad`, `mbCheckDspLoad`, `parseMbNotice` `kind: 'overload'`; the simulated unit refuses a
  third CAB/IR/CLONE and, with `cpuOverload`, switches every block off past the estimate. Not yet
  checked on the owner's unit; THIRD_PARTY_NOTICES.md credits both projects.
- Matribox II Pro, Global options: Global Tempo can be switched and its BPM set (40..300); when
  the unit does not confirm the switch, the editor says to accept it on the unit's screen (the
  unit asks there first, and answers 0 while it has no BPM). All four global EQ band gains are
  writable (words 10, 14, 18, 22), MIDI Input Ch (TRS) is offered beside USB, and Brightness and
  the low and high cut frequencies are shown. Core: the general table gives `brightness`,
  `midiInTrs`, `midiInUsb`, `tempoOn`, `tempoBpm`; the EQ table gives `lowCut`, `lowShelf`,
  `bands`, `highShelf`, `highCut`; `parseMbNotice` decodes the cmd 0x13 drum machine state
  (`kind: 'drum'`, not shown). Protocol facts cross-checked against zxmarcos/waveod and
  zxmarcos/matribox-studio (MIT); the new writes are not captured from the official editor and not
  yet checked on the owner's unit.
- Matribox II Pro: **Global options** (the header, beside the preset file buttons; on a phone
  under ⋯). Decoded from the owner's captures of the official editor's global settings window
  (mb-30 … mb-39): Input Mode, Input Level, AUX Level, footswitch mode (Preset / Stomp), MIDI
  Input Ch (USB), MIDI In Source (USB Only and Mixed: TRS Only is not offered, it would stop the
  editor's tuner and tempo Control Changes), the global EQ's switch, level and band 2 gain, each
  one write the unit confirms (newest value only while a slider moves; on an error the settings
  are read again). Read on connect; Global Tempo is shown read-only (the unit asks for a
  confirmation on its own screen before enabling it). The tuner and tempo controls follow the
  unit's MIDI channel. Core: `globals.ts` (`mbReadGlobalState`, `mbSetGlobal`,
  `mbSetGlobalEqGain`, `mbSetGlobalEqLevel`, `mbWriteGlobalEqOn`, the table parsers), byte-exact
  with the captured host frames, and `MatriboxLink.ask` for answers that do not repeat the
  request; the simulated unit answers and follows the global reads and writes. Not yet checked on
  the owner's unit.
- Matribox II Pro: the editor follows more of what is done on the unit (captures mb-37, mb-42,
  mb-44): a global setting or the global tempo changed on the unit updates Global options, a
  model changed on the unit (the chain notice) reads the loaded preset again once per burst, and a
  save made on the unit updates the preset list and the header. The expression pedal's message
  (mb-43) carries no position and is still dropped, like every unknown kind.

- Desktop app: **AI connection** ("Conexão da IA"). The app serves the editor's tone tools as MCP
  over Streamable HTTP on `127.0.0.1` (port 47830, or a free one when that is taken, shown in the
  panel), so an AI client such as Claude Code drives the same live session as the window: one
  owner of the MIDI port, every AI change on screen at once, and the editor's Undo covers it.
  The tools are the tone assistant's (core `CHAT_TOOLS` for the Pocket Master under their stdio
  names, the Matribox assistant's with the `matribox_` prefix, plus `which_pedal`); with no pedal
  connected they answer with an error. Off by default; the switch persists in the app's user
  data and turning it off closes the server. A panel (desktop only, not on the web or the PWA)
  shows the endpoint, the masked token with Copy and Regenerate, the last request time and the
  `claude mcp add --transport http …` command. Security: loopback bind only, a 256-bit bearer
  token compared in constant time (401 without it), Host allowlist and refusal of any request
  with an Origin (DNS rebinding, CSRF), no CORS headers, a 1 MiB body cap and rate limiting, and
  the token is never logged. Saves need the typed `confirm` and then the person's Allow in a
  native approval dialog. Electron gets a sandboxed preload exposing only this bridge. Unit tests
  for the checks, an in-process integration test through the real MCP SDK client (401, Origin,
  success, Deny), web tests of the bridge and an e2e of the panel and of an AI edit undone in the
  editor. The stdio npm package is unchanged. README, README.pt-BR and SECURITY.md document it.

- Web: search metadata so the site can be found by people looking for a Sonicake Pocket Master or
  Matribox II Pro editor. The page now has a `title` ("OpenSonicX: Sonicake Pocket Master &
  Matribox II Pro editor"), a description naming both pedals, `keywords`, `applicationName`, a
  canonical URL, `robots` index/follow, Open Graph `siteName` and locale (`en_US`, alternate
  `pt_BR`), schema.org `SoftwareApplication` JSON-LD (free, MIT), and `robots.txt` and
  `sitemap.xml` generated by the static export from `SITE_URL` and the base path. The PWA
  manifest name and description mention both pedals. Shared strings live in `apps/web/lib/seo.ts`.
  No affiliation with Sonicake is claimed. The GitHub Pages site only picks this up at the next
  release tag.

- Matribox II Pro: `apps/mcp/scripts/mb-capture.ts`, an offline decoder for MIDI Monitor captures
  (`.mmon`, read with a small bplist00 reader; no MIDI port is opened). `decode` prints every
  message both ways (frame type, flag, cmd, length, data, and the `parseMbNotice` reading of the
  unit's notices), joining pages and unwrapping LZO1X with core's own code. `diff` compares the
  global tables (unit replies to cmd `11`, `13`, `16`) of each capture's last read-back with a
  base capture, byte by byte and as u32/float32 words, and lists the capture's host writes (a
  drag's stream collapsed to its first and last); with one file it compares that file's first
  and last read-backs. `notices` lists what the unit sent on its own (replies and echoes of a
  host message are left out). Documented in docs/matribox-captures.md for the mb-30 … mb-44
  session; unit tests on synthetic messages.

- Matribox II Pro: the editor follows what is done on the unit itself. Core `parseMbNotice`
  decodes the messages the unit sends on its own (another preset loaded, one block or every
  block's on/off, knob 1/2 parameter turns, knob 3 patch volume, the "preset edited" flag), from
  the owner's captures; `MatriboxLink.onNotice` hands them over, between requests too, after the
  link has taken its own answers (the preset-change notice has the select echo's bytes). The web
  editor re-reads the loaded preset once when the unit loads another (the unit says it twice) and
  shows block, knob and volume changes without a read. Docs: the global settings tables (cmd
  `11`, `13`, `16`) analysed as far as the captures allow (no parser or write: no capture changes
  a global), and a capture list to settle them.

- Matribox II Pro editor: a tone library, like the Pocket Master's. *Keep tone* reads the edit
  buffer from the unit and keeps it in this browser under a name (the loaded preset's by default)
  and notes; *Load* sends a kept tone's chain (models, on/off, values) to the loaded preset as one
  Undo step, through the editor's validated writes, and never writes a slot. Tones can be renamed
  and deleted, and the whole library exported to and imported from one JSON file
  (`matribox-library.json`; a file that is not one is refused). It has its own storage key,
  `pocket-master-editor.matriboxLibrary.v1`, with every storage access guarded; a tone of the
  same name is replaced. Loading needs the model catalog, which gives each model's parameters.
  The Matribox tone assistant keeps and loads tones through it (`list_saved_tones`,
  `load_saved_tone`, `keep_tone`, mirroring the Pocket Master's tools), and its first message
  lists the kept tones with the gear their models are based on. The list-in-localStorage code is
  now one small helper (`localList`) both libraries use; the Pocket Master's library keeps its
  key and behaviour.

- Matribox II Pro editor: drag a chain tile to a new place, as on the Pocket Master's strip. A
  drop is one move-block write to the unit, then the usual read-back; a blue line shows where the
  tile lands, the ADD tile neither drags nor takes a drop, and Undo covers the move like an arrow
  move. Touch screens keep the arrows (a swipe still scrolls the strip). The drag code is now
  one hook (`useTileDrag`) both pedals' strips use; the Pocket Master's behaves as before.

- Matribox II Pro editor (web and desktop): one preset as a file. *Export preset* reads the
  loaded preset from the unit (unsaved edits included) and downloads it as `<label> <name>.prst`,
  the format Sonicake's own app opens (`writeMatriboxPrst`). *Import preset…* takes a `.prst` (or
  the editor's / MCP server's backup of one slot, `.json`), shows its name and chain (models from
  the catalog when it is there), lets you choose the slot (the loaded one by default, 1A..60D)
  and asks for an explicit confirmation: the unit stores a whole-preset write at once. The slot
  is loaded and what it stores kept in the editor's Matribox backups first; then the preset is
  written whole and read back (sections 2, 3, 4, 5, 7, 9), and the slot stays loaded. A failure
  leaves the backup in the list. A file that is not a Matribox preset is refused, and a Pocket
  Master `.prst` (a different format) is named as such. Until now only the MCP server
  (`matribox_export_preset`, `matribox_import_preset`) handled single presets.

### Changed

- Matribox II Pro, core: `mbAssignFootswitch` is now `mbAssignCtrl` (same bytes): section 8 holds
  CTRL groups, which footswitches A-D run by default (FS A = CTRL 1). `MbAssignments.footswitches`
  now holds each switch's press/hold function; the slots are in `ctrl`.
  `matribox_assign_footswitch` goes through the CTRL the switch runs (a switch on another
  function is set to its own CTRL first). `mbExpressionWrites` refuses min above max.
- Matribox II Pro: the model catalog is built in, in the web app, the PWA, the desktop app and the
  MCP server; nothing has to be installed, picked or loaded. Core exports `MB_CATALOG`, built from
  `packages/core/src/matribox/models.json` (our clean functional map: module and model ids, our
  category, the real gear each model is based on without trademark signs, and per parameter its control
  name, id, range, step, default and the labels of a switch or list) and `model-text.json` (our
  own short model names and descriptions in English and Portuguese). `scripts/matribox-map.mjs`
  writes `models.json` from a local copy of the official editor's file (the gear as plain text on
  one line, without other makers' product names; none for the source's own algorithms) and
  refuses to emit its
  descriptions, parameter help, notes, legal notice block or display names; the schema is in the
  script and in docs/matribox.md. Each model shows our name with "Based on …" / "Baseado em …"
  next to it, and its description in the language of the UI (block panel, assistant); the model
  menus and *Add* keep the grouping by type, and a list parameter's selector shows its labels.
  The MCP `MatriboxSession` takes the catalog as an optional last argument (default
  `MB_CATALOG`) instead of a loader. Tests check the map has none of the forbidden fields, every
  model has our text with unique names carrying no brand or model token, and the e2e run on the
  built-in catalog in English and Portuguese with no file picker or `alg_data` text anywhere.
  NOTICE and the READMEs say that names of real gear belong to their owners and are used only
  to describe the sound.

- Matribox II Pro editor on a phone: Export preset, Import preset… and Read fold under a ⋯
  *More actions* button in the preset header, so Undo, Redo, Save… and the patch-volume knob
  stay on one row. Wider screens show the buttons as before. The import dialog now lives on
  `<body>`, so it opens from the folded menu too.

- The Matribox II Pro editor now looks like the Pocket Master's. The chain is a strip of pedal
  tiles (module drawing and colour, model, an LED that switches the block, arrows to move it, a
  last tile to add a block) that scrolls by touch, mouse wheel or its ‹ › buttons. One panel
  shows the selected block: the same two-column model menu (model, and the real gear it is
  based on from your catalog, grouped by module), an on/off switch, Remove, and each parameter
  as a knob, a switch (0..1) or a small selector (a few steps), with ranges other than 0..100
  under the knob. AMP blocks wear the Pocket Master's amp finishes, chosen from the model's
  `origin` in your catalog (Marshall, Fender tweed and blackface, Mesa/Boogie, Vox, Soldano,
  5150, ENGL/Diezel, boutique, Roland JC, bass amps; a plain plate otherwise). DRV is red and
  DYN light blue, as on the unit; the other modules follow the Pocket Master's colours. The
  preset header has the big label and name, the style tag, Undo, Redo, Save and Read, and the
  patch volume as a knob; the sidebar groups the 240 presets by bank and folds away on a
  phone. Footswitches A-D are cards of block chips, the expression entries are grouped as EXP 1
  mode A, mode B and EXP 2 in a folding panel, and the experimental notice is a one-line banner.
  Without the catalog the chain keeps its colours and a block shows its raw stored values. What
  is sent to the unit is unchanged.
- Matribox II Pro editor: a block's model menu lists only that block's module (a DRV block,
  only DRV models), grouped under the model types of your catalog (Overdrive, Fuzz, …) in the
  catalog's order, with no heading for a module of one type; IR and CLONE models show the name
  of the user IR or capture in their slot. The *Add* tile now asks in two steps: first the block
  type (each module with its drawing and colour), then that module's models grouped the same
  way; *Back* or Escape returns to the types. Without the catalog *Add* still lists the modules,
  and offers the models the chain already uses, by id.
- Model menus (both pedals): group headings are drawn in the secondary label colour, which
  meets WCAG AA contrast, and the open list takes keyboard focus in the tab order, as an
  accessibility checker expects of a scrolling region. Nothing else changes in the Pocket
  Master's menus.
- Internal: the Matribox II Pro request/answer link (IR upload included), the simulated unit the
  tests run against and the catalog name/range checks now live once in `packages/core`; the MCP
  server and the web editor import them instead of keeping their own copies. No behaviour change.
- Matribox II Pro editor: the chain no longer scrolls sideways. Its tiles, a little smaller (still
  the drawing, the module, the model and the on/off bar), wrap into rows that each read left to
  right, and a cable drawn behind them runs through every row and bends from the end of one row
  down and back to the start of the next, as on a Helix. A full chain (12 blocks and the *Add*
  tile) fits on two rows on a desktop and wraps onto more rows on a phone, with *Add* always last
  and on screen. Selection, drag (one move per drop, with Undo), the arrows, the two-step add
  menu and the phone sheets work as before; on a phone a swipe over the chain now scrolls the
  page. The Pocket Master's strip is unchanged.
- Dependencies: Biome 2.6.6 → 2.6.8 and Turbo 2.11.10 → 2.11.13 (#213), and
  `docker/setup-buildx-action` v3 → v4 in the CI and release workflows (#212).
- Matribox II Pro: the real gear behind 13 models was checked against the vendor's own model lists
  (Sonicake Matribox II Pro manual V1.2.2). Corrected: the blue-channel amp is a Bogner XTC (not
  Ecstasy), the Supro 2x12 is the 1624T, the US 2x12 is the Piggyback Bassman, the Lonestar spelling,
  and the Hiwatt 4x12 is the SE4123. The acoustic "Square Dread" had no stated brand, so its guessed
  attribution was removed.

### Removed

- Matribox II Pro: every way to load or choose the catalog file: the web app's *Choose
  alg_data.json* / *Replace* / *Forget* panel and line (`MatriboxCatalog.tsx`,
  `lib/matriboxCatalog.ts`, its IndexedDB store, which is cleared once), the "catalog required"
  states of the add menu, the block panel, the assistant and the tone library, and their
  messages; the desktop app's `app://editor/matribox-catalog.json` route
  (`apps/desktop/src/matribox-catalog.ts`); the MCP server's lookup of the official app's install
  and the `MATRIBOX_CATALOG` variable (`apps/mcp/src/matribox-catalog.ts`); and core's
  `parseMbCatalog`.

### Documentation

- README, README.pt-BR and `docs/matribox.md`: the Matribox II Pro editor's current look and
  features (snake chain, drag to reorder, ⋯ menu on a phone, following the unit, tone library),
  with what is checked on the owner's unit and what is not yet. README media is unchanged: the
  media script covers the Pocket Master only.

- `docs/matribox.md`: how the official editor converts a NAM capture into a Matribox CLONE
  `.clo`. Calling the installed editor's converter rebuilds the captured upload byte for byte.
  Its reference DI is the same as ours, and its fit is a different, single-level algorithm.
  The doc also covers why no `matribox_load_capture` ships yet and what would unblock it.

### Fixed

- Matribox II Pro: the estimated DSP load no longer reads past 100 %: a chain over the budget
  says "over the limit", and its bar is drawn (full and red) instead of a `<meter>` that showed
  empty in the dark theme.
- Matribox II Pro: **a knob turned on the unit now follows in the editor at once.** The unit's
  firmware holds back a repeated knob notice (the newest kept) until 150 ms pass without one or 10
  are held (stock FUN_0003568C, as zxmarcos/waveod reimplements it; capture mb-42 got a gain knob
  0.4 s and 3..4 steps apart), but sends the held one first when it has any other notice to send.
  While knob notices come, the link (`matriboxLink`, when a notice handler is set: the web editor) now sends the patch-volume read
  (`mbReadPatchVolume`, `03 00 05 01`, answered through that same queue) every 50 ms and stops after
  10 reads that bring none: about 20 small frames a second, only while a knob turns. Against a
  simulation of the firmware's queue (a knob step every 20 ms for 1 s) the worst lag goes from
  309 ms to 29 ms and the last step from 149 ms to 19 ms; the web editor shows a knob notice
  within 2 frames, without a preset read, and the read's answer (the same volume) does not mark the
  preset edited. Not yet checked on the unit: if the stock firmware does not answer that read, the
  follow stays as before.
- Matribox II Pro, Global options: footswitch mode was read inverted (byte 35 is 0 Stomp,
  1 Preset); the MIDI channel the editor wrote (`00 61`) and read (byte 36) is the TRS input, not
  USB: USB is `01 61`, byte 38, and the tuner and tempo Control Changes now follow it; the EQ words
  3..6 and 23..26 are the low and high shelves, not the cuts (the cuts are words 0..2 and 27..29).
  Switching the global EQ to the state it is in no longer waits for an answer the unit never sends.
- Matribox II Pro model names and texts: the cabinets, EQs, delays, reverbs and pitch/filter
  models no longer show numbered placeholders ("4x12 #25", "EQ-A", "DLY-T", "VERB-1",
  "SIMPLE-1"), and three reverbs whose names had slipped one place (Church, Plate, Spring) now
  carry their own. Every cabinet has a meaningful name (e.g. "Tweed 1x12", "Brit Lead 4x12",
  "Fridge 8x10"), the EQs are named by purpose ("Guitar Mid EQ", "Bass Wide EQ"), and the
  descriptions say the character, the best use and the actual controls (bands and ranges, Low
  Cut/High Cut on cabinets). The remaining numbered names in DYN, DRV and MOD (GATE-1, DIST-1,
  CHOR-1, TREM-2…) were renamed too. `model-text.json` gains an optional `gear` field, the real
  gear in plain text, which the model menus' right column and "Based on" show in place of the
  source's origin; 43 models have one. The generator (`scripts/matribox-map.mjs`) prefers that
  field and no longer lets an IR file name (the "IR Cab: 39" kind), an original, another maker's
  product name or non-Latin text through as gear; `models.json` regenerated. New core tests:
  no gear is an original, an IR file, another maker's product or a bare number, and no model
  name is a numbered placeholder.
- Matribox block panels: the knobs of a row no longer sit at different heights. Knobs showing a
  range caption ("0 … 500") were taller than the ones without, and the row's `align-items:
  flex-end` pushed the shorter ones (and the switches and selectors, e.g. DYN Threshold/Ratio,
  RVB Trail) down. A panel with range captions now gives every control the same four rows (value,
  64 px dial area, label, caption) and top-aligns them, with a switch or selector centred on the
  dial row, so dials and labels share one line per wrapped row, on desktop and phone. The caption
  also got its own small style. The Pocket Master panels, which have no captions, are unchanged.
  New e2e `matribox-knob-align.spec.ts`.
- Web e2e under parallel load: the axe and pixel-contrast tests (`a11y.spec.ts`) timed out at 30 s
  when many workers shared the CPU, and passed alone. Cause: `e2e/contrast.ts` shipped every pixel
  of every screenshot to the page as a JS array of arrays and sorted it there, and added a new
  `<style>` tag per element measured, so each contrast pass was CPU and GC heavy and slowed axe
  too. It now reads the typed pixel buffer, sorts a `Float64Array`, and adds the style once per
  page; the a11y specs also run with `test.slow()` (3x timeout), since axe is CPU-bound. CI
  behaviour is unchanged. The `phone › portrait` screenshot case in `matribox-screens.spec.ts`
  waits for the Read button with `includeHidden`, as it lives in the folded More menu on phones.
- Pocket Master editor, keyboard: the file-import buttons (*Import preset*, *Import a backup*, the
  NAM and WAV loaders) are a transparent input over a button, so Tab reached them with no visible
  focus. The button now shows the focus ring (`:focus-within`); the input and its tests are
  unchanged, and Enter and Space still open the picker.
- Pocket Master editor, light theme: an off block's knob labels and values were below WCAG AA
  because the whole parameter row sat at 55% opacity (axe flagged an off RVB block). Now only the
  dials and switches dim and the values turn grey, as on the Matribox; the text keeps AA. The
  a11y e2e checks an off AMP and an off RVB block in both themes.
- The Matribox editor no longer logs a refused import file as an error in the browser console: a
  wrong file is the person's mistake and the dialog already says so (it also showed in the e2e log).
- Matribox editor, keyboard: *Import preset…* (in the header and in the phone's folded ⋯ menu),
  *Restore all…* and the catalog's *Choose alg_data.json* were a `<label>` around a hidden file
  input, which Tab skipped. They are buttons now (`FileButton`) that open the file picker with
  Enter or Space. The Pocket Master's import was already reachable (its input is overlaid, not
  hidden) and is unchanged; an e2e test now checks it.
- Matribox editor, light theme: an off block's knob labels read at 2.34:1 (the whole parameter row
  was at 55% opacity). The dials and switches still dim, the values turn grey, and the text keeps
  WCAG AA (4.5:1). The axe check now runs on an off block in both themes.
- Matribox editor at 721–900px: the patch-volume knob no longer drops onto a row of its own when
  the buttons are long (Portuguese at 721px): the buttons wrap among themselves beside the knob.
- Matribox add menu: back from the models ("Back to block types" or Escape), the type chosen
  before is highlighted and the list focused, instead of starting over at the top.
- Matribox add menu on a desktop: it hangs under the ADD tile wherever the chain's last row ends,
  moved left only as far as it takes to stay on screen, instead of at the chain area's right edge.
  Phones keep the bottom sheet.

## [1.1.0] - 2026-11-24

The Matribox II Pro grows from "opens and edits" to a full second pedal, all of it run on the
owner's unit: whole presets in one write (import, export, restore), backup and restore of all
240 presets in one file, user IR upload, patch volume, footswitch and expression-pedal
assignments, the tuner, tempo, looper and drum machine over MIDI CC, and a tone assistant with
undo/redo in the editor. The web editor installs as an app and works offline (PWA), NAM
captures convert 2.5x faster, and the code is now linted and formatted by Biome and built
through Turborepo. Matribox writes stay experimental (one unit so far); loading captures (NAM)
on the Matribox is not available yet.

### Added

- Matribox II Pro `matribox_load_ir` (experimental, checked on the owner's unit): loads a
  WAV (44.1 or 48 kHz) from `~/.pocket-master-editor/irs` into user IR slot 1..20, as the official
  editor does. `confirm` repeats `IR<slot>`; a slot whose name is not the default `User IR n` is
  only overwritten with `replace: true` (the unit cannot send an IR back). It waits for the unit's
  flag-3 acknowledgement and reads the slot names back. The upload's checksum is decoded (byte sum
  of slot, zero, name field and the first 1366 converted samples) from two more captures of WAVs
  made for it; core gains `mbIrUploadData` and `mbIrUpload`, which rebuild the real IR's captured
  upload frame for frame and the other two byte for byte. The simulated unit acknowledges uploads.
- Matribox II Pro backup all / restore all, as one file (format `opensonicx-matribox-backup`,
  version 1, documented in docs/preset-file-format.md): all 240 presets (1A..60D), each read with
  its slot loaded, then the loaded preset loaded again; restore checks the whole file first, writes
  each preset whole into its slot (read back), stops at the first failure saying which slots were
  written, and loads the original preset again. By default all 240 presets are backed up first so a
  restore can be undone. MCP: new tools `matribox_backup_all_presets` (file in
  `~/.pocket-master-editor/backups`) and `matribox_restore_all_presets` (`confirm: "ALL"`,
  `backup` optional); the tool contract only gains entries. Editor (web and desktop): an "All
  presets" section with *Back up all presets* (asks first over unsaved edits, downloads the file)
  and *Restore all…* (file upload, explicit confirmation, backup-first box on by default,
  progress). Core: `mbBackupAllPresets`, `mbRestoreAllPresets`, `parseMbBackupAll`, `mbReadSlot`,
  `mbStoreSlot`, `mbReadLoadedIndex`; core's `matriboxLink` gains `writePreset`.

- The web editor is an installable app (PWA) that works offline: a web app manifest (name,
  icons, maskable icon, dark theme colors, standalone window, scoped to the GitHub Pages base
  path) and a small hand-written service worker that precaches the whole static export (pages,
  JS/CSS chunks, fonts, the NAM conversion worker, images) in one cache per release, named after
  the version and a digest of the files. A new release installs in the background and takes over
  only when you click *Reload* on the "new version" prompt, or on the next launch, never in the
  middle of an edit. Requests to other sites (AI providers, TONE3000) and your own data are never
  cached. The desktop app and `next dev` register no service worker.
- Matribox II Pro whole presets (experimental, checked on the owner's unit): the official
  editor's whole-preset write, decoded from a new capture of it importing a `.prst` (mb-20): one
  flag-2, cmd `10` message holding the u32 index and the 1207-byte body with the `.prst` section
  tags, paged at 183 bytes, answered with cmd `17`. Core gains `mbWritePreset`, `mbPresetBody`,
  host paging (`buildMbFrames`, `MB_HOST_PAGE_SIZE`) and `writeMatriboxPrst` (the inverse of
  `parseMatriboxPrst`: literal-only LZO1X, JSON byte array, base64). New MCP tools:
  `matribox_export_preset` (the loaded preset or a slot to a `.prst` in
  `~/.pocket-master-editor/presets/matribox`), `matribox_import_preset` (a `.prst` loaded into the
  loaded preset, optionally saved with confirm) and `matribox_restore_backup` (a
  `matribox_save_preset` backup loaded and saved back to its slot, with confirm). The write carries
  everything: chain, parameters, knob, expression-pedal and footswitch assignments, volume and
  tempo. Whether it also stores the slot is not known yet, so the loaded preset is backed up first
  and only a save stores. Paths stay inside their folders. The Pocket Master's
  `list_preset_files` skips the Matribox folder. The tool contract only gains entries.
- Matribox II Pro groundwork for loading user IRs (used by `matribox_load_ir`, above): the WAV ->
  IR conversion the official editor does (first channel, r8brain 1.6 resampling to 44.1 kHz,
  JUCE's 24-bit rounding, 1024 samples) reproduced sample for sample against a captured upload
  (`mbIrSamplesFromWav`, 44.1 and 48 kHz WAVs), and the IR upload's paged frames,
  rebuilt frame for frame with `buildMbFrames`. The capture (clone) upload format is
  documented, but the official NAM conversion differs from ours. Findings in docs/matribox.md.
- Matribox II Pro live controls (experimental, checked on the owner's unit), decoded from
  new captures of the official editor (mb-01 patch volume, mb-09 footswitch A, mb-04 expression
  pedal): core builders `mbSetPatchVolume` (`03 00 05 01` + u32), `mbAssignFootswitch`
  (`01 00 08 01` + switch + slot + 1/0), `mbAssignExpression` (`02 00 07 01` + entry + slot +
  param + 0 + f32 min + f32 max) and `mbSetExpressionMin`/`Max` (`03`/`04 00 07 01`), each
  byte-exact with the captured host frames; `mbAssignments` reads volume, tempo, footswitch rows
  and expression entries from a preset. The manual's MIDI Control Change table is restated in
  core (`MB_CC`, `mbControlChange`, `mbBpmControlChanges`) and the links gain `control()` (one
  CC, no answer expected). New MCP tools: `matribox_get_assignments`, `matribox_set_volume`,
  `matribox_assign_footswitch`, `matribox_assign_expression`, `matribox_set_expression_range`
  (assignments are read back after the write), `matribox_tuner`, `matribox_tap_tempo`,
  `matribox_set_bpm`, `matribox_looper`, `matribox_drum`, `matribox_ctrl`,
  `matribox_quick_knob`. The Matribox editor gains a patch volume slider, a footswitch grid, the
  expression entries and a tuner / tap tempo / BPM row, in English and Portuguese. The tool
  contract only gains entries.

### Changed

- Matribox II Pro: saving the loaded preset to **another** slot (`matribox_save_preset`, the
  editor's Save dialog) now loads that slot to back it up, writes the loaded preset (unsaved edits
  included) into it with the whole-preset write and saves only to rename it: **the target slot
  stays loaded** afterwards. Exporting a slot that is not loaded (`matribox_export_preset` with
  `preset`) loads it to read it and then loads the original preset again, so unsaved edits of the
  loaded preset are lost. Saving over the loaded slot is unchanged; its backup is the preset as
  loaded, marked `source: "edit-buffer"` in the backup record (`"slot"` otherwise).
- README for 1.0: both pedals in the introduction, the Matribox II Pro MCP write tools, Android
  checked, and a Portuguese version ([README.pt-BR.md](README.pt-BR.md)) linked from the top of each.
- Builds and tests run through Turborepo (`turbo`, local cache only): `npm test`,
  `npm run typecheck` and `npm run build` skip workspaces whose inputs did not change, locally
  and in CI (the cache is kept between CI runs with `actions/cache`). Releases always rebuild
  everything. See CONTRIBUTING.md.
- The code is linted and formatted by [Biome](https://biomejs.dev) (pinned, configured in
  `biome.jsonc`): `npm run lint` checks lint rules and formatting and runs in CI, `npm run format`
  rewrites files. The format matches how the code was already written (single quotes, semicolons,
  2 spaces, lines up to 200 columns); the one-time format pass is listed in
  `.git-blame-ignore-revs`. Lint fixes are unused imports and variables and equivalent rewrites
  (`type="button"` on buttons outside forms, `Math.PI`, template literals); no behaviour changes.
  See CONTRIBUTING.md.
- NAM capture -> captured-profile conversion is about 2.5x faster and uses half the memory
  (a real 23-layer capture: 57 s -> 22 s end to end on an M-series Mac, peak RAM 3.7 GB ->
  1.9 GB). The WaveNet pass now runs in cache-sized time blocks with 4-wide channel sums
  instead of streaming 12.8 MB rows per multiply-add, and the FFT hoists its twiddles. Every
  sum keeps the reference order, so the output is bit-identical to before (parity with
  SonicMaster unchanged). WebAssembly was measured out: on top of this it would gain about
  1.5x end to end, short of the 2x that would justify a second toolchain.
  `node packages/core/scripts/bench-clo.ts [capture.nam]` times each stage.

### Fixed

- The desktop app builds on Windows again: the script that writes the offline service worker
  (`apps/web/scripts/build-sw.ts`, added with the PWA) took file paths from `URL.pathname`, which
  on Windows is `/D:/...` and resolved to `D:\D:\...`; it now uses `fileURLToPath`. No released
  version was affected.
- Matribox II Pro expression pedal: the assignment's fields are group (EXP 1 A / B, EXP 2), position,
  slot and parameter, and the unit ignores the range sent with it (owner's unit). Assigning to any
  entry other than the first, or to a block outside slot 0, was refused before; now the editor and
  the MCP server assign with the full range and then set min and max, as the official editor does.
- Matribox II Pro: a preset read by index returns the loaded preset's edit buffer whenever that
  index is not loaded (confirmed on the owner's unit: an export of 58D gave the loaded 3B, the
  backup before saving to 59D held the loaded 60D). Every read of a slot that may not be loaded
  now selects it first, as the official editor does: the backup before a save to another slot,
  the export of a slot, and the backup before an import or restore (MCP and editor). Backups made
  before this fix of a slot other than the loaded one hold the loaded preset, not that slot. The
  simulated units model the bug.
- Matribox editor: the Save dialog no longer resets itself when the save loads another slot.
- Matribox II Pro: `matribox_import_preset` and `matribox_restore_backup` treat the whole-preset
  write as what it is on the unit, a write that stores the slot (owner's capture): both need the slot
  and `confirm`, back that slot up and load it before the write. Before, import without a slot
  wrote the loaded preset's slot without asking.
- A refused MIDI permission is no longer logged as an error in the browser console: it is the
  person's choice and the page already explains it (it also showed up in the e2e logs).
- Matribox II Pro host checksum: it covers the data nibbles only, not the length and offset bytes
  (the same on every single-page frame captured so far; a paged write shows the difference).

## [1.0.0] - 2026-11-24

First stable release, now **OpenSonicX**. The Pocket Master editor is validated end to end on
the owner's pedal, on desktop and on an Android tablet (USB and Bluetooth). The Sonicake
Matribox II Pro arrives as the second pedal, experimental: the MCP server reads and edits it
(every write checked on the owner's unit) and the web and desktop editors open it. The editor
connects by itself when the page opens or the pedal is plugged in, and the desktop app is
renamed OpenSonicX (it updates in place and keeps its data). The MCP tool contract is frozen
for 1.x.

### Added

- Groundwork for a second device, the Sonicake Matribox II Pro (no UI or MCP tools yet): the
  core builds and parses its SysEx frames (checksum, nibbles, paged replies), and the model
  catalog is read from the user's own install of Sonicake's official editor, never shipped here
  (`MATRIBOX_CATALOG` points to it elsewhere). See [docs/matribox.md](docs/matribox.md).
- Matribox II Pro: our own LZO1X decompressor (bounds-checked, output capped, verified against
  liblzo2), message unwrapping (every message is an 8-byte header plus an LZO1X stream), the read
  requests the official editor sends, and parsers for the preset names (240, with style tags), the
  20 user IR names and the 10 capture names.
- Matribox II Pro presets: `parseMbPreset` decodes a preset read from the unit (1211 bytes) or a
  `.prst` body (1207 bytes; `parseMatriboxPrst` reads the file) into name, style and the chain in
  signal order (slot, module, model, on/off, parameter values), keeping every section raw for a
  later writer; `resolveMbPreset` names models, the gear they are based on and parameters from the
  catalog, reading only the selected model's parameters. Read builders for the loaded preset
  (`mbReadCurrentPresetNumber`, `mbReadPreset`) match the official editor's requests byte for byte.
- MCP server: works with whichever supported pedal is plugged in, told apart by MIDI port name.
  New read-only tools: `which_pedal`, and for the Matribox II Pro `matribox_list_presets`,
  `matribox_get_preset`, `matribox_list_models` (the catalog with each model's real gear),
  `matribox_list_irs` and `matribox_list_captures`. Nothing is written to the Matribox yet. The
  Pocket Master tools are unchanged; the tool contract only gains entries.
- Matribox II Pro writes (experimental): core builders for every write the official editor sends
  (`mbSetParam`, `mbSetBlockOn`, `mbSelectPreset`, the chain edits `mbAddBlock`, `mbMoveBlock`,
  `mbRemoveBlock` and `mbChangeModel`, and `mbSavePreset`), checked byte for byte against our
  captures, and `parseMbPresetLabel`. New MCP tools: `matribox_set_param` (by parameter name,
  within the catalog's range), `matribox_set_module_on`, `matribox_select_preset`,
  `matribox_set_model`, `matribox_build_tone` (a whole chain of models and parameters in one call)
  and `matribox_save_preset` (confirm with the slot label; the slot is backed up to
  `~/.pocket-master-editor/backups` first). Each write waits for the unit's answer (its echo, or
  its chain notice after a chain edit; a save, which the unit does not answer, is checked by
  reading the slot back), and every write tool says its result is experimental.
  `matribox_add_block`, `matribox_remove_block` and `matribox_move_block` edit one block of the
  chain. Every write works on the owner's unit; change model names the block's storage slot, not
  its chain position (a block whose slot and position differed got the wrong block changed). `lzo1xLiterals` now encodes runs of any length.
- Matribox II Pro in the web editor and the desktop app (experimental): Connect tells the pedals
  apart by their MIDI port name and shows the Matribox's own editor; the Pocket Master's editor is
  unchanged (it stays first when both are plugged in). The Matribox editor lists the 240 presets
  (1A..60D) and loads one (asking first over live edits), shows the loaded preset's chain in signal
  order with each model and the gear it is based on, and edits it live: block on/off, parameters
  within the catalog's range, change model (picker grouped by module), add, move and remove
  blocks. Save to a slot asks for an explicit confirmation, keeps a backup of the slot in the
  browser first (downloadable, the MCP server's format) and checks the save by reading the slot
  back. The model catalog is the owner's own `alg_data.json`: picked once in the browser and kept
  there (IndexedDB), read from the official app's install (or `MATRIBOX_CATALOG`) by the desktop
  app; never bundled or fetched. Without it, presets and chains still show by module number and
  model id. Core gains `matriboxLink` (the request/answer rules over any MIDI port) and
  `pedalOfPort`; tests run against a simulated unit with an invented catalog.
- Matribox II Pro docs: an "Unknown sections" part in docs/matribox.md (the knob, expression pedal
  and footswitch assignment tables, patch volume, the unit's own messages, each with evidence and
  confidence) and docs/matribox-captures.md, the list of short captures that would settle the rest.
- Matribox II Pro editor: the tone assistant, with the same panel and keys as the Pocket Master's
  (your own free Groq or Gemini key, or a paid provider, called straight from the browser). The
  model gets the loaded preset and your catalog (each module's models with the real gear they are
  based on; parameter ranges in full for paid providers, through `list_models` on free plans),
  and answers with a whole chain (`build_tone`) or small edits (`edit_preset`); both are checked
  against the catalog, sent through the editor's validated writes and shown under "What changed".
  Saving only opens the editor's Save dialog, filled in, for you to confirm. Without the catalog
  the assistant says why it is off. The assistant code now runs over a pedal-neutral `ToneAgent`
  (web `lib/assistant.ts`); the Pocket Master's is unchanged.
- Matribox II Pro editor: Undo and Redo (buttons, ⌘Z / Ctrl+Z, ⇧⌘Z / Ctrl+Y) for live edits:
  parameters (a knob drag is one step), on/off, model changes, add, move, remove, and each
  assistant answer as one step. A step is sent as the writes that turn the unit's chain into the
  one kept (values and switches alone, one chain edit, or a rebuild from the first differing
  block), with the same validated builders. Values of a model the catalog does not know are not
  restored.

### Changed

- The desktop app is now **OpenSonicX** (was *Pocket Master Editor*): app name, installers
  (`OpenSonicX-<version>-…`), the Linux executable and the update message. The app id is unchanged,
  so installed copies update in place, and the data folder keeps its old name, so backups, keys and
  settings stay. Browser storage keys, `~/.pocket-master-editor` and the Docker image keep their
  names. The update check in CI accepts both names.
- Web and desktop editor: no Connect or Disconnect button any more. On load the page asks for MIDI
  (silently when it was allowed before; the browser asks the first time), finds the plugged-in
  pedal by its USB MIDI port name and loads it: presets, chain, functions. Plugged in later, it is
  opened then; unplugged, the page waits calmly ("Plug in your pedal"); plugged back in, also after
  a power cycle, it is opened again with fresh ports, without a reload. With both pedals plugged
  in, the Pocket Master is opened first; a connection that is up is kept when the other pedal is
  plugged in, and the editor moves to the other pedal when the open one is unplugged. When the
  browser refuses MIDI (or wants a click first), one *Allow MIDI access* button asks again; Bluetooth
  keeps its button (the browser needs the click). After a factory reset the pedal is opened again
  once it reboots.
- Toolbar: the Input and Output port pickers are gone; a status chip names the connected pedal
  and how ("Pocket Master · USB", "Pocket Master · Bluetooth"), or says it is waiting for one.
  The header reads "OpenSonicX" plus the connected pedal, and so does the window title.
- Desktop app: MIDI with SysEx is granted to the editor's own page only, checked by scheme and
  host (the old prefix check also matched look-alike hosts), so it opens the pedal without a prompt.
- Core: the "could not send" error no longer says to click Connect.

### Fixed

- Android tablets and phones: a swipe over the signal chain scrolls it to the blocks off screen
  (FX, delay, reverb). On touch the blocks were draggable, so the swipe started a drag instead;
  there they now move with the arrows only (#92).
- The signal chain scrolls with a mouse too: ‹ › buttons at its ends while blocks are hidden,
  the mouse wheel scrolls it sideways (the page scrolls again once the chain reaches its end), a
  scrollbar big enough to grab, and dragging over the blocks no longer selects their names.

## [0.17.1] - 2026-11-23

Polish before 1.0: the README states every feature, no stray "No file chosen" tip, and the MCP
server's `delete_slot` confirms like every other tool that writes.

### Changed

- MCP server: `delete_slot` is confirmed with the slot's label (`"IR3"`, `"PROFILE2"`), like
  `load_ir` and `load_nam`, instead of the name the slot holds; every tool that writes now asks
  for the label of what it writes. `copy_preset` and `delete_slot` describe their `confirm`.

### Fixed

- Chrome no longer shows a "No file chosen" tip over the dialog a file picker opens (Import
  preset, Backups, captures and IRs).

### Documentation

- README: every feature in the editor is listed (undo/redo, copy, tuner, backups of all
  presets, `.prst` import, the preset library, paid AI keys), and the firmware line says the
  editor reads the version from the pedal (it has since 0.14).

## [0.17.0] - 2026-11-23

Import presets exported by Sonicake's own app (`.prst`), and the MCP server catches up with
the editor: copy, tuner, delete IR/profile and back up all presets.

### Added

- MCP server: `copy_preset` (backs the destination up first), `set_tuner`, `delete_slot`
  (a user IR or captured profile, confirmed by the name it holds) and `backup_all_presets`,
  so the assistant in Claude Desktop can do what the editor does.
- Import `.prst` preset files, the ones Sonicake's own app exports: Import preset (and Import in
  Backups) takes them next to our `.json` files, with the same "what changes" check before
  loading, and the MCP server's `list_preset_files` and `import_preset` read them from the
  presets folder. A name the pedal cannot store (longer than 10 characters, or not plain ASCII)
  comes in empty; the sound is kept.

### Fixed

- MCP server: `import_preset` is timed under its own name (it was logged as `export_preset`).
- Tone assistant: a short per-minute limit is waited out for exactly the time the provider
  states (the clock was read twice and could wait 1 ms less).
- Saving to a slot other than the loaded one no longer jumps the Save dialog back to its form:
  it shows "Saved", and a save the tone assistant proposed finishes its answer instead of
  staying on "Working on it…".
- Tone assistant: when it saves the tone to another slot, "What changed" still lists the changes.

## [0.16.1] - 2026-11-22

Editing is always live once the pedal is connected: no switch to turn on first.

### Removed

- The *Live edit* switch. Editing is always live once the pedal is connected: every change goes
  to the pedal's edit buffer at once, Undo, Redo and Revert are always there, and nothing is
  saved to a slot until Save. With it off the editor could only look; reading, saving, copy,
  backups and slots never needed it, and the owner had to turn it on every time. The tone
  assistant no longer asks to turn it on.

## [0.16.0] - 2026-11-22

**Delete, and keys on shared computers.** Captured profiles, user IRs and backups can be
deleted, each after a confirmation; deleting a capture or IR was checked on the owner's pedal.
The tone assistant can keep your AI keys for this browser session only, and forget them all at
once.

### Added

- Delete buttons for captured profiles, user IRs and backups, each behind a confirmation.
  Deleting a capture or IR sends the official tool's clear command (11 27 / 11 23, ported from
  SonicMaster and checked byte for byte against its capture of the official tool), then checks
  the pedal reports the slot empty. Checked on the owner's V1.3.3 unit: deleting, then loading
  new captures and IRs without a power cycle saved them, and they survived one. (SonicMaster saw
  the pedal refuse writes after a clear until a power cycle; the dialog says what to do if that
  ever happens.) Deleting a backup removes it from this browser, with *Download file* offered
  first.
- Tone assistant → Keys: *Remember keys on this device* (on by default) and *Forget all keys*.
  Keys were, and are, kept only in this browser and sent only to their provider; nobody who opens
  the site elsewhere sees them. On a shared computer, turning Remember off keeps them for this
  browser session only (sessionStorage), and Forget all keys removes every key at once. The "i"
  beside it explains this.

## [0.15.1] - 2026-11-22

Backups, clearer: each backup is a card with its actions in sight, importing one says what it
holds and highlights it, restoring takes no extra backup, and Restore all shows one progress
bar with its percentage.

### Changed

- Restoring in the editor (one preset or all) no longer backs up what it overwrites first
  (owner's request: a restore is a deliberate choice, confirmed in its dialog). The MCP
  server's restore, run by an assistant, still backs up first.
- Each backup in the Backups panel is a card with *Restore all* (or *Restore to Pxx*) and
  *Download file* in sight; *Show the 50 presets* opens its list to restore one preset. The
  backup list was easy to miss behind a click on its title.

### Fixed

- Restore all: one progress bar to the last restored preset, with its percentage, and a note
  to keep the pedal connected and the window open.
- Backups → *Import file*: importing a backup now says what it holds ("All user presets, 50
  slots, date") and opens it in the list, ready to restore one slot or all. Importing a file
  that was already in the list (the backup just made) used to change nothing on screen.

## [0.15.0] - 2026-11-22

**Your own paid AI, copy and the tuner.** The tone assistant now also takes paid keys:
OpenRouter, Claude, OpenAI, Gemini, Groq, xAI (Grok), DeepSeek, Mistral or Cerebras. Paid
providers get fuller requests (every model described, more thought about the reference's
actual rig), show what each answer cost, and you choose which provider answers first. The
editor can also copy a preset over another slot, turn the tuner on and off, and back up all
50 presets to a file and restore them, all checked on the owner's pedal.

### Added

- Tone assistant, **paid providers** with your own key (*Keys → Add a paid provider*):
  - OpenRouter, Claude (Anthropic), OpenAI, Google Gemini, Groq, xAI (Grok), DeepSeek,
    Mistral and Cerebras. The key is checked against its model list, a good inexpensive model
    is preselected (Claude Haiku, an OpenAI "mini", Gemini Pro…) and can be changed. Keys
    stay on this device (`aiProviders.v1`) and go only to their provider, straight from the
    editor and the desktop app; Claude uses Anthropic's own API.
  - Paid requests are fuller: every model's description and ranges, and instructions to
    think through the reference recording's rig and explain the choices. Free keys keep the
    compact requests that fit their limits. An "i" next to each section explains the
    difference.
  - **What each answer cost**, estimated ("Answered by Claude · about $0.003"), and today's
    estimate per provider (`aiSpend.v1`). Prices come from OpenRouter's public catalog; a
    model it does not list shows no cost rather than a guess.
  - **Answer order**: every provider with a key, free and paid, with ↑↓ (`aiOrder.v1`); the
    next takes over when one fails or runs out. Optional **rotation**: each new conversation
    starts with the next provider (`aiRotate.v1`).
- **Copy a preset** (*Copy…*): any stored preset, user or factory, over a user slot, without
  loading either; read back and checked. Unsaved edits do not go with it.
- **Tuner** button: turns the pedal's tuner on and off (CC 58). The pedal does not report it,
  so the button shows what the editor last sent.
- **Back up all presets** (Backups panel): the 50 user presets, read without loading any of
  them, into a file downloaded at once. **Restore all** writes such a file back: first a backup
  of the slots as they are now (so it can be undone), then every slot, each checked, then back
  to the loaded preset. Single slots can still be restored one by one.
- `apps/mcp/scripts/try-copy-tuner.ts`, the supervised script that first tried copy and the
  tuner on the owner's pedal.

### Changed

- Backups (before a restore, and the all-slots backup) read each slot straight from the
  pedal's memory (`12 4F`, confirmed on the owner's unit) instead of loading it: the loaded
  preset and its unsaved edits are never touched.
- Tone assistant: only a message's first request carries the model list, so a tone spends
  about 40% fewer tokens and Groq's free 200,000 tokens a day last longer.
- `docs/hardware-tests-1.0.md` follows the editor as it is.
- Tests: placeholder AI keys no longer look like real ones, so secret scanning does not flag
  them.

### Fixed

- Tone assistant: kept tones reach the model with their main gear, and one is reused only
  when it matches the request's instrument, part and reference (a guitar request had loaded
  a kept bass tone named "Pantera B").
- Over Bluetooth, the toolbar shows "Bluetooth · Pocket Master" instead of the USB MIDI
  input and output pickers.
- Backups → *Import file*: a preset file picked there by mistake opens as a preset import
  (load it, then save to any slot) instead of a refusal shown out of sight at the top of the
  page.
- A pedal script log committed by mistake is out of the repository, and `.gitignore` keeps
  such logs and copy backups out.

## [0.14.0] - 2026-11-22

**Describe a tone, get it on the pedal.** The new tone assistant turns "Black Album rhythm
tone" or "warmer, less gain" into models and knob settings, live, and lists what changed. It
runs on your own free AI key, Groq (about 1,000 requests a day) or Google Gemini, called
straight from the editor and the desktop app, with no server of ours; saving still goes
through the Save dialog you confirm. Also new: a preset library, and
the pedal's firmware version in Global options.

![The tone assistant building a Black Album rhythm tone](https://raw.githubusercontent.com/fgbona/OpenSonicX/main/docs/media/assistant.jpg)

### Added

- **Tone assistant** in the editor and the desktop app: describe a sound ("Black Album rhythm
  tone", "warmer, less gain", in English or Portuguese) and it is built on the pedal, live.
  - It runs on the person's own free key, called straight from the editor, with no server of
    ours: **Groq** (about 1,000 free requests a day on `openai/gpt-oss-120b`, no card;
    recommended first) and/or **Google Gemini** (Flash and Flash-Lite, stateless, so Google
    keeps no conversation).
  - Guided key setup per provider, with a link to its console; each key is tested before it
    is kept, stays on the device, and is never shown in full.
  - With more than one key the editor routes on its own: Groq, then Gemini Flash, then Gemini
    Flash-Lite. A model whose free requests run out passes the message to the next and stays
    paused until it comes back; one that runs out after it already changed the sound stops
    instead, so nothing is done twice. Each answer says which model gave it.
  - A meter of each model's free requests (Groq's real remaining count when the browser can
    read it) and when they reset.
  - Each answer lists what changed on the pedal. The editor's Undo and Revert work on the
    assistant's changes; saving opens the Save dialog filled in, and only the person's click
    saves; loading another preset asks first if there are unsaved changes. With Live edit
    off, it asks to turn it on instead of changing anything.
  - When a tone sounds right, the assistant keeps it in the preset library with the reference
    it matches ("BLACK RHY — Metallica Black Album, rhythm"); asking for it again loads the
    kept tone exactly, without spending extra requests.
  - Three example requests under the empty chat; a click puts one in the message box.
  - Clear messages when a key is refused, when every free quota is used up (and until when),
    and when Google does not offer Gemini in the person's region (with Google's list).
  - A notice that what is written and the loaded preset go to the provider.
- A preset library: every preset you export, or import into the pedal, is kept in this
  browser (or the desktop app), newest first, up to 50. *Load…* opens the import
  confirmation with what it changes from the loaded preset.
- The editor reads the pedal's firmware version on connecting: *Global options* shows it,
  and a notice appears when it is not V1.3.3, the version the editor was tested on. The MCP
  server's `get_global_settings` names it too (record 01 01 of the settings reply, as
  documented in klotznick's CC0 Pocket Master Interoperability Guide).
- MCP server: `undo_edit` puts the edit buffer back as it was before the last `edit_preset`,
  up to 20 steps. It refuses once the pedal is on another preset, and loading, reverting,
  saving or importing clears it.
- `docs/smart-box-2.0.md`: what is known about the Sonicake Smart Box before 2.0.0 (the
  features and models SonicMaster offers only on it, where their data comes from, a read-only
  first session). The probe script now finds a Smart Box too and
  prints the port it opened.
- Link previews: sharing the site's address (WhatsApp, Discord, social networks) shows the
  editor's picture and a description.
- SECURITY.md (private reports, and every browser storage key the editor uses) and issue forms
  for bugs and ideas.
- README: a "Describe a tone" section with an animation of the assistant at work.
- Groundwork for reading a stored preset without loading it (12 4F, also from the guide): the
  probe script compares it with the edit buffer; the editor keeps loading a slot to back it up
  until that check passes on the pedal.
- Tests: the assistant end to end (simulated pedal and providers) on desktop and phone, in
  Portuguese and for accessibility; `npm run e2e:live` (with `GROQ_API_KEY` and/or
  `GEMINI_API_KEY`) checks the real providers.

### Changed

- Saving no longer backs up the target slot first (owner's request: the extra step loaded
  the slot and slowed every save). The Save dialog has no backup checkbox; it states the
  slot will be overwritten and saves at once. Restoring a backup still backs up the slot
  first, and older backups stay in the Backups panel. The MCP server's `save_preset` is
  unchanged.
- The project is now **OpenSonicX** (github.com/fgbona/OpenSonicX): open-source tools for
  Sonicake pedals, starting with the Pocket Master and next the Smart Box. The site moves to
  https://fgbona.github.io/OpenSonicX/ (the old address stops working; GitHub forwards the old
  repository links). The desktop app, its updates, the npm package and the container image
  keep their names.
- The tone tools (turning "AMP gain 70" into an edit, and the preset and model text an
  assistant reads) moved from the MCP server into the shared core, so the MCP server and the
  editor's assistant run the same code. The MCP server behaves exactly as before.
- The Windows self-update check now closes the "downloaded" box (Later) and then the app,
  the install-on-quit path. 0.13.7 -> 0.13.8 verified this way.

### Fixed

- Tone assistant: an answer cut by a free limit after the sound had changed still opens the
  Save dialog that was asked for, and the message says when the model is free again instead
  of "the free requests ran out" (Groq's free plan often stops for a minute, not a day). A
  Groq per-minute pause of up to 90 seconds is now waited out within the message.
- Tone assistant: when the request asks to save in a slot ("salve no P44", "save it to
  P45") and the model only says it saved, the editor now opens the Save dialog for that slot
  itself, and says nothing is stored until it is confirmed there. Seen with Gemini
  Flash-Lite, which ignored the instruction.
- Saving: right after a save the pedal can still report the slot's old name; the editor
  now asks again a few times (up to about a second) before calling the save wrong. Seen on
  the owner's unit: P38 was saved as "QClean" but first reported "Noise Wall". When the
  name really differs, the message is in the editor's language.
- Tone assistant on Groq's free plan (8,000 tokens a minute): the first message was larger
  than a whole minute's allowance, so Groq refused it. The model list it carries is now one
  short line per model (name, what it is based on, parameters; list_models still gives the
  full text), Groq's answers are capped at 2,500 tokens, and a per-minute limit of up to
  45 seconds is waited out within the message instead of failing it.
- Tone assistant: a long "What changed" list no longer scrolls inside the scrolling
  conversation (two scroll bars); only the conversation scrolls, and it is taller. A new
  answer shows from the question that asked for it, not from its end.
- Tone assistant: asked to save ("save it in 43"), it now always opens the Save dialog once
  the sound is ready, even when a kept tone already matched, and never says a tone is saved
  unless the person saved it. An answer that changed nothing on the pedal now says so.
- Tone assistant: shapes the sound with the amp's own tone controls first and keeps the EQ
  block to small corrections (±12 of its -50..50), and describes changes in the same terms
  as the values. It used to push EQ bands to -30 or +20 while calling it "a slight cut".
- Tone assistant: answers come in the editor's language (Portuguese or English); Groq used
  to drift to English, the language of the preset text it gets.
- Tone assistant: when it changes a block that stays off (a reverb tuned but never turned
  on), it is told the changes are not heard, so it can turn the block on.
- Tone assistant, "What changed": parameter rows name the block's model and say when the
  block is off ("RVB · Plate 2 (off)"), and a new model is followed by the values it now has.
- Tone assistant: a model that gets overloaded after it already changed the sound now says
  the answer was cut in the middle and to send it again, instead of only "overloaded".
- Tone assistant and MCP server: a model change on the NR block (it only has the Gate) is
  refused with a clear reason before anything is sent, instead of an editor error banner.
- Tone assistant: a model request that gets no answer within a minute (Gemini under high
  demand sometimes never answers) is given up; that model is skipped for half a minute and
  the next one answers, instead of "Working on it…" forever.
- Tone assistant: a model under high demand (Gemini's or Groq's 503) no longer stops the
  chat with "Gemini answered 503"; it is skipped for half a minute and the next model with a
  key answers. When every model is busy, the chat says so and when to try again.
- Tone assistant: Groq's 403 is no longer reported as a refused key (a wrong key is a 401);
  the chat shows Groq's own reason, such as a blocked model or network.
- Tone assistant, smaller fixes before release:
  - A Groq quota without a retry time now waits for the reset Groq states, or an hour for
    a daily limit, instead of retrying every minute; a Gemini per-minute quota without one
    pauses a minute instead of until Pacific midnight.
  - A malformed tool call from Groq's model (`tool_use_failed`) is retried once.
  - When the browser will not store a key, the panel says it lasts until the page closes.
  - An interrupted answer is kept in what the next one is told, so the request is not lost.
- Tone assistant routing (review of the Groq change): a model whose free requests run out
  after it already changed the sound no longer hands the message to the next model, which
  would do it again ("more gain" twice); the panel says the answer was cut and to send it
  again. A provider that refuses its key while another answers is reported once instead of
  failing quietly on every message. Each model's pause is kept as the router learns it.
- Tone assistant: `save_preset` also stops when the person loaded another preset during a
  reply, like the other tools that change the pedal.

## [0.13.8] - 2026-11-21

Undo and redo for live edits, a preview of what a preset file changes before loading it,
and two fixes found over Bluetooth: Save suggests the right name, and a saved preset no
longer counts as modified. Toward 1.0: preset files, the MCP tools and browser data are
pinned by tests, and a read-only probe prepares the remaining checks on the pedal.

### Fixed

- Save suggested the wrong name: on first opening it took P01's name ("MTL-CLEAN") instead
  of the loaded slot's, and later it kept the name typed the time before. It now starts from
  the name of the slot it saves to every time it opens.
- After a save the preset still counted as modified (header, Revert, and a "Discard the
  changes?" question when loading another preset), because the pedal's own "modified" flag
  read before the save was kept. A save now clears it.

### Added

- Importing a preset file first shows what it changes from the loaded preset (chain order,
  models, on/off, each parameter and the volume), so a file can be compared with the
  current sound and the import cancelled.
- Undo and Redo for live edits: toolbar buttons next to Revert, and ⌘Z / ⇧⌘Z (Ctrl+Z /
  Ctrl+Shift+Z or Ctrl+Y elsewhere). Turning a knob counts as one step however many values
  it sent; up to 100 steps, cleared when another preset is loaded.
- `apps/mcp/scripts/probe-pedal.ts`: a read-only diagnostic for sessions with the real
  pedal. It checks the USB port is quiet, sends every known read query (optionally every
  unmapped one with `--scan`), flags anything that looks like a firmware version and saves
  the whole exchange to a log file. `docs/hardware-tests-1.0.md` lists the remaining checks
  on the pedal before 1.0.
- Toward 1.0, what others rely on is now pinned by tests that fail on any change:
  - Preset files: format version 1 is frozen for 1.x and documented in
    `docs/preset-file-format.md`. A file written by 0.13 is kept in the tests and must
    keep opening the same way; later 1.x versions may only add optional fields.
  - The MCP server's tools: names, parameters and their types are recorded in
    `apps/mcp/test/fixtures/tool-contract.json`, so a change to what assistants call is
    always deliberate.
  - Browser data: backups and slot comments as 0.13 stored them must still load, and
    survive the next write.
- README: a "What works where" section (tested firmware, browsers, what this firmware does
  not do), and the start screen says which firmware the editor was tested with.
- An end-to-end test of the save safety net: a save backs up the slot first, the backup
  shows in the Backups panel, and restoring it puts the slot back byte for byte.

## [0.13.7] - 2026-11-21

Desktop app on Electron 45.4.1, with its self-update now checked on Windows and
Linux after every release. Closing the update box no longer restarts the app, the
model menu stays on a phone's screen, and the Portuguese UI has no English left.

### Fixed

- Portuguese UI: the busy steps "Reading settings" (Global options), "Loading", "Renaming",
  "Uploading" and "Factory reset" showed in English, as did the error when a factory reset
  could not be sent; the SysEx log's screen-reader label was English too.
- On a phone the model menu now sits at the bottom of the screen. In the dark theme it was
  anchored to the panel it opened from (a blurred glass panel captures fixed elements), so
  it could end below the screen's edge; in both themes it ran 12px past the right edge.
- Desktop app: closing the "update downloaded" box (Esc or its close button) restarted the
  app at once, as if "Restart now" had been picked; it now means "Later". Closing the
  "new version available" box no longer opens the download page either.

### Added

- A CI check that installs the previous release on Windows and Linux, lets it find and
  download the latest one, quits it, and confirms the new version got installed. It runs
  after every release and on demand.
- End-to-end tests on a phone screen (Pixel 7, touch): the page fits without sideways
  scrolling, the preset list stays folded until opened, the chain reorders with the arrows
  and the model menu opens inside the screen in both themes.
- An end-to-end test that opens the editor in a Brazilian browser and walks the main
  screens, the AMP menu, the save dialog and Global options, failing on any text left in
  English (the pedal's own names and the SysEx log's protocol notes excepted).

### Security

- The desktop app runs on Electron 45.4.1 (was 45.2.3), which carries the latest Chromium
  security fixes.
- The installer build no longer pulls a minimatch version open to a denial of service
  (GHSA-g3hv-75wg-m249): versions 7 to 11.0.0 are overridden to 11.0.9. This only ran on
  the build machine; nothing shipped to users used it. `npm audit` is clean again.

### Changed

- The MCP server's native MIDI library is updated to @julusian/midi 3.9.0.
- The desktop packaging check also runs when the lockfile changes, so a dependency bump
  that breaks an installer shows on its pull request.

## [0.13.6] - 2026-11-21

Easier to read in both themes, no jump on phones while the page loads, and
the README shows the editor. Tested end to end against a simulated pedal.

### Removed

- `apps/web/AGENTS.md` (written by `next dev` for AI coding assistants;
  `agentRules: false` now turns it off) and the assistant-only header of the
  plans in `docs/superpowers/plans`.

### Added

- End-to-end tests: Playwright drives the editor in Chrome against a
  simulated pedal speaking SysEx (connect, read, read-only until live edit,
  knob and model edits, revert, the unsaved-changes guard, save with backup,
  slot comments in the AMP menu). They run in CI on every pull request.
- Accessibility tests: axe (WCAG 2.1 A/AA) on the editor before and after
  connecting, in both themes, and a pixel-based contrast check for text over
  gradients, including every amp finish.

### Changed

- Easier to read (WCAG AA contrast, now checked in CI): the light theme uses
  Apple's Increase Contrast colours; off blocks keep their names readable
  (the dim icon and unlit LED still say they are off); block names, the
  primary button and the indigo EQ are a little brighter on the dark theme;
  the Rectifier and British-vintage signatures are darker on their light
  plates.
- On a phone the page no longer jumps as it loads (Lighthouse layout shift
  0.117 -> under 0.05, now tested): the Bluetooth button is there from the
  start instead of appearing after the page starts, and toolbar buttons keep
  their label on one line.

- The README shows the editor: screenshots of the chain, eight amp
  finishes and the model menu, the tube warming up, and a download table
  for the desktop app. `scripts/readme-media.mjs` regenerates them from the
  preview page.
- The README's "Run it" section is gone: development setup was already in
  CONTRIBUTING.md, which now also covers hosting the container.

## [0.13.5] - 2026-11-20

Clearer drive labels and a faster CI.

### Changed

- Clearer drive labels: Butter OD reads "Boss OD-1 style" and JP Dist
  "Boss DS-1 style" (the manual only describes them as the classic yellow
  2-knob overdrive and orange 3-knob distortion), and Shark "Crunch Box
  (amp in a box)".
- CI runs in about a third of the time: the converter parity tests against
  SonicMaster's output (several minutes) run in their own workflow, only when
  the converter or its fixtures change.

## [0.13.4] - 2026-11-20

The redesign: a dark stage theme, an amp faceplate that dresses like each
model's gear, model menus with aligned columns, and comments on captures
and IRs.

### Added

- Comments on captured-profile and user IR slots: write one from the Pedal
  slots panel and it shows next to the name in the AMP and IR menus, in the
  same second column as the built-in models' descriptions (without one, the
  column says which slot it is). Installing from TONE3000 fills it with the
  tone's title and creator. The pedal stores only a slot's name, so comments
  live in this browser or desktop app, tied to the slot and the name it held.

### Changed

- New look, a dark "stage" theme, now the default (the light theme stays a
  click away): graphite glass panels, an amber accent that glows, a lit
  signal cable running through the chain of pedals, chrome knobs, and the
  AMP block drawn as an amplifier faceplate with screws, a top vent, a lit
  power tube (an illustration the owner generated for this project), the
  speaker grille and a script "Based on …" signature. The other blocks get a
  dark face in their own colour. The tube follows the AMP block: dark when
  it is off, warming up over about a second and a half when it is turned
  on or a new amp model loads, glowing hotter with more gain, and
  breathing gently while lit (no motion if the system asks for less).
- The AMP faceplate dresses like the gear each model is based on, without
  logos: tweed, blackface, British fawn and copper, a brushed-gold Marshall
  panel, Rectifier diamond plate, hot-rod chrome, 90s black and red, modern
  German graphite with a blue light, boutique walnut, solid-state silver
  (no tube on the Jazz 120) and bass black and silver.
- Model menus are drawn by the editor instead of the system: two aligned
  columns, the pedal's name and what it is, under the style groups, in the
  theme's colours, with the same keyboard use as a menu (arrows, Enter,
  Escape, first letter).
- Everything but the tube image is CSS and SVG; the tube and the script
  font ship with the app, so it works offline.

## [0.13.3] - 2026-11-20

Plain-language model names, and the first update the macOS app installs by
itself (from 0.13.2).

### Changed

- Model menus speak plainly: every model keeps the pedal's own name (what
  its screen shows) followed by what it is, such as "Brit 800 — Marshall
  JCM800" or "Plate 1 — Large plate", and long menus are grouped by style
  (amps: clean, crunch, high gain, bass; cabinets by speaker count;
  modulation, tremolo, pitch; digital or analog and tape delays; rooms,
  plates and springs, ambient reverbs). Descriptions follow the chosen
  language; all 110 models have one in Portuguese.
- The preset volume knob is labelled Patch Volume (Volume do patch).
- The SysEx log is hidden unless you turn it on from the link under the
  panels; the choice is remembered. It is a troubleshooting tool, not
  something an editing session needs.
- CI and release workflows use actions/checkout v7.0.1 and actions/setup-node
  v7.1.0 (pinned by SHA), which run on Node 24: GitHub warned that the v4
  actions target the deprecated Node 20 runtime.

## [0.13.2] - 2026-11-20

The macOS desktop app updates itself from this version on (install this one
by hand once), and the editor is on GitHub Pages.

### Added

- The editor is published to GitHub Pages with every release (and on
  demand), at https://fgbona.github.io/sonicake-pocket-master-editor/, or at
  the root of a custom domain set in the PAGES_DOMAIN variable. `NEXT_BASE_PATH`
  builds it under a path prefix; the NAM conversion worker follows that
  prefix, which until now was assumed to be the site root.
- The macOS desktop app updates itself: it downloads the new release's zip,
  checks it against the SHA-512 in latest-mac.yml, and swaps its .app bundle
  when it quits (or right away, if you choose to restart), keeping the old
  one if the copy fails. Squirrel.Mac cannot do this for an app without an
  Apple Developer signature. It still only announces the release when it
  runs from the disk image, from a translocated copy or from a folder you
  cannot write to. Updated apps carry no quarantine flag, so Open Anyway is
  needed only after the first download.

### Fixed

- Releases are full releases, no longer pre-releases: the desktop apps'
  updater reads releases/latest, which skips pre-releases, so a 0.13.0 app
  could not find any update. v0.13.0 was switched over by hand, which lets
  the apps already installed find the next version.
- The macOS app is named Pocket Master Editor again; 0.13.0 and 0.13.1
  installed it as pocket-master-editor.app (a Linux file-name setting leaked
  into the macOS build). Updates keep the installed bundle's name.

## [0.13.1] - 2026-11-20

First update for the desktop app: installed 0.13.0 apps pick it up (Windows
and Linux install it on restart; macOS shows where to download it).

### Changed

- In the desktop app the start screen no longer asks to enable MIDI or
  lists browsers: it says to check the ports and connect, and that
  Bluetooth finds the pedal by itself.

## [0.13.0] - 2026-11-20

The editor as a desktop app: installers for Linux, Windows and macOS are
attached to this release, and installed apps update from the next one.

### Added

- Desktop app for Linux (AppImage), Windows (installer) and macOS (dmg, Apple
  Silicon and Intel), attached to each release. It serves the editor's static
  export from inside the app, so it works offline; USB MIDI and Bluetooth work
  as in Chrome (the app picks the pedal in the Bluetooth chooser). Windows and
  Linux update themselves from the GitHub release; the macOS build is not
  notarized, so it announces new versions and opens their page instead.
- `NEXT_OUTPUT=export` builds the web editor as static files.

### Fixed

- Record 05 02 is the boot anti-touch protection (the pedal's menu name),
  not a power-off confirm: the owner changed it on the unit while the
  editor watched the settings reply. The setting is now `bootProtection`
  in the core and the MCP, labelled as on the pedal (#62).

## [0.12.3] - 2026-11-20

Global options now match the Pocket Master: settings that belong to the
Smart Box (SonicMaster serves both pedals) are gone, and the settings
reply is read by record address, so power-off confirm shows its real
value.

### Removed

- The EXP/FS section (jack type and targets), ECO and battery-only, from
  Global options and the MCP's global settings tools. These are Smart Box
  settings (SonicMaster serves both pedals): the Pocket Master has no
  EXP/FS jack and no ECO menu (checked on the owner's unit), and firmware
  V1.3.3 reports none of them. Global options now holds master volume,
  the four levels, backlight and power-off confirm.
- USB recording mode (dry/wet) and re-amp, from Global options and the
  MCP's global settings tools. On firmware V1.3.3 the pedal ignores mode
  writes (it keeps reporting wet) and has no re-amp record; a tone played
  into it over USB came back as digital silence in every combination.

### Fixed

- Global settings are read by record address. The reply is a list of
  `<address> <length> <value>` records, but the decoder (ported from
  SonicMaster) read fixed byte positions; on firmware V1.3.3, which sends
  fewer records, it showed the power-off confirm as "re-amp on". Re-amp,
  ECO and the EXP/FS jack type are absent from that firmware's reply and
  now show as not reported; power-off confirm is read for the first time.

## [0.12.2] - 2026-11-20

Fixes from the first hardware pass on a unit with firmware V1.3.3: two
controls ported from SonicMaster do not exist on this firmware. Sync and
Trail silently ruined Mix or Depth and are removed; the per-block
footswitch did nothing and is removed.

### Removed

- The per-block footswitch (None / FS1 / FS2 in the block editor, the FS
  badge on the tiles and the MCP's `footswitch` change). Checked on a
  unit with firmware V1.3.3, also with the jack set to Dual FS: the pedal
  ignores the assignment command (11 4D) and its dump never shows one. On
  this firmware a footswitch toggles a block through the device-wide
  EXP/FS function (Global options, `set_global_settings` fs1Target and
  fs2Target), which stays. The live-edit guard now refuses 11 4D.

### Fixed

- Sync (modulation and delay) and Trail (delay) are gone from the model
  catalog, and with them tempo sync's note divisions. Firmware V1.3.3 has
  neither: checked on a unit, writing either slot changed the model's
  first parameter instead (delay Mix 12 -> 1, chorus Depth 38 -> 1), so
  turning Sync or Trail on in the editor or through the MCP silently
  ruined Mix or Depth. They came from SonicMaster's catalog, which may
  target newer firmware.

## [0.12.1] - 2026-11-19

Ships the 0.12.0 container image, which never finished building (see
Fixed), with the fixes from the review of 0.12.0. No new pedal writes; the
MCP gains the one-at-a-time queries.

### Security

- GitHub Actions are pinned to full commit SHAs (version kept in a
  comment for Dependabot), so a moved tag cannot change what CI and the
  release run.

### Fixed

- Installing a NAM capture no longer freezes the page for about a second
  before the conversion: the reference DI's 44.1 -> 48 kHz resample runs
  in a worker like the probe passes and the fit.
- The container image build no longer runs the test suite: it already
  runs natively in CI and in the release's verify job, and under QEMU the
  arm64 build spent hours on the NAM converter's golden test (175 s on
  amd64), so the 0.12.0 image never finished publishing.
- Queries to the pedal go out one at a time. On connect the presets
  sidebar read the 21-packet name list while the preset was being read;
  replies are matched by kind and joined by packet count, so two in flight
  could mix or time out (most visible over Bluetooth).
- Factory reset no longer re-reads a pedal that is rebooting: it is sent,
  then the editor disconnects, instead of ~10 s locked on retries ending
  in a "did not answer" error.
- EXP/FS target writes queue like settings: only the latest value per
  slot goes out.
- The development preview no longer re-reads the settings in a loop.
- A TONE3000 sign-in stops asking for the code's approval when its panel
  closes (for example, the pedal disconnects), instead of polling the
  token endpoint until the code expires up to ten minutes later.

## [0.12.0] - 2026-11-19

The editor reaches SonicMaster's depth in this editor's design: pedal
tiles, a knob block editor, a presets sidebar, Global options, a phone
layout and Bluetooth. Released before every hardware write was checked on
a unit, at the owner's call: reading, preset volume, global settings
(backlight), Bluetooth connect, preset names over Bluetooth and a TONE3000
capture upload over Bluetooth were checked; footswitches, tempo sync,
slot renames, EXP/FS targets and the other global writes were not yet.
npm: `npx -y sonicake-pocket-master-mcp` (now with the TONE3000 app key).
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.12.0`.

### Fixed

- Over Bluetooth the preset names never loaded: the 21-packet reply takes
  about 2 s (~90 ms a packet), longer than the 1.5 s request timeout and
  the reassembler's 1 s window, so each try was dropped just before its
  last packet and re-sent. The window now counts from the last packet, and
  every packet still arriving restarts the request's timeout. The presets
  sidebar's "Read names" button no longer stretches over the column.
- BPM is no longer shown or offered as a control. The pedal (V1.3.3)
  ignores SonicMaster's `11 42 02 20 …` tempo write and five variants of
  it (lengths 1/2/4, u8, u32, float32) while a volume write on the same
  path works, and the unit shows no value for the 0x2002 record it was
  read from. Removed: the BPM knob, tap tempo, the delay's "Time from
  BPM" buttons, the MCP `bpm` change and the BPM in `get_preset`.
- Backlight in Global options runs 0..100, as the unit reports it; it was
  capped at 10 (taken from SonicMaster), so moving the slider set a full
  backlight down to 10.

### Added

- The npm package of the MCP carries the editor's TONE3000 publishable
  key (written in at release from the repository variable), so users only
  sign in with their own TONE3000 account, as in the web editor; a key in
  `TONE3000_CLIENT_ID` or `tone3000.env` still overrides it.
- Bluetooth: "Connect via Bluetooth" links the editor to the pedal over
  BLE MIDI (Web Bluetooth: Chrome and Edge, Android included), with no USB
  cable or MIDI permission. Frames go out whole after the `80 80` header,
  one write at a time; incoming notifications are reassembled into SysEx
  (any byte with the top bit set other than F0/F7 is BLE framing, since
  every data byte here is a nibble). A pedal that drops off is reported.
- Phone layout: the presets list folds behind a button showing the
  current preset, the main column no longer widens the page past the
  screen (the chain strip scrolls inside it), smaller pedal tiles, and on
  touch screens the chain's move arrows stay visible, since touch has no
  hover and no HTML drag and drop.
- MCP `get_global_settings` and `set_global_settings`: the device-wide
  options in words, and changes by value or target name (validated before
  anything is sent; the jack type is written before its targets). Factory
  reset is deliberately not exposed to the assistant.
- Global options (gear in the toolbar): master volume and the input,
  FX-rec, monitor and BT-rec levels as knobs, USB recording dry/wet and
  re-amp, the EXP/FS jack type and its targets, backlight, ECO, power-off
  confirm, battery-only, and a factory reset that asks for RESET typed
  out. The core reads the 12 10 dump (`readGlobals`) and builds the writes
  (`setGlobal`, `setExpFsTarget`, `factoryReset`), ported from SonicMaster
  and checked byte for byte against the official app's captured frames;
  they go through the edit queue, and the reset has its own link method.
- Editor layout closer to SonicMaster, in this editor's design: a presets
  sidebar with Factory/User banks and search; the chain as pedal tiles
  with an original drawing per block, an on/off LED and the footswitch
  badge; one block editor with rotary knobs (drag, wheel, arrows,
  double-click to default), the model list, "Based on" text, an FS
  None/FS1/FS2 control and delay Time from the BPM; preset volume and BPM
  as knobs with tap tempo. A development-only `/preview` page renders it
  from a stored dump without a pedal.
- Preset BPM (40–260) and footswitches. The core reads the BPM (dump
  record 0x2002) and which blocks FS1 and FS2 toggle, and can change both
  as live edits: `11 42 02 …` for the tempo, `11 4D <switch> <module>
  <on>` per footswitch membership, at most three blocks per switch.
  Revert, restore and preset files carry them, and a block moving between
  switches is added to the new one before it leaves the old.
- The MCP's `edit_preset` takes `bpm` and `footswitch` changes, and
  `get_preset` shows the tempo and each block's switch.
- Sync (modulation and delay) and Trail (delay) switches in the catalog.
- User IR upload. The core turns a WAV (PCM 8/16/24/32-bit or float, any
  channels and rate) into the pedal's 512 taps at 44.1 kHz and sends it in
  acknowledged 19-byte chunks on a new guarded upload path, after opening
  the edit session (12 30); it only reports success once the pedal
  announces the flash write (12 1B 04), and checks the slot's new name.
  The MCP's `load_ir` writes a WAV from `~/.pocket-master-editor/irs`
  into user IR 1..5, needs `confirm` ("IR3") and refuses to overwrite a
  loaded IR without `replace`, because the pedal cannot send it back.
  Clearing a slot is left out: it leaves the pedal refusing IR writes
  until a power cycle.
- NAM capture to captured-profile conversion in TypeScript: .nam parsing
  (classic WaveNet, v0.7.0 schema, TONE3000 SlimmableContainer), WaveNet
  inference, the multi-level Wiener-Hammerstein fit of the pedal's clone
  engine, the .clo format, and the profile upload (11 25, flash-write
  notice 12 1B 03). Bit-identical to SonicMaster's own DSP on its test
  capture, with both a synthetic and the real reference DI. The reference
  DI is downloaded at use and checked by SHA-256; it is not distributed.
- Slot names are read from the full 16-byte record, so captured-profile
  names up to 15 characters are no longer cut at 10.
- TONE3000 in the MCP: `tone3000_login` (device sign-in, token kept
  owner-only in `~/.pocket-master-editor`), `search_tone3000`,
  `install_tone` (NAM capture -> converted -> profile slot, or IR -> user
  IR slot; `confirm` and `replace` as for other slot writes) and
  `load_nam` for local captures. Conversions run the five probe passes in
  parallel worker threads. Core has a TONE3000 client (PKCE for the
  browser, device authorization, search, models, download).
- Web editor, closer to SonicMaster's features in our design: a preset
  list with filter and an unsaved-changes guard, BPM with tap tempo, a
  footswitch selector per block, a pedal-slots panel (load a .nam into a
  profile slot, converted in web workers, or a WAV into a user IR slot),
  and a TONE3000 panel (device sign-in, search, install a capture or IR).
  The conversion worker is bundled with esbuild into
  `public/convert-worker.js`, as Turbopack ships `new Worker(new URL(…))`
  sources unbundled.
- Protocol knowledge ported from SonicMaster (MIT, credited in NOTICE).
  Reading the BPM is confirmed on the owner's unit; the new writes are
  tested on the simulated pedal and still need a test on the unit.

## [0.11.0] - 2026-11-19

The MCP server on npm: `npx -y sonicake-pocket-master-mcp`, published by CI
with provenance. Container image:
`ghcr.io/fgbona/sonicake-pocket-master-editor:v0.11.0` (amd64 and arm64; the image
serves the web editor).

### Added

- The MCP server is an npm package, `sonicake-pocket-master-mcp`: one
  bundled file with the core inside, installable with
  `npx -y sonicake-pocket-master-mcp`. CI packs it, installs the tarball
  into an empty folder and starts it on every push; the release workflow
  publishes it to npm with provenance (trusted publishing, no stored
  token) once enabled.

### Changed

- The native MIDI library loads on the first call to the pedal, so the
  server starts and lists its tools even where MIDI is unavailable.
- The MCP server reports the version from its package.json.
- The package always publishes to the official npm registry (publishConfig), whatever registry the local npm is set to.

## [0.10.0] - 2026-11-19

Tool timings and a library of approved tones for the MCP server. Container
image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.10.0` (amd64 and arm64; the
image serves the web editor).

### Added

- A library of approved tones: `export_preset` takes notes (e.g. "Metallica
  - Black Album rhythm, approved by ear") and `list_preset_files` lists the
  saved tones with them. The assistant checks the library before building
  a tone from a reference and loads a match instead of rebuilding it.
  Preset files with notes still open in the web editor.
- Every MCP tool call is timed and logged to
  `~/.pocket-master-editor/timings.log`, to tell the pedal's time from the
  assistant's.
- The server asks the assistant to keep calls few (edits and saves already
  return the preset). The README suggests `claude --effort low` for faster
  tone sessions.

## [0.9.0] - 2026-11-19

The MCP server builds tones from a reference. Validated by the owner on a
V1.3.3 unit through Claude Code: "Black Album" saved to P50 and an Iron
Maiden "Stranger in a Strange Land" tone saved to P49, then refined and
saved again, each save backing up the slot it replaced. Container image:
`ghcr.io/fgbona/sonicake-pocket-master-editor:v0.9.0` (amd64 and arm64; the image
serves the web editor).

### Added

- The MCP server knows what every model is: `list_models` (now also
  without a block, for the whole pedal) gives the real gear each model is
  based on, from the Pocket Master manual, a short description and its
  parameters with ranges. Models can also be named by that gear ("Dual
  Rectifier Modern", "JCM800", "Tube Screamer"). Models added after the
  manual's firmware say so instead of guessing.
- The server tells the assistant how to build a tone from a reference (an
  artist or record): work out the gear, map it to the pedal's models and
  build the whole chain in one edit, without asking for details.

## [0.8.0] - 2026-11-19

MCP server (preview): an AI assistant can read and edit the pedal's presets
in conversation. Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.8.0`
(amd64 and arm64; the image serves the web editor).

### Added

- MCP server (`apps/mcp`, preview): an AI assistant can read the loaded
  preset, list presets and models, edit by name (parameters, block on/off,
  models including user IRs and captured profiles, chain order, volume),
  load and revert presets, export and import preset files, and save to a
  user slot with a confirmation and a backup file, which `restore_backup`
  undoes. Reading, live edits and revert verified on a V1.3.3 unit over
  USB; save, restore and preset files are tested against the simulated
  pedal.
- Core resolves blocks, parameters, models and preset labels by name, never
  guessing: unknown or ambiguous names fail with the valid choices.

### Changed

- The guarded link to the pedal, the pedal adapter and the model labels
  moved from the web app to core, behind a two-function MIDI port, so the
  web editor and the MCP server run the same tested code.

### Fixed

- Save and restore now wait for the backup to be stored before the slot is
  overwritten, and stop when it cannot be stored. Before, the web editor
  started the save while the backup was still being kept.

## [0.7.0] - 2026-11-18

Captured profiles (clone mode) on AMP, validated on a Pocket Master with
firmware V1.3.3 and a NAM capture. Container image:
`ghcr.io/fgbona/sonicake-pocket-master-editor:v0.7.0` (amd64 and arm64).

### Added

- Captured profiles (clone mode) on AMP. The AMP model list groups amp
  models and the occupied captured-profile slots by name (for example
  "Randall SA (profile 1)"); choosing a profile switches amp mode on,
  choosing an amp switches it off. Like the unit's own controls, choosing a
  profile turns IR off and leaving clone mode turns IR back on (the unit
  does this only for changes made on it, not over MIDI, so the editor sends
  it); switching between amp models leaves IR alone. In clone mode the chain and the AMP card show
  the profile name. Clone decoding is now verified on hardware with the
  owner's NAM capture.

### Changed

- Revert reloads the preset from its slot, like switching presets on the
  unit, so the edit buffer goes back to exactly what is saved, even if it
  was edited before the editor connected. The editor also reads and follows
  the pedal's own "modified" flag (12 45), so Revert is available whenever
  the pedal says the edit buffer differs from the slot.

### Fixed

- The toolbar's frosted-glass blur never applied in Chrome: the CSS
  optimiser kept only `-webkit-backdrop-filter` of the pair. The prefixed
  declaration now comes first, so the standard one survives and text
  scrolling under the toolbar is blurred instead of showing through.

## [0.6.0] - 2026-11-18

User IR slots show the names of the loaded IR files, validated on a Pocket
Master with firmware V1.3.3. Container image:
`ghcr.io/fgbona/sonicake-pocket-master-editor:v0.6.0` (amd64 and arm64).

### Added

- User IR slots show the names of the IR files loaded on the pedal (for
  example "Marshal 80 (User IR 1)") in the chain, the IR card and its
  model list; an empty slot keeps its generic name. Read once on connect
  (query 12 20); `decodeSlotNames` also reads captured-profile slots
  (12 24), tested on the owner's real replies.

## [0.5.0] - 2026-11-18

Export and import presets as files, validated on a Pocket Master with
firmware V1.3.3. Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.5.0`
(amd64 and arm64).

### Added

- Export and import presets. Export re-reads the edit buffer from the pedal
  and downloads it as a `pocket-master-preset` JSON file with the raw dump,
  so settings the editor does not decode yet are kept. Import asks first,
  loads the file into the edit buffer with live-edit commands and checks it
  on the pedal; nothing is saved to a slot, and Revert brings back the
  preset you had. Foreign, damaged or unknown-model files are refused.

## [0.4.0] - 2026-11-18

Portuguese interface, the screen follows the pedal, a theme button and a
half-size container image. Validated on a Pocket Master with firmware V1.3.3.
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.4.0` (amd64 and arm64).

### Added

- The screen follows the pedal: knobs turned and blocks switched on the
  unit show up at once; a model or amp-mode change on the unit is re-read.
- Light/dark theme button in the toolbar. Without a choice the page
  follows the system; the choice is remembered in this browser and applied
  before the page paints.
- Portuguese (Brazil) interface. The language follows the browser (any pt
  locale gets Portuguese, everything else English), a PT/EN switch in the
  toolbar changes it, and the choice is remembered in this browser. The
  editor's own error and progress messages are translated; protocol
  details from the core (SysEx log labels, decoder errors) stay in
  English.
- App icon (favicon).

### Changed

- Container runtime is Alpine 3.23 with only Alpine's nodejs package (Node
  24, no npm, no yarn, apk removed), replacing distroless; sharp is dropped
  since image optimisation is off. Image layers go from 189 MB to about
  95 MB.
- Save… stays disabled until a preset was read from the pedal.
- The SysEx log and the chain view are memoised, so each incoming packet
  renders one log line instead of the whole page (selections during a
  backup were taking up to a second).

### Fixed

- The pedal acknowledges every edit too (14 08 00, seen on hardware); the
  link consumes those acknowledges and a selection or save waits for them,
  so a late edit acknowledge can never answer a preset operation.
- A packet whose index is outside its set no longer crashes reassembly.
- Short dump records are reported in words ("record 0x3003 is too short");
  the optional volume record may still be absent.
- A MIDI port that fails to send (cable pulled) rejects with a readable
  error and leaves no timer or listener behind, on all three send paths.

## [0.3.0] - 2026-11-18

Save to a preset slot, validated on a Pocket Master with firmware V1.3.3:
save with and without the target backup, and restore from a backup.
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.3.0` (amd64 and arm64).

### Added

- Save to a preset slot (phase 3). Save… opens a sheet with the target
  slot (P01..P50, with current names), the name (1..10 ASCII characters)
  and what will be overwritten. Before writing, the editor backs up the
  target slot (about 1 second) and puts your unsaved edits back on the
  loaded preset; then it saves, requires the pedal's acknowledge and
  checks the name and content of the slot. A "Don't back up before
  saving" checkbox skips the backup for one save; it is off every time
  the sheet opens. Backups are kept in the browser (last 20) and offered
  as JSON downloads when the save ends, also when it fails. A warning
  appears if the browser cannot keep them.
- A save is refused when the pedal's preset no longer matches the screen
  (knob turned on the unit) or uses a model the editor does not know.
- Backups panel: download any backup, import a backup file, and restore a
  slot from a backup (what the slot holds is backed up first). Settings
  the editor does not decode yet, such as the probable tempo, are not
  restored; the file keeps the raw dump. A restore always backs up the
  slot it overwrites.
- `packages/core`: selectPreset, savePreset, setPresetVolume,
  isPresetOperation, decodePresetNames, decodeAck, the Pedal interface
  and the saveToSlot and restoreFromBackup flows (plus backupAllSlots,
  not used by the editor yet), tested
  against a simulated pedal that applies real commands to real dumps.
- Web link: a third guarded send path for preset selections and
  user-slot saves. Every operation waits for its own acknowledge (the
  pedal acknowledges selections too, seen on hardware), so a late
  selection acknowledge can never be taken for the save's; nothing is
  re-sent.

### Changed

- Preset volume is a live edit and part of Revert.

## [0.2.0] - 2026-11-18

Live edit, validated on a Pocket Master with firmware V1.3.3: parameters,
block on/off, model changes, chain order, Revert (including knob turns made
on the unit) and preset changes from the footswitch.
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.2.0` (amd64 and arm64).

### Added

- Live edit (phase 2). A Live edit switch, off by default, turns the
  editor into a live controller of the pedal's edit buffer:
  - parameter sliders, switches and option lists, and block on/off;
  - model selection per block (AMP lists amp models; captured profiles
    are shown but not selectable);
  - chain reordering by drag and drop or arrow buttons, with
    DRV-AMP-IR-EQ moving as one group.
  Nothing is saved to a preset slot.
- Restore point and Revert: the first read of a preset is kept. Revert
  re-reads the pedal, so knob turns made on the unit are undone too, then
  sends only the edits needed to return to it (chain, then models, then
  on/off, then parameters).
- A preset switched on the pedal during live edit is detected from its
  notification and re-read, so edits never land on a preset the screen
  does not show.
- `packages/core`: command builders for chain, model, parameter, block
  on/off and amp mode, checked byte for byte against ~7400 captured
  commands; `isAllowedEdit` guard; `encodeValue`; `applyEdit`,
  `editToCommands`, `diffPresets`; `chainUnits` and `moveInChain`.
- Web link edit path: only live-edit commands pass, messages are spaced
  20 ms apart and a slider drag sends only its latest value.

### Changed

- GitHub Actions bumped: upload-artifact v7, download-artifact v8,
  login-action v4, build-push-action v7, setup-qemu-action v4 (the
  Dependabot updates, applied together and exercised by this release).
- After a model or chain change the editor re-reads the edit buffer, so
  the screen shows the defaults the pedal applied. A dump requested before
  the latest edit is discarded and read again, so sliders never jump back.
- A model code the catalog does not know is still applied and shown as
  hex instead of crashing the page.

## [0.1.1] - 2026-11-18

Hardened container and a release pipeline that tests what it publishes.
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.1.1` (amd64 and arm64).

### Added

- CI smoke test: every push and pull request builds the container image,
  starts it and checks with `scripts/smoke-test.sh` that the editor page,
  its static assets and the non-root user are in place.
- Release pipeline split into verify, publish, smoke and release jobs. The
  published image is pulled back and smoke-tested before `latest` moves and
  the GitHub release is created.

- CI lints the Dockerfile with hadolint, validates compose.yaml and scans
  the image with Trivy (fails on HIGH or CRITICAL issues that have a fix).
  The release pipeline scans the published image too.
- Dependabot for base-image digests, GitHub Actions and npm packages.

### Changed

- Container images are published for `linux/amd64` and `linux/arm64`, so
  the image runs on Apple Silicon and ARM servers.
- Hardened container image: base images pinned by digest, distroless
  Node 24 runtime (no shell, no package manager), root-owned read-only app
  files, unprivileged user 65532, Node-based health check, dependency
  install with `--ignore-scripts`, narrower build context.
- Hardened compose.yaml: read-only root filesystem with a small `/tmp`
  tmpfs, all capabilities dropped, `no-new-privileges`, init process,
  port bound to localhost, pid, memory and CPU limits, rotated logs.
- The smoke test runs the image with the same restrictions as compose.yaml
  and also checks the health check and a clean stop on SIGTERM.

## [0.1.0] - 2026-11-18

Read-only preview, validated on a Pocket Master with firmware V1.3.3.
Container image: `ghcr.io/fgbona/sonicake-pocket-master-editor:v0.1.0`.

### Added

- `packages/core`: Pocket Master SysEx protocol in TypeScript with no browser
  or MIDI dependency.
  - Framing: CRC-8/SMBus, nibble expansion, frame build and parse.
  - Multi-packet reassembly that never returns a partial reply.
  - Read-only guard (`isReadOnly`) that accepts only GET (`0x12`) queries.
  - Edit-buffer decoder: chain order, block on/off, model, parameters with
    kind, range and display text. Unknown effect codes render as hex.
  - Model catalog (9 blocks, 110 models), preset labels (P01..P50, F01..F50),
    and log labels for every SysEx message.
  - Tests on `node:test` against real captures: preset P08 from a V1.3.3 unit
    and the reference P34 dump.
- `apps/web`: read-only Next.js editor.
  - Lists MIDI ports and auto-selects the Pocket Master. Never preselects
    another device.
  - Reads the current preset and edit buffer and shows the signal chain and
    every parameter.
  - Logs every SysEx message sent and received, in hex, with time and label.
    Copy and Clear buttons.
  - Apple system fonts and system colors, light and dark mode.
  - Enables MIDI on load when the visitor already granted access.
  - Link tests: retry after a timeout, readable error after three tries,
    cancel on close, notifications not mistaken for replies.
- Container image: Next.js standalone server, multi-stage build that runs the
  tests, non-root user, health check. `compose.yaml` for local use.
- MIT license, NOTICE with third-party attribution, README, CONTRIBUTING, CI.
- Release workflow: a `v*.*.*` tag publishes the container image to GHCR and a
  GitHub release with this changelog's notes.

### Fixed

- Disconnecting during a read no longer sends more queries or flips the
  status back to Connected.
- Double-clicking Connect no longer opens two links on the same ports.
- An out-of-range preset index from the pedal shows an error instead of
  crashing the page.

[Unreleased]: https://github.com/fgbona/OpenSonicX/compare/v2.5.1...HEAD
[2.5.1]: https://github.com/fgbona/OpenSonicX/compare/v2.5.0...v2.5.1
[2.5.0]: https://github.com/fgbona/OpenSonicX/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/fgbona/OpenSonicX/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/fgbona/OpenSonicX/compare/v2.2.1...v2.3.0
[2.2.1]: https://github.com/fgbona/OpenSonicX/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/fgbona/OpenSonicX/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/fgbona/OpenSonicX/compare/v2.0.4...v2.1.0
[2.0.4]: https://github.com/fgbona/OpenSonicX/compare/v2.0.3...v2.0.4
[2.0.3]: https://github.com/fgbona/OpenSonicX/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/fgbona/OpenSonicX/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/fgbona/OpenSonicX/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/fgbona/OpenSonicX/compare/v1.11.0...v2.0.0
[1.11.0]: https://github.com/fgbona/OpenSonicX/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/fgbona/OpenSonicX/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/fgbona/OpenSonicX/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/fgbona/OpenSonicX/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/fgbona/OpenSonicX/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/fgbona/OpenSonicX/compare/v1.5.3...v1.6.0
[1.5.3]: https://github.com/fgbona/OpenSonicX/compare/v1.5.2...v1.5.3
[1.5.2]: https://github.com/fgbona/OpenSonicX/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/fgbona/OpenSonicX/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/fgbona/OpenSonicX/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/fgbona/OpenSonicX/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/fgbona/OpenSonicX/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/fgbona/OpenSonicX/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/fgbona/OpenSonicX/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/fgbona/OpenSonicX/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/fgbona/OpenSonicX/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/fgbona/OpenSonicX/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/fgbona/OpenSonicX/compare/v0.17.1...v1.0.0
[0.17.1]: https://github.com/fgbona/OpenSonicX/compare/v0.17.0...v0.17.1
[0.17.0]: https://github.com/fgbona/OpenSonicX/compare/v0.16.1...v0.17.0
[0.16.1]: https://github.com/fgbona/OpenSonicX/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/fgbona/OpenSonicX/compare/v0.15.1...v0.16.0
[0.15.1]: https://github.com/fgbona/OpenSonicX/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/fgbona/OpenSonicX/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/fgbona/OpenSonicX/compare/v0.13.8...v0.14.0
[0.13.8]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.7...v0.13.8
[0.13.7]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.6...v0.13.7
[0.13.6]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.5...v0.13.6
[0.13.5]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.4...v0.13.5
[0.13.4]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.3...v0.13.4
[0.13.3]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.2...v0.13.3
[0.13.2]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.1...v0.13.2
[0.13.1]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.13.0...v0.13.1
[0.13.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.12.3...v0.13.0
[0.12.3]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.12.2...v0.12.3
[0.12.2]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.12.1...v0.12.2
[0.12.1]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/fgbona/sonicake-pocket-master-editor/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/fgbona/sonicake-pocket-master-editor/releases/tag/v0.1.0
