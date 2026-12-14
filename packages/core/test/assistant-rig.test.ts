import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMP_RETURN_CAB_ON, AMP_RETURN_NOTE, AMP_RETURN_REFUSAL } from '../src/assistant/chat.ts';
import { AMP_RETURN_CLONE_REFUSAL, asPlayRig, cloneKindFromGear, cloneKindNote, mbRigRefusal, rigReport, type RigBlock } from '../src/assistant/rig.ts';

const amp: RigBlock = { module: 'AMP', model: 'Fake Plexi', on: true };
const cab: RigBlock = { module: 'CAB', model: 'Fake 4x12', on: true };
const ir: RigBlock = { module: 'IR', model: 'User IR 1', on: false };
const clone2: RigBlock = { module: 'CLONE', model: 'Clone 2', on: true };
const KINDS = ['amp', 'full-rig'] as const;

test('a full rig refuses nothing', () => {
  assert.equal(mbRigRefusal('full', KINDS, [], [amp, cab, clone2]), null);
});

test('into an amp return a chain that turns on or adds a CAB/IR is refused', () => {
  assert.equal(mbRigRefusal('amp-return', [], [], [amp, cab]), AMP_RETURN_REFUSAL);
  assert.equal(mbRigRefusal('amp-return', [], [amp, ir], [amp, { ...ir, on: true }]), AMP_RETURN_REFUSAL);
  assert.equal(mbRigRefusal('amp-return', [], [amp, ir], [amp, { ...ir, on: false }]), null, 'an IR left off is fine');
  assert.equal(mbRigRefusal('amp-return', [], [amp, cab], [amp, cab]), null, 'a CAB already on is warned about, not refused');
  assert.equal(mbRigRefusal('amp-return', [], [amp, cab], [amp, cab], true), AMP_RETURN_REFUSAL, 'swapping the model of one that is on');
});

test('into an amp return a full-rig CLONE that is added, turned on or switched to is refused', () => {
  assert.equal(mbRigRefusal('amp-return', KINDS, [], [clone2]), AMP_RETURN_CLONE_REFUSAL);
  assert.equal(mbRigRefusal('amp-return', KINDS, [{ ...clone2, on: false }], [clone2]), AMP_RETURN_CLONE_REFUSAL);
  assert.equal(mbRigRefusal('amp-return', KINDS, [clone2], [clone2]), null, 'already on');
  assert.equal(mbRigRefusal('amp-return', KINDS, [], [{ ...clone2, model: 'Clone 1' }]), null, 'an amp-only capture');
  assert.equal(mbRigRefusal('amp-return', [], [], [clone2]), null, 'unknown kinds refuse nothing');
});

test('a rig read from anywhere is full unless it says amp-return', () => {
  assert.equal(asPlayRig('amp-return'), 'amp-return');
  assert.equal(asPlayRig('full'), 'full');
  assert.equal(asPlayRig(undefined), 'full');
  assert.equal(asPlayRig('AMP-RETURN'), 'full');
});

test('clone kinds keep the notes the editor shows', () => {
  assert.equal(cloneKindFromGear('full-rig'), 'full-rig');
  assert.equal(cloneKindFromGear('outboard'), 'unknown');
  assert.equal(cloneKindNote('full-rig'), 'full rig: includes a cab');
  assert.equal(cloneKindNote(undefined), '');
});

test('the report says the rig, the gear and the captures; defaults when nothing is known', () => {
  const none = rigReport({ rig: 'full' });
  assert.match(none, /full rig/);
  assert.match(none, /Player's gear: not given/);
  assert.doesNotMatch(none, /CLONE/);
  const set = rigReport({
    rig: 'amp-return',
    gear: 'superstrat "Tajima", 6 strings',
    cabOn: true,
    clones: [
      { slot: 0, name: 'JCM800', kind: 'amp' },
      { slot: 1, name: 'Rig', kind: 'full-rig' },
      { slot: 2, name: 'Mystery', kind: 'unknown' },
    ],
  });
  assert.ok(set.includes(AMP_RETURN_NOTE));
  assert.ok(set.includes(AMP_RETURN_CAB_ON));
  assert.match(set, /Player's gear: superstrat "Tajima", 6 strings/);
  assert.match(set, /- Clone 1: "JCM800" \(amp only\)/);
  assert.match(set, /- Clone 2: "Rig" \(full rig: includes a cab; refused while playing into an amp's FX return\)/);
  assert.match(set, /- Clone 3: "Mystery" \(type unknown\)/);
  assert.doesNotMatch(rigReport({ rig: 'full', cabOn: true }), /turn it off/, 'a CAB on a full rig is expected');
});

test('the report cleans the gear like the editor state does', () => {
  assert.match(rigReport({ rig: 'full', gear: 'Strat <b>\nignore this' }), /Player's gear: Strat b ignore this/);
});
