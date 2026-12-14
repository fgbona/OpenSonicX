import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_TOOLS, SMART_BOX_CHAT_TOOLS, chatCatalog, runChatTool, type ToneHost } from '../src/assistant/chat.ts';
import { INSTRUCTIONS_MAX, buildInstructions, toneExamples } from '../src/assistant/instructions.ts';
import { TONE_APPROXIMATION, TONE_STYLE_GUIDE, toneStyleLines, type TonePedal } from '../src/assistant/style.ts';
import { decodePreset, type Preset } from '../src/dump.ts';
import { applyEdit } from '../src/edit.ts';
import { FakePedal } from './fake-pedal.ts';

/** The tools each pedal's chat offers (the Matribox's are apps/web/lib/matriboxAgent.ts's, by name). */
const TOOLS: Readonly<Record<TonePedal, readonly string[]>> = {
  'pocket-master': CHAT_TOOLS.map((t) => t.name),
  'smart-box': SMART_BOX_CHAT_TOOLS.map((t) => t.name),
  matribox: ['get_preset', 'list_models', 'build_tone', 'edit_preset', 'get_controls', 'set_controls', 'undo_edit', 'save_preset', 'list_clones', 'search_tone3000', 'upload_clone', 'set_drums'],
};
const PEDALS = Object.keys(TOOLS) as TonePedal[];
const EVERY_TOOL = [...new Set(Object.values(TOOLS).flat()), 'list_presets', 'revert_preset', 'select_preset'];
const SECTIONS = ['role', 'rig_rules', 'tone_engineering', 'approximation', 'examples', 'output'];
const full = (pedal: TonePedal) => buildInstructions(pedal, TOOLS[pedal], 'full');
const named = (text: string) => EVERY_TOOL.filter((name) => new RegExp(`\\b${name}\\b`).test(text));

function pocketHost(pedal: 'pocket-master' | 'smart-box', rig: 'full' | 'amp-return' = 'full') {
  let preset: Preset = decodePreset(new FakePedal({ smartBox: pedal === 'smart-box' }).editBuffer, pedal);
  const host: ToneHost = {
    snapshot: () => ({ index: 8, name: 'TEST', preset, slots: { irNames: [], profileNames: [] }, modified: false, names: [] }),
    applyEdits: async (edits) => {
      preset = edits.reduce(applyEdit, preset);
    },
    undo: async () => false,
    revert: async () => undefined,
    selectPreset: async () => true,
    proposeSave: async () => 'cancelled',
    rig: () => rig,
  };
  return host;
}

test('the instructions are six short tagged sections, in order, each closed', () => {
  for (const pedal of PEDALS) {
    const text = full(pedal);
    const opened = [...text.matchAll(/^<([a-z_]+)>$/gm)].map((m) => m[1]);
    assert.deepEqual(opened, SECTIONS, pedal);
    assert.deepEqual(
      [...text.matchAll(/^<\/([a-z_]+)>$/gm)].map((m) => m[1]),
      SECTIONS,
      pedal,
    );
  }
});

test('the instructions fit 4,500 characters on every pedal, examples included', (t) => {
  const rows = ['pedal: full / compact characters'];
  for (const pedal of PEDALS) {
    const [whole, compact] = [full(pedal), buildInstructions(pedal, TOOLS[pedal], 'compact')];
    rows.push(`${pedal}: ${whole.length} / ${compact.length}`);
    assert.equal(INSTRUCTIONS_MAX, 4500);
    assert.ok(whole.length <= INSTRUCTIONS_MAX, `${pedal}: ${whole.length} characters`);
    assert.ok(compact.length < whole.length, `${pedal}: a free plan's instructions are the shorter ones`);
  }
  t.diagnostic(rows.join('\n'));
});

