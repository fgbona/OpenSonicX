import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMART_BOX_CHAT_TOOLS, runChatTool, chatCatalog, chatState, type ToneHost } from '../src/assistant/chat.ts';
import { buildInstructions } from '../src/assistant/instructions.ts';
import { catalog, modelsFor, smartBoxCatalog } from '../src/catalog.ts';
import { decodePreset, type Preset } from '../src/dump.ts';
import { applyEdit, editToCommands, type Edit } from '../src/edit.ts';
import { isSmartBoxWrite, SMART_BOX_WRITE_REFUSED } from '../src/profile.ts';
import { FakePedal } from './fake-pedal.ts';

const SLOTS = { irNames: [null, null, null, null, null], profileNames: [null, null, null, null, null] };
const KEYS = catalog.blocks.map((b) => b.key);

/** A Smart Box with the assistant on it: every edit is recorded, and its frames are kept for the allowlist check. */
function smartBoxHost() {
  let preset: Preset = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  const edits: Edit[] = [];
  const frames: Uint8Array[] = [];
  const host: ToneHost = {
    snapshot: () => ({ index: 8, name: 'SB TEST', preset, slots: SLOTS, modified: edits.length > 0, names: Array.from({ length: 100 }, (_, i) => `NAME ${i + 1}`) }),
    async applyEdits(list) {
      for (const e of list) {
        frames.push(...editToCommands(preset, e));
        preset = applyEdit(preset, e);
        edits.push(e);
      }
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'cancelled',
  };
  return { host, edits, frames };
}

/** Models the Pocket Master has and the Smart Box does not, per block. */
const pocketOnly = KEYS.flatMap((key) =>
  modelsFor(key)
    .filter((m) => !modelsFor(key, smartBoxCatalog).some((s) => s.code === m.code))
    .map((m) => ({ key, name: m.name })),
);
const smartOnly = KEYS.flatMap((key) =>
  modelsFor(key, smartBoxCatalog)
    .filter((m) => !modelsFor(key).some((p) => p.code === m.code))
    .map((m) => ({ key, name: m.name })),
);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('the catalog really differs, so the checks below mean something', () => {
  assert.ok(pocketOnly.length > 0, 'a Pocket Master-only model');
  assert.ok(smartOnly.length > 0, 'a Smart Box-only model');
});

test('the first message lists the Smart Box models, not the Pocket Master-only ones', () => {
  const { host } = smartBoxHost();
  for (const detail of ['compact', 'full'] as const) {
    const text = chatCatalog(host, detail);
    for (const { name } of smartOnly) assert.ok(text.includes(`- ${name}`), `${detail}: lists ${name}`);
    for (const { name } of pocketOnly) assert.ok(!text.includes(`- ${name}`), `${detail}: leaves out ${name}`);
  }
});

test("playing into an amp's FX return, the Smart Box catalog leaves the IR block's models out", () => {
  const { host } = smartBoxHost();
  for (const detail of ['compact', 'full'] as const) {
    assert.match(chatCatalog(host, detail), /(?:^|\n)IR models:\n/, detail);
    const text = chatCatalog({ ...host, rig: () => 'amp-return' }, detail);
    assert.doesNotMatch(text, /IR models:|User IR/, detail);
    assert.match(text, /(?:^|\n)AMP models:\n/, detail);
    assert.equal(/EQ bands -50\.\.50: ±12 is a gentle move\.\)$/.test(text), detail === 'full', detail);
  }
});

test('list_models answers with the Smart Box models of a block', async () => {
  const { host } = smartBoxHost();
  const amp = await runChatTool(host, 'list_models', { block: 'AMP' });
  assert.ok(amp.ok);
  for (const { name } of smartOnly.filter((m) => m.key === 'amp')) assert.ok(amp.text.includes(`- ${name}`), name);
  for (const { key, name } of pocketOnly.filter((m) => m.key === 'amp')) assert.ok(!amp.text.includes(`- ${name}`), `${key} ${name}`);
});

test('a model the Smart Box lacks is refused before anything is sent', async () => {
  for (const { key, name } of pocketOnly) {
    const { host, edits } = smartBoxHost();
    const r = await runChatTool(host, 'edit_preset', { changes: [{ kind: 'model', block: key, model: name }] });
    assert.equal(r.ok, false, `${key} ${name}`);
    assert.equal(edits.length, 0);
  }
});

