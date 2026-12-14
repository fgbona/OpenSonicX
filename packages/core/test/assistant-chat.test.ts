import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHAT_TOOLS, SMART_BOX_CHAT_TOOLS, chatCatalog, chatState, chatTools, runChatTool, type JsonSchema, type ToneHost } from '../src/assistant/chat.ts';
import { buildInstructions } from '../src/assistant/instructions.ts';
import { chatReport } from '../src/assistant/rig.ts';
import { decodePreset, type Preset } from '../src/dump.ts';
import { applyEdit, type Edit } from '../src/edit.ts';
import { realP08 } from './fake-pedal.ts';
import { shape, type Schema } from './schema-shape.ts';

const SLOTS = { irNames: ['Mesa OS', null, null, null, null], profileNames: ['Randall SA', null, null, null, null] };

/** The editor as the chat sees it: P08 loaded, every call recorded. */
function fakeHost(options: { select?: boolean; save?: 'saved' | 'cancelled'; refuseEdits?: string } = {}) {
  const calls: string[] = [];
  let preset: Preset = decodePreset(realP08());
  const history: Preset[] = [];
  const host: ToneHost = {
    snapshot: () => ({ index: 7, name: 'IRON-RHY', preset, slots: SLOTS, modified: history.length > 0, names: Array.from({ length: 100 }, (_, i) => `NAME ${i + 1}`) }),
    async applyEdits(edits: readonly Edit[]) {
      if (options.refuseEdits) throw new Error(options.refuseEdits);
      calls.push(`edits ${edits.map((e) => e.kind).join(',')}`);
      history.push(preset);
      preset = edits.reduce(applyEdit, preset);
    },
    async undo() {
      calls.push('undo');
      const last = history.pop();
      if (!last) return false;
      preset = last;
      return true;
    },
    async revert() {
      calls.push('revert');
      preset = history[0] ?? preset;
      history.length = 0;
    },
    async selectPreset(index) {
      calls.push(`select ${index}`);
      return options.select ?? true;
    },
    async proposeSave(index, name) {
      calls.push(`propose ${index} ${name}`);
      return options.save ?? 'saved';
    },
  };
  return { host, calls };
}