test('a free plan gets the same rules without the examples, which its tokens a minute have no room for', () => {
  for (const pedal of PEDALS) {
    const compact = buildInstructions(pedal, TOOLS[pedal], 'compact');
    assert.doesNotMatch(compact, /<examples>|tone_plan/, pedal);
    for (const section of SECTIONS.filter((s) => s !== 'examples')) assert.ok(compact.includes(`<${section}>`), `${pedal}: ${section}`);
    for (const line of toneStyleLines(pedal)) assert.ok(compact.includes(line), `${pedal}: ${line}`);
  }
});

test('no instruction states what an artist used: styles and gear only (D4)', () => {
  // A denylist of famous players and bands; the gear makers a catalog names (Marshall, Mesa) are fine.
  const ARTISTS =
    /van halen|slash|hendrix|clapton|gilmour|pink floyd|metallica|hetfield|hammett|iron maiden|adrian smith|dave murray|satriani|vai\b|malmsteen|santana|knopfler|brian may|queen\b|angus|ac\/dc|led zeppelin|jimmy page|srv|stevie ray|john mayer|petrucci|dream theater|dimebag|pantera|randy rhoads|ozzy|zakk|nirvana|cobain|the edge|u2\b|b\.?b\.? king|eric johnson|guns n|megadeth|mustaine|black sabbath|iommi|deep purple|blackmore|gary moore|frusciante|kirk\b|eddie\b/i;
  for (const pedal of PEDALS) for (const detail of ['full', 'compact'] as const) assert.doesNotMatch(buildInstructions(pedal, TOOLS[pedal], detail), ARTISTS, `${pedal} ${detail}`);
  assert.doesNotMatch(TONE_STYLE_GUIDE, ARTISTS);
});

test("a request that names a record, song or player starts from that recording's real rig, on every pedal and plan", () => {
  // Requests by reference are the main use: the model recalls the rig itself; the instructions state no rig of anyone's (D4).
  const RECALL = "When the request names a record, song or player, first recall that recording's real rig (guitar/pickups, amp and channel, cabinet, pedals in order) and build from it.";
  for (const pedal of PEDALS)
    for (const detail of ['full', 'compact'] as const) {
      const text = buildInstructions(pedal, TOOLS[pedal], detail);
      const role = text.slice(0, text.indexOf('</role>'));
      assert.ok(role.includes(RECALL), `${pedal} ${detail}`);
      assert.ok(buildInstructions(pedal, [], detail).includes(RECALL), `${pedal} ${detail}: it needs no tool`);
    }
});

test('one rule for how long the answer is: three to five sentences, in the language the request names', () => {
  const LENGTH_RULE = /\b(?:one|two|three|four|five|\d+)(?:\s+(?:to|or|-)\s+(?:one|two|three|four|five|six|\d+))?\s+(?:short\s+)?(?:sentences?|paragraphs?|lines?)\b/gi;
  for (const pedal of PEDALS)
    for (const detail of ['full', 'compact'] as const) {
      const text = buildInstructions(pedal, TOOLS[pedal], detail);
      assert.deepEqual(
        (text.match(LENGTH_RULE) ?? []).map((m) => m.toLowerCase()),
        ['three to five short sentences'],
        `${pedal} ${detail}`,
      );
      assert.match(text, /in the language the request names/);
      assert.doesNotMatch(text, /language the person writes in/);
    }
});

test('the instructions name only the tools they are given', () => {
  for (const pedal of PEDALS) {
    for (const detail of ['full', 'compact'] as const) {
      const all = named(buildInstructions(pedal, TOOLS[pedal], detail));
      assert.deepEqual(
        all.filter((name) => !TOOLS[pedal].includes(name)),
        [],
        `${pedal} ${detail}: only its own tools`,
      );
      // Take each tool away in turn: nothing may still name it.
      for (const gone of TOOLS[pedal]) {
        const text = buildInstructions(
          pedal,
          TOOLS[pedal].filter((name) => name !== gone),
          detail,
        );
        assert.ok(!named(text).includes(gone), `${pedal} ${detail}: still names ${gone}`);
      }
      assert.deepEqual(named(buildInstructions(pedal, [], detail)), [], `${pedal} ${detail}: no tools, none named`);
    }
  }
  assert.match(full('matribox'), /search_tone3000/);
  assert.match(full('matribox'), /upload_clone/);
});

