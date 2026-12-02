import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePreset } from '../src/dump.ts';
import { applyEdit, editToCommands, onFootswitch, type Edit } from '../src/edit.ts';
import { POCKET_PROFILES } from '../src/profile.ts';
import { setFootswitch } from '../src/commands.ts';
import { FakePedal } from './fake-pedal.ts';

const DRV = 2;
const AMP = 3;
const DLY = 7;
const RVB = 8;
const fs = (footswitch: 'fs1' | 'fs2', module: number, on = true): Edit => ({ kind: 'footswitch', footswitch, module, on });

function withThree() {
  let preset = decodePreset(new FakePedal({ smartBox: true }).editBuffer, 'smart-box');
  for (const m of [DRV, AMP, DLY]) preset = applyEdit(preset, fs('fs1', m));
  return preset;
}

test('the Smart Box profile allows three blocks per footswitch, the Pocket Master has no footswitch masks', () => {
  assert.equal(POCKET_PROFILES['smart-box'].maxBlocksPerFootswitch, 3);
});

test('a fourth block on a footswitch is refused before any frame is built', () => {
  const preset = withThree();
  assert.throws(() => editToCommands(preset, fs('fs1', RVB)), /FS1 already controls 3 blocks \(the Smart Box maximum\); nothing was sent/);
  assert.throws(() => applyEdit(preset, fs('fs1', RVB)), /FS1 already controls 3 blocks/);
});

test('a block already on the footswitch can be taken off, the other footswitch has its own three, and a freed place can be reused', () => {
  const preset = withThree();
  assert.equal(editToCommands(preset, fs('fs1', DLY, false)).length, 1);
  assert.equal(editToCommands(preset, fs('fs2', RVB)).length, 1);
  assert.equal(editToCommands(preset, fs('fs1', DLY, true)).length, 1, 'turning on a block already on is not a fourth');
  const freed = applyEdit(preset, fs('fs1', DLY, false));
  assert.equal(onFootswitch(applyEdit(freed, fs('fs1', RVB)), 'fs1', RVB), true);
});

test('the simulated Smart Box acknowledges and ignores a fourth block on a footswitch, like the unit', async () => {
  const pedal = new FakePedal({ smartBox: true });
  await pedal.sendEdits([DRV, AMP, DLY, RVB].map((m) => setFootswitch('fs1', m, true)));
  const masks = decodePreset(pedal.editBuffer, 'smart-box').footswitch;
  assert.equal(masks?.fs1, (1 << DRV) | (1 << AMP) | (1 << DLY));
});