test('edit_preset applies every change at once and answers with the preset as it is now', async () => {
  const { host, calls } = fakeHost();
  const r = await runChatTool(host, 'edit_preset', {
    changes: [
      { kind: 'model', block: 'amp', model: 'Calif DualM' },
      { kind: 'parameter', block: 'amp', parameter: 'gain', value: 70 },
    ],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(calls, ['edits model,param']);
  assert.match(r.text, /AMP +on +Calif DualM: Gain 70/);
});

test('a bad change list sends nothing, and says what was wrong', async () => {
  const { host, calls } = fakeHost();
  const r = await runChatTool(host, 'edit_preset', {
    changes: [
      { kind: 'parameter', block: 'amp', parameter: 'gain', value: 70 },
      { kind: 'model', block: 'amp', model: 'No Such Amp' },
    ],
  });
  assert.equal(r.ok, false);
  assert.match(r.text, /No Such Amp/i);
  assert.deepEqual(calls, []);
});

test('the editor refusing an edit (live edit off) comes back as a tool error', async () => {
  const { host } = fakeHost({ refuseEdits: 'Live edit is off: the person must turn it on.' });
  const r = await runChatTool(host, 'edit_preset', { changes: [{ kind: 'volume', value: 50 }] });
  assert.deepEqual(r, { ok: false, text: 'Error: Live edit is off: the person must turn it on.' });
});

test("save_preset only proposes: the editor's dialog decides", async () => {
  const saved = fakeHost();
  assert.equal((await runChatTool(saved.host, 'save_preset', { slot: 'P45', name: 'BLACK ALB' })).ok, true);
  assert.deepEqual(saved.calls, ['propose 44 BLACK ALB']);
  const cancelled = await runChatTool(fakeHost({ save: 'cancelled' }).host, 'save_preset', { slot: 'p45', name: 'BLACK ALB' });
  assert.match(cancelled.text, /did not save/);
  assert.equal((await runChatTool(fakeHost().host, 'save_preset', { slot: 'F01', name: 'X' })).ok, false, 'factory slots cannot be saved');
});

test('select_preset goes through the editor, which may keep the current preset', async () => {
  const yes = fakeHost();
  assert.equal((await runChatTool(yes.host, 'select_preset', { preset: 'P10' })).ok, true);
  assert.deepEqual(yes.calls, ['select 9']);
  const no = await runChatTool(fakeHost({ select: false }).host, 'select_preset', { preset: 'P10' });
  assert.deepEqual(no.ok, false);
  assert.match(no.text, /kept the current preset/);
});

test('undo, revert and the read tools', async () => {
  const { host } = fakeHost();
  assert.match((await runChatTool(host, 'undo_edit', {})).text, /Nothing to undo/);
  await runChatTool(host, 'edit_preset', { changes: [{ kind: 'volume', value: 50 }] });
  assert.match((await runChatTool(host, 'undo_edit', {})).text, /volume 65/);
  assert.match((await runChatTool(host, 'get_preset', {})).text, /^P08 "IRON-RHY"/);
  assert.match((await runChatTool(host, 'list_presets', {})).text, /^P01 NAME 1\nP02 NAME 2/);
  assert.match((await runChatTool(host, 'list_models', { block: 'drv' })).text, /^DRV models:/);
  assert.equal((await runChatTool(host, 'revert_preset', {})).ok, true);
});

test('unknown tools and malformed arguments are errors the model can read, never throws', async () => {
  const { host } = fakeHost();
  assert.deepEqual(await runChatTool(host, 'format_disk', {}), { ok: false, text: 'Error: unknown tool format_disk' });
  assert.equal((await runChatTool(host, 'edit_preset', { changes: 'louder' })).ok, false);
  assert.equal((await runChatTool(host, 'save_preset', { slot: 'P45' })).ok, false);
  assert.equal((await runChatTool(host, 'edit_preset', null)).ok, false);
});

test('tools shared with the MCP server take the same parameters as its frozen contract', () => {
  const contract: Record<string, string> = JSON.parse(readFileSync(new URL('../../../apps/mcp/test/fixtures/tool-contract.json', import.meta.url), 'utf8'));
  // Chat-only: saving as a proposal.
  const CHAT_ONLY = ['save_preset'];
  const shared = CHAT_TOOLS.filter((t) => !CHAT_ONLY.includes(t.name));
  assert.deepEqual(shared.map((t) => t.name).sort(), ['edit_preset', 'get_preset', 'list_models', 'list_presets', 'revert_preset', 'select_preset', 'undo_edit']);
  // Chat-only too: the optional tone_plan, which nothing reads. Every call the contract allows is still valid here.
  const { tone_plan: plan, ...rest } = CHAT_TOOLS.find((t) => t.name === 'edit_preset')!.parameters.properties!;
  assert.ok(plan);
  const parameters = (t: (typeof CHAT_TOOLS)[number]): JsonSchema => (t.name === 'edit_preset' ? { ...t.parameters, properties: rest } : t.parameters);
  for (const t of shared) assert.equal(shape(parameters(t) as Schema), contract[t.name], t.name);
  assert.equal(shape(CHAT_TOOLS.find((t) => t.name === 'save_preset')!.parameters as Schema), '{ slot: string, name: string }');
});

test("the first message carries the preset and every block's models, so a tone takes few requests", () => {
  const { host } = fakeHost();
  assert.match(chatState(host), /^Loaded preset:\nP08 "IRON-RHY"/);
  const text = chatCatalog(host);
  for (const label of ['NR', 'DRV', 'AMP', 'IR', 'RVB']) assert.match(text, new RegExp(`(?:^|\\n)${label} models:\\n`));
  assert.doesNotMatch(text, /Loaded preset|IRON-RHY/, 'the catalog is stable: nothing of the preset in it');
});

test('a preset loaded during a reply makes the change tools refuse, until the model looks again', async () => {
  const { host, calls } = fakeHost();
  const guard = { index: 7 };
  const snap = host.snapshot;
  host.snapshot = () => ({ ...snap(), index: 9, name: 'THR-CLEAN' }); // the person loaded P10 meanwhile
  for (const [tool, args] of [
    ['edit_preset', { changes: [{ kind: 'volume', value: 50 }] }],
    ['undo_edit', {}],
    ['revert_preset', {}],
    ['save_preset', { slot: 'P45', name: 'X' }],
  ] as const) {
    const r = await runChatTool(host, tool, args, guard);
    assert.equal(r.ok, false, tool);
    assert.match(r.text, /preset changed to P10/);
  }
  assert.deepEqual(calls, []);
  assert.match((await runChatTool(host, 'get_preset', {}, guard)).text, /^P10 "THR-CLEAN"/);
  assert.equal((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'volume', value: 50 }] }, guard)).ok, true, 'looking again moves the guard');
});