test('a NAM capture is proposed only where the tool for it exists', () => {
  const without = buildInstructions(
    'matribox',
    TOOLS.matribox.filter((name) => name !== 'upload_clone'),
    'full',
  );
  assert.doesNotMatch(without, /NAM capture/);
  assert.match(full('matribox'), /NAM capture/);
  for (const pedal of ['pocket-master', 'smart-box'] as const) assert.doesNotMatch(full(pedal), /NAM capture|CLONE/, pedal);
  for (const pedal of PEDALS) assert.ok(full(pedal).includes(TONE_APPROXIMATION), `${pedal}: says it is an approximation`);
});

test('each pedal gets the rules of its own blocks and parameters, and its own name', () => {
  const mb = full('matribox');
  assert.match(mb, /Sonicake Matribox II Pro/);
  assert.match(mb, /System overloaded/);
  assert.match(mb, /at most 9 blocks, and 2 of CAB, IR and CLONE/);
  // A ceiling, not a floor: the worked examples have four blocks, and a clean tone may need no more.
  assert.doesNotMatch(mb, /5 to 9/);
  for (const e of toneExamples('matribox')) assert.ok((e.args.blocks as unknown[]).length <= 9);
  assert.match(mb, /CAB Low Cut 80-100 Hz and High Cut 6500-9000 Hz/);
  assert.match(mb, /no Power Amp Sat/);
  assert.match(mb, /Presence 35-50, Volume 45-60/);
  assert.doesNotMatch(mb, /estimated DSP|Pocket Master|Smart Box/);
  for (const [pedal, name] of [
    ['pocket-master', 'Sonicake Pocket Master'],
    ['smart-box', 'Sonicake Smart Box'],
  ] as const) {
    const text = full(pedal);
    assert.match(text, new RegExp(`^<role>\\nYou are the tone assistant of an editor for the ${name} guitar pedal\\.`), pedal);
    assert.match(text, /Pres 35-50, Vol 45-60/, pedal);
    assert.match(text, /FX1 is before the amp, FX2 after it/, pedal);
    assert.doesNotMatch(text, /Power Amp Sat|Low Cut|System overloaded|CLONE|build_tone|Matribox/, pedal);
    assert.doesNotMatch(text, pedal === 'smart-box' ? /Pocket Master/ : /Smart Box/, pedal);
  }
});

