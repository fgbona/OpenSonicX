import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAPTURE_BODY, pmRigCategory, pmRigId, pmRigSpec } from '../lib/rigIcon.ts';
import { profileChoices, modelValue, parseModelValue } from '../lib/ampChoices.ts';

const slots = ['Randall SA', null, null, null, null];

test('only occupied captured-profile slots are offered, with their names', () => {
  assert.deepEqual(
    profileChoices(slots).map((c) => [c.slot, c.name, c.code.toString(16)]),
    [[1, 'Randall SA', '7000000']],
  );
  assert.deepEqual(profileChoices(null), []);
});

test('the selected value matches the reported profile code by its low 24 bits', () => {
  assert.equal(modelValue(0x0f000000, true), 'clone:7000000');
  assert.equal(modelValue(0x07000003, false), 'amp:7000003');
});

test('parseModelValue tells amp models and captured profiles apart', () => {
  assert.deepEqual(parseModelValue('clone:7000000'), { code: 0x07000000, clone: true });
  assert.deepEqual(parseModelValue('amp:7000003'), { code: 0x07000003, clone: false });
  assert.equal(parseModelValue('nonsense'), null);
});

test('a capture reported by the unit (0x0F00000N) is an option of the picker, listed by its slot name', () => {
  const named = ['boogiee', null, null, null, null];
  const current = modelValue(0x0f000000, true);
  assert.equal(current, 'clone:7000000');
  assert.deepEqual(
    profileChoices(named)
      .filter((c) => modelValue(c.code, true) === current)
      .map((c) => c.name),
    ['boogiee'],
  );
});

test('the AMP drawing in capture mode is the same before and after the read-back, in the tile and the header', () => {
  const sent = { key: 'amp', code: 0x07000000, model: 'User Profile 1' };
  const readBack = { key: 'amp', code: 0x0f000000, model: 'User Profile 1' };
  assert.equal(pmRigCategory(sent, 'clone'), 'clone');
  assert.equal(pmRigId(sent, 'clone'), pmRigId(readBack, 'clone'));
  assert.notEqual(pmRigId({ ...readBack, code: 0x0f000001 }, 'clone'), pmRigId(readBack, 'clone'));
  assert.equal(pmRigId(sent, 'normal'), 'amp:117440512');
});

test('a capture is drawn as the capture drawing, never as a hashed amp, the same before and after the read-back', () => {
  const sent = { key: 'amp', code: 0x07000000, model: 'User Profile 1' };
  const readBack = { key: 'amp', code: 0x0f000000, model: 'User Profile 1' };
  const capture = pmRigSpec(sent, 'clone', 5, '#abcdef');
  assert.deepEqual(capture, pmRigSpec(readBack, 'clone', 5, '#123456'));
  assert.equal(capture.category, 'clone');
  assert.equal(capture.body, CAPTURE_BODY);
  const amp = pmRigSpec({ key: 'amp', code: 0x07000003, model: 'Brit 800' }, 'normal', 5);
  assert.notEqual(amp.category, 'clone');
  assert.notEqual(amp.body, CAPTURE_BODY);
  assert.notEqual(pmRigSpec({ key: 'amp', code: 0x0f000001, model: 'User Profile 2' }, 'clone', 5).category, amp.category);
});