test('loading a preset through the tool moves the guard to it', async () => {
  const { host } = fakeHost();
  const guard = { index: 7 };
  await runChatTool(host, 'select_preset', { preset: 'P10' }, guard);
  assert.equal(guard.index, 7, 'the fake host stays on P08, so the guard follows what is loaded');
});

test('changing a block that stays off says it is not heard, so the model can turn it on', async () => {
  const { host } = fakeHost();
  const off = await runChatTool(host, 'edit_preset', { changes: [{ kind: 'parameter', block: 'dly', parameter: 'mix', value: 30 }] });
  assert.match(off.text, /Note: DLY is off, so these changes are not heard\. Turn it on if it should be heard\./);
  const on = await runChatTool(fakeHost().host, 'edit_preset', {
    changes: [
      { kind: 'parameter', block: 'dly', parameter: 'mix', value: 30 },
      { kind: 'block', block: 'dly', on: true },
    ],
  });
  assert.doesNotMatch(on.text, /Note:/);
});

test('the first message fits a free Groq minute: models are listed compactly, with what they are based on', () => {
  const { host } = fakeHost();
  const context = chatCatalog(host);
  assert.match(context, /^- A-Chorus \(Arion SCH-1 Stereo Chorus\): Depth, Rate 0\.1\.\.10 Hz, Tone$/m);
  assert.match(context, /^- Brit 800 \(Marshall JCM800; crunch to high gain; Classic 80s Marshall hard rock crunch to high gain when cranked\)$/m);
  assert.match(context, /^- Halen 51 \(Peavey 5150, Lead channel; high gain\): /m);
  assert.match(context, /^- Dark Twin \(Fender '65 Twin Reverb; clean\): /m);
  assert.doesNotMatch(context, /Chorus with depth, rate and tone/, 'descriptions are left to list_models');
  // Groq's free plan allows 8,000 tokens a minute, counting the answer it may write (2,500 at most,
  // apps/web/lib/groq.ts). 15,500 characters of names, numbers and JSON are about 4,500 tokens.
  const instructions = buildInstructions(
    'pocket-master',
    CHAT_TOOLS.map((t) => t.name),
    'compact',
  );
  const total = instructions.length + JSON.stringify(CHAT_TOOLS).length + context.length + chatState(host).length;
  assert.ok(total < 15_500, `first request is ${total} characters`);
});

test('a paid request can carry the full model descriptions and the worked examples', () => {
  const { host } = fakeHost();
  assert.doesNotMatch(chatCatalog(host), /Chorus with depth, rate and tone/);
  assert.match(chatCatalog(host, 'full'), /A-Chorus: based on Arion SCH-1 Stereo Chorus\. Chorus with depth, rate and tone\./);
  const names = CHAT_TOOLS.map((t) => t.name);
  assert.match(buildInstructions('pocket-master', names, 'full'), /<examples>/);
  assert.doesNotMatch(buildInstructions('pocket-master', names, 'compact'), /<examples>/);
});

test("the state says where the person plays when they play into an amp's FX return, and nothing otherwise", () => {
  const { host } = fakeHost();
  assert.doesNotMatch(chatState(host), /How the person plays/);
  assert.doesNotMatch(chatState({ ...host, rig: () => 'full' }), /How the person plays/);
  assert.match(chatState({ ...host, rig: () => 'amp-return' }), /^How the person plays: into a real amp's FX return[^\n]*no CAB or IR/);
  assert.doesNotMatch(chatCatalog({ ...host, rig: () => 'amp-return' }), /How the person plays/, 'the rig is state, not catalog');
});

test("playing into an amp's FX return, the catalog leaves the IR block's models out; list_models still has them", async () => {
  const { host } = fakeHost();
  const intoAmp: ToneHost = { ...host, rig: () => 'amp-return' };
  for (const detail of ['compact', 'full'] as const) {
    assert.match(chatCatalog(host, detail), /(?:^|\n)IR models:\n/, `${detail}: no rig set`);
    assert.match(chatCatalog({ ...host, rig: () => 'full' }, detail), /(?:^|\n)IR models:\n/, `${detail}: full rig`);
    const text = chatCatalog(intoAmp, detail);
    assert.doesNotMatch(text, /IR models:|TWD 1x8|User IR/, detail);
    for (const label of ['NR', 'DRV', 'AMP', 'EQ', 'RVB']) assert.match(text, new RegExp(`(?:^|\\n)${label} models:\\n`), `${detail}: ${label} stays`);
  }
  assert.match((await runChatTool(intoAmp, 'list_models', { block: 'IR' })).text, /^IR models:\n/);
});

test('the full catalog carries the range note that applies to what it lists; the compact one stays as it was', () => {
  const { host } = fakeHost();
  assert.match(chatCatalog(host, 'full'), /\n\n\(EQ bands -50\.\.50: ±12 is a gentle move\.\)$/);
  assert.doesNotMatch(chatCatalog(host, 'full'), /Feedback -100|Low Cut 19/, 'no note for a range this pedal does not have');
  assert.doesNotMatch(chatCatalog(host), /EQ bands/, 'a free plan has no room for it, and the instructions say it');
});

test("the state lists the person's captured profiles and IR files by the names edit_preset takes; empty slots are left out", () => {
  const { host } = fakeHost();
  const state = chatState(host);
  assert.match(state, /Your captured profiles \(AMP models\):\n- Randall SA \(profile 1\)(\n\n|$)/);
  assert.match(state, /Your IRs \(IR models\):\n- Mesa OS \(User IR 1\)(\n\n|$)/);
  const none = { irNames: [null, null, null, null, null], profileNames: null };
  assert.doesNotMatch(chatState({ ...host, snapshot: () => ({ ...host.snapshot(), slots: none }) }), /Your captured profiles|Your IRs/);
});

test('the state warns about an IR that is already on when playing into an amp return, and only then', async () => {
  const { host } = fakeHost();
  const intoAmp: ToneHost = { ...host, rig: () => 'amp-return' };
  const WARNING = /This preset has a CAB\/IR on while the person plays into an amp's FX return; turn it off unless they ask to keep it\./;
  assert.equal(host.snapshot().preset.chain.find((b) => b.key === 'ir')?.on, true);
  assert.match(chatState(intoAmp), WARNING);
  assert.doesNotMatch(chatState(host), WARNING, 'no rig set');
  assert.doesNotMatch(chatState({ ...host, rig: () => 'full' }), WARNING, 'full rig');
  await runChatTool(host, 'edit_preset', { changes: [{ kind: 'block', block: 'ir', on: false }] });
  assert.doesNotMatch(chatState(intoAmp), WARNING, 'the IR is off');
  assert.match(chatState(intoAmp), /How the person plays/);
});

test('the report for an outside client says the rig, warns about the IR on, and gives the gear; a full rig by default', () => {
  const { host } = fakeHost();
  const report = chatReport({ ...host, rig: () => 'amp-return', gear: () => 'Les Paul' }, 'Set in the editor.');
  assert.match(report, /^How the person plays: into a real amp's FX return.*turn it off unless they ask to keep it\. Set in the editor\.$/m);
  assert.match(report, /^Player's gear: Les Paul$/m);
  assert.match(chatReport(host), /^How the person plays: full rig/);
  assert.match(chatReport(host), /Player's gear: not given/);
});

test("the compact context adds an amp's sentence only when it says more than its tag, and shares what FX2 repeats from FX1", () => {
  const { host } = fakeHost();
  const context = chatCatalog(host);
  assert.match(context, /^- Brit 50JP \([^)]*when cranked/m);
  assert.doesNotMatch(context, /Saturated 90s/, 'a sentence that only repeats the tag is left out');
  assert.match(context, /^Also these FX1 models, same parameters: COMP 1,/m);
  assert.match(context, /AMP models:\n\(parameters Gain, Pres, Vol, Bass, Middle, Treble unless listed\)\n/);
  assert.doesNotMatch(context, /^- Boost \(.*\n(?:.*\n)*FX2 models:(?:.*\n)*- Boost /m, "FX2 does not list FX1's models again");
});

test('edit_preset checks every change and returns all the bad ones in one error, sending nothing', async () => {
  const { host, calls } = fakeHost();
  const r = await runChatTool(host, 'edit_preset', {
    changes: [
      { kind: 'parameter', block: 'amp', parameter: 'Gain', value: 70 },
      { kind: 'model', block: 'amp', model: 'No Such Amp' },
      { kind: 'parameter', block: 'drv', parameter: 'Nope', value: 10 },
      { kind: 'volume', value: 500 },
    ],
  });
  assert.equal(r.ok, false);
  assert.match(r.text, /^Error: 3 of 4 changes failed, so nothing was sent; fix them and resend the whole list:\n/);
  assert.match(r.text, /\n- change 2: No AMP model "No Such Amp"/);
  assert.match(r.text, /\n- change 3: .*"Nope"/);
  assert.match(r.text, /\n- change 4: volume must be an integer 0\.\.100/);
  assert.deepEqual(calls, [], 'nothing reached the editor');
  // One change keeps its plain error, as before.
  assert.match((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'model', block: 'amp', model: 'No Such Amp' }] })).text, /^Error: No AMP model "No Such Amp"/);
});

test('list_models: the first message picks from its own list, later turns look every block up in one call', async () => {
  const tool = CHAT_TOOLS.find((t) => t.name === 'list_models')!;
  assert.match(tool.description, /The first message lists them: pick from it\. Later messages: call it once with every block to change\./);
  // Read on the first message too: a bare "call it before changing a model" sent the Smart Box into a lookup a request.
  assert.doesNotMatch(tool.description, /call it before changing a model/);
  const { host } = fakeHost();
  const both = (await runChatTool(host, 'list_models', { block: 'AMP, drv, AMP' })).text;
  assert.match(both, /^AMP models:/);
  assert.match(both, /\n\nDRV models:/);
  assert.equal(both.match(/AMP models:/g)?.length, 1, 'a block named twice is listed once');
});

test('a select value may come as its index in text ("2"), as models often send it', async () => {
  const { host } = fakeHost();
  const r = await runChatTool(host, 'edit_preset', {
    changes: [
      { kind: 'model', block: 'fx1', model: 'AC G' },
      { kind: 'parameter', block: 'fx1', parameter: 'Mode', value: '2' },
    ],
  });
  assert.equal(r.ok, true, r.text);
  assert.match(r.text, /Mode Enhanced/);
  const bad = await runChatTool(host, 'edit_preset', { changes: [{ kind: 'parameter', block: 'fx1', parameter: 'Mode', value: '9' }] });
  assert.match(bad.text, /^Error: Mode options: Standard, Jumbo, Enhanced, Piezo/);
});

test('BPM and footswitch changes are Smart Box only: the Pocket Master refuses them as a tool error', async () => {
  const { host, calls } = fakeHost();
  assert.match((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'bpm', value: 120 }] })).text, /^Error: BPM changes are Smart Box only/);
  assert.match((await runChatTool(host, 'edit_preset', { changes: [{ kind: 'footswitch', footswitch: 'FS1', block: 'DLY', on: true }] })).text, /^Error: footswitch changes are Smart Box only/);
  assert.deepEqual(calls, []);
  assert.equal(chatTools('pocket-master'), CHAT_TOOLS, 'the Pocket Master keeps the frozen contract');
  assert.doesNotMatch(JSON.stringify(CHAT_TOOLS), /"bpm"/);
});

