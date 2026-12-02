import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSmartBoxPrst, writeSmartBoxPrst } from '@pocket-master/core';
import { translateError } from '../lib/i18n.ts';
import { en, pt } from '../lib/messages.ts';
import { FakePedal } from '../../../packages/core/test/fake-pedal.ts';

const file = () => writeSmartBoxPrst(new FakePedal({ smartBox: true }).editBuffer, 'Flicker');
const fail = (bytes: Uint8Array) => {
  try {
    parseSmartBoxPrst(bytes);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected a refusal');
};

test('every refusal of a Smart Box .prst has an English and a Portuguese message', () => {
  const bad = file();
  bad[0x14] = (bad[0x14]! + 1) & 0xff;
  const wrongMagic = file();
  wrongMagic[0] = 0x58;
  const cases: [string, keyof typeof en][] = [
    [fail(bad), 'smartBox.prstChecksum'],
    [fail(file().subarray(1)), 'smartBox.prstNotFile'],
    [fail(file().subarray(0, 500)), 'smartBox.prstSize'],
    [fail(wrongMagic), 'smartBox.prstNotFile'],
  ];
  for (const [raw, key] of cases) {
    assert.equal(translateError('en', raw), en[key]);
    assert.equal(translateError('pt', raw), pt[key]);
    assert.notEqual(en[key], pt[key]);
  }
});