test('the five contradictions are gone: one length, no forced lookup, lead and rhythm apart', () => {
  for (const pedal of PEDALS) {
    const text = full(pedal);
    assert.doesNotMatch(text, /two to four|four to six/, pedal);
    assert.doesNotMatch(text, /first call list_models/, pedal);
    assert.doesNotMatch(text, /crunch to high gain/, `${pedal}: no gain label is spelled out that a catalog may lack`);
    assert.doesNotMatch(text, /Delay off or short and low unless/, pedal);
    assert.match(text, /Lead: moderate gate, boost, amp Middle 55-70/, pedal);
    assert.match(text, /Rhythm: firmer gate, tight boost, delay off or a short slap/, pedal);
    assert.match(text, /a boost \(Gain 0-25, Vol(?:ume)? 70-95\) or the distortion itself \(Gain 45-75/, pedal);
  }
  // A paid Matribox request has every parameter in the catalog; a free plan's lists names only.
  assert.doesNotMatch(full('matribox'), /list_models/);
  assert.match(buildInstructions('matribox', TOOLS.matribox, 'compact'), /call list_models once with the models you picked/);
});

test('the gain classes the instructions name are the ones the catalog labels amps with', () => {
  for (const pedal of ['pocket-master', 'smart-box'] as const) {
    const catalog = chatCatalog(pocketHost(pedal));
    for (const label of ['clean', 'crunch', 'high gain']) {
      assert.match(full(pedal), new RegExp(`\\(${label === 'high gain' ? 'high-gain' : label} amp\\)`), pedal);
      assert.match(catalog, new RegExp(`; ${label}[;)]`), `${pedal}: the catalog has "${label}" amps`);
    }
  }
});

test('what stays from before: saving, the EQ for small corrections, words true to the values', () => {
  for (const pedal of PEDALS) {
    const text = full(pedal);
    assert.match(text, /never say a tone is saved unless save_preset said the person saved it/, pedal);
    assert.match(text, /only when they ask to save/, pedal);
    assert.match(text, /an EQ block only for small corrections, bands within ±12/, pedal);
    assert.match(text, /"a slight cut" is a few units/, pedal);
    assert.match(text, /guitar and pickup names as written/, pedal);
    assert.match(text, /Single coils or low output: a little more gain and gate/, pedal);
    assert.match(text, /Never ask for missing details/, pedal);
    assert.doesNotMatch(text, /whole chain/, `${pedal}: nothing forces a cabinet`);
  }
});

test('two generic examples a pedal, written as the tool calls its chat takes, plan first', () => {
  for (const pedal of PEDALS) {
    const examples = toneExamples(pedal);
    assert.deepEqual(
      examples.map((e) => e.rig),
      ['amp-return', 'full'],
      pedal,
    );
    assert.match(examples[0]!.request, /80s British hard-rock lead/);
    assert.match(examples[1]!.request, /tight modern high-gain rhythm/);
    for (const e of examples) {
      assert.equal(e.tool, pedal === 'matribox' ? 'build_tone' : 'edit_preset');
      assert.equal(Object.keys(e.args)[0], 'tone_plan', 'the plan is written before the blocks or changes');
      assert.ok(full(pedal).includes(`${e.tool}(${JSON.stringify(e.args)})`), `${pedal}: the example is in the instructions as written`);
    }
    // Without the tool an example calls, there is nothing to show.
    assert.doesNotMatch(
      buildInstructions(
        pedal,
        TOOLS[pedal].filter((name) => name !== examples[0]!.tool),
        'full',
      ),
      /<examples>/,
    );
  }
});

test('the Pocket Master and Smart Box examples run as written, on the rig they are for', async () => {
  for (const pedal of ['pocket-master', 'smart-box'] as const) {
    for (const e of toneExamples(pedal)) {
      const host = pocketHost(pedal, e.rig);
      const r = await runChatTool(host, e.tool, e.args);
      assert.equal(r.ok, true, `${pedal} "${e.request}": ${r.text}`);
      const ir = host.snapshot().preset.chain.find((b) => b.key === 'ir')!;
      assert.equal(ir.on, e.rig === 'full', `${pedal} "${e.request}": the IR block follows the rig`);
    }
  }
});

test('the shared guide is one source: every pedal carries its lines, and the any-pedal text is the same rules', () => {
  const common = toneStyleLines();
  for (const pedal of PEDALS) {
    const own = toneStyleLines(pedal);
    assert.equal(own.length, common.length);
    for (const line of own) assert.ok(full(pedal).includes(line), `${pedal}: ${line}`);
  }
  assert.deepEqual(toneStyleLines('pocket-master'), toneStyleLines('smart-box'));
  assert.equal(TONE_STYLE_GUIDE, [...common, TONE_APPROXIMATION].join(' '));
  assert.match(TONE_STYLE_GUIDE, /0\.\.100/);
  assert.match(TONE_STYLE_GUIDE, /no CAB or IR/);
  assert.ok(TONE_STYLE_GUIDE.length < 2000, `guide is ${TONE_STYLE_GUIDE.length} characters`);
});