test('a built Smart Box tone sends only frames on the Smart Box allowlist, and never a footswitch edit', async () => {
  const { host, edits, frames } = smartBoxHost();
  const changes = [
    ...KEYS.flatMap((key) =>
      smartOnly
        .filter((m) => m.key === key)
        .slice(0, 1)
        .map(({ name }) => ({ kind: 'model', block: key, model: name })),
    ),
    { kind: 'block', block: 'DLY', on: false },
    { kind: 'move', block: 'FX1', position: 5 },
    { kind: 'volume', value: 60 },
  ];
  const r = await runChatTool(host, 'edit_preset', { changes });
  assert.ok(r.ok, r.text);
  const knob = host.snapshot().preset.chain.find((b) => b.key === 'amp')!.params[0]!;
  assert.ok((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'parameter', block: 'AMP', parameter: knob.name, value: 40 }] })).ok);
  assert.ok(frames.length > 0);
  for (const f of frames) assert.ok(isSmartBoxWrite(f), `allowed: ${Array.from(f.slice(0, 12)).join(' ')}`);
  assert.ok(!edits.some((e) => e.kind === 'footswitch'), 'the assistant does not assign footswitches');
  const now = host.snapshot().preset;
  assert.equal(now.volume, 60);
  for (const b of now.chain)
    assert.ok(
      modelsFor(b.key, smartBoxCatalog).some((m) => m.code === b.code),
      `${b.label} holds a Smart Box model`,
    );
});

test('every Smart Box amp reaches the model with its character, so a style gets the right gain', () => {
  const { host } = smartBoxHost();
  const text = chatCatalog(host);
  for (const m of modelsFor('amp', smartBoxCatalog)) assert.match(text, new RegExp(`^- ${escapeRegExp(m.name)} \\(`, 'm'), `${m.name} has no character`);
  assert.match(text, /^- Brit 50 \([^)]*crunch[^)]*when cranked/m);
  assert.match(text, /^- Brit 800 \([^)]*crunch to high gain/m);
  assert.match(text, /^- Brit 900 \([^)]*more gain than Brit 800/m);
  assert.match(text, /^- Brit 900 \([^)]*high gain/m);
  assert.match(text, /^- Doctor CL \([^)]*[Cc]lean/m);
});

const SMART_BOX_TOOL_NAMES = SMART_BOX_CHAT_TOOLS.map((t) => t.name);

test('the instructions name the pedal the preset comes from', () => {
  for (const detail of ['compact', 'full'] as const) {
    const text = buildInstructions('smart-box', SMART_BOX_TOOL_NAMES, detail);
    assert.match(text, /^<role>\nYou are the tone assistant of an editor for the Sonicake Smart Box guitar pedal\./);
    assert.doesNotMatch(text, /Pocket Master/);
    assert.equal(text.replace('Smart Box', 'Pocket Master'), buildInstructions('pocket-master', SMART_BOX_TOOL_NAMES, detail), 'the same rules on both');
  }
});

test('the Smart Box first message stays well under what it was (20,023 characters before the shared compaction) for a free Groq minute', () => {
  const { host } = smartBoxHost();
  // The Smart Box's own tools: edit_preset also takes its BPM and footswitch changes.
  const total = buildInstructions('smart-box', SMART_BOX_TOOL_NAMES, 'compact').length + JSON.stringify(SMART_BOX_CHAT_TOOLS).length + chatCatalog(host).length + chatState(host).length;
  // Groq's free plan: 8,000 tokens a minute including the 2,500 the answer may use. The Pocket Master's
  // limit is 15,500; the Smart Box lists more models (FX, amps), so its ceiling is higher but never above today's size.
  assert.ok(total < 17_500, `first request is ${total} characters`);
});

test('the Smart Box takes BPM and footswitch changes, each frame on its allowlist', async () => {
  const { host, edits, frames } = smartBoxHost();
  const r = await runChatTool(host, 'edit_preset', {
    changes: [
      { kind: 'bpm', value: 120 },
      { kind: 'footswitch', footswitch: 'FS2', block: 'DLY', on: true },
    ],
  });
  assert.equal(r.ok, true, r.text);
  assert.deepEqual(
    edits.map((e) => e.kind),
    ['bpm', 'footswitch'],
  );
  assert.equal(host.snapshot().preset.bpm, 120);
  assert.ok(frames.length > 0 && frames.every(isSmartBoxWrite), 'every frame is one the Smart Box takes');
  assert.match((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'bpm', value: 300 }] })).text, /^Error: /);
  assert.match((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'footswitch', footswitch: 'FS3', block: 'DLY', on: true }] })).text, /^Error: footswitch must be FS1 or FS2/);
  assert.match(JSON.stringify(SMART_BOX_CHAT_TOOLS), /"bpm"/);
});

test("a write the editor's allowlist refuses comes back to the model as a clear tool error, nothing bypassed", async () => {
  const { host } = smartBoxHost();
  const refusing: ToneHost = {
    ...host,
    async applyEdits() {
      // What the editor does when a step needs a write off the allowlist (usePocketMaster send()).
      throw new Error(`${SMART_BOX_WRITE_REFUSED} Refused: DLY FS2.`);
    },
  };
  const r = await runChatTool(refusing, 'edit_preset', { changes: [{ kind: 'footswitch', footswitch: 'FS2', block: 'DLY', on: true }] });
  assert.equal(r.ok, false);
  assert.equal(r.text, `Error: ${SMART_BOX_WRITE_REFUSED} Refused: DLY FS2.`);
});