test('playing into an amp return, edit_preset refuses to turn the IR on and sends nothing', async () => {
  const { host, calls } = fakeHost();
  await runChatTool(host, 'edit_preset', { changes: [{ kind: 'block', block: 'ir', on: false }] });
  const intoAmp: ToneHost = { ...host, rig: () => 'amp-return' };
  const turnOn = {
    changes: [
      { kind: 'parameter', block: 'amp', parameter: 'gain', value: 70 },
      { kind: 'block', block: 'ir', on: true },
    ],
  };
  const r = await runChatTool(intoAmp, 'edit_preset', turnOn);
  assert.equal(r.ok, false);
  assert.match(r.text, /FX return.*CAB\/IR must stay off/);
  assert.deepEqual(calls, ['edits on']);
  // Tuning the off IR is still allowed, and the same change goes through on the full rig.
  assert.equal((await runChatTool(intoAmp, 'edit_preset', { changes: [{ kind: 'parameter', block: 'ir', parameter: 'vol', value: 40 }] })).ok, true);
  assert.equal((await runChatTool({ ...host, rig: () => 'full' }, 'edit_preset', turnOn)).ok, true);
});

test('playing into an amp return, edit_preset refuses to change the model of an IR that is on; the rest of the preset stays editable', async () => {
  const { host, calls } = fakeHost();
  const swap = { changes: [{ kind: 'model', block: 'ir', model: 'Mesa OS' }] };
  const intoAmp: ToneHost = { ...host, rig: () => 'amp-return' };
  const refused = await runChatTool(intoAmp, 'edit_preset', swap);
  assert.equal(refused.ok, false);
  assert.match(refused.text, /FX return.*CAB\/IR must stay off/);
  assert.deepEqual(calls, [], 'nothing sent');
  // The IR is not turned off for the person, and changes that leave it alone still go through.
  assert.equal((await runChatTool(intoAmp, 'edit_preset', { changes: [{ kind: 'parameter', block: 'amp', parameter: 'gain', value: 70 }] })).ok, true);
  assert.equal(host.snapshot().preset.chain.find((b) => b.key === 'ir')?.on, true);
  assert.equal((await runChatTool({ ...host, rig: () => 'full' }, 'edit_preset', swap)).ok, true, 'full rig: allowed');
  assert.equal((await runChatTool(host, 'edit_preset', swap)).ok, true, 'no rig set: allowed');
});

test('playing into an amp return, the model of an IR that is off may change', async () => {
  const { host } = fakeHost();
  await runChatTool(host, 'edit_preset', { changes: [{ kind: 'block', block: 'ir', on: false }] });
  const r = await runChatTool({ ...host, rig: () => 'amp-return' }, 'edit_preset', { changes: [{ kind: 'model', block: 'ir', model: 'Mesa OS' }] });
  assert.equal(r.ok, true);
});

test('tone_plan is the first property of edit_preset on both pedals, optional, and nothing reads it', async () => {
  for (const tools of [CHAT_TOOLS, SMART_BOX_CHAT_TOOLS]) {
    const { properties, required } = tools.find((t) => t.name === 'edit_preset')!.parameters;
    assert.deepEqual(Object.keys(properties!), ['tone_plan', 'changes']);
    assert.deepEqual(required, ['changes']);
    assert.deepEqual(Object.keys(properties!.tone_plan!.properties!), ['reference', 'approximation', 'gain_strategy']);
    assert.match(properties!.tone_plan!.description!, /fill this first/);
  }
  const changes = [{ kind: 'parameter', block: 'amp', parameter: 'gain', value: 70 }];
  const plain = await runChatTool(fakeHost().host, 'edit_preset', { changes });
  for (const tone_plan of [{ reference: 'boosted British stack', approximation: 'Brit 800', gain_strategy: 'amp gain' }, {}, 'anything', 7, null]) {
    const { host, calls } = fakeHost();
    assert.deepEqual(await runChatTool(host, 'edit_preset', { tone_plan, changes }), plain, JSON.stringify(tone_plan));
    assert.deepEqual(calls, ['edits param']);
  }
});
