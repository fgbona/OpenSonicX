import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type MatriboxLink, mbAssignments, mbReadEditBuffer, mbSetPatchVolume, parseMbPreset } from '@pocket-master/core';
import { fsSlotFrame, runBuffer, runFootswitch } from '../scripts/try-fs-slots.ts';
import { fakeLink } from './matribox-helpers.ts';

const press = async (link: MatriboxLink, footswitch: number) => mbAssignments(parseMbPreset(await mbReadEditBuffer(link))).footswitches[footswitch]?.press;

/** Answers the prompts in order (a function runs when its prompt is shown) and keeps what was said. */
function io(answers: (string | (() => Promise<string>))[]) {
  const said: string[] = [];
  const asked: string[] = [];
  return {
    said,
    asked,
    say: (line: string) => void said.push(line),
    ask: async (question: string) => {
      asked.push(question);
      const answer = answers.shift() ?? '';
      return typeof answer === 'string' ? answer : answer();
    },
  };
}

test('fsSlotFrame takes only the functions 24 to 35', () => {
  assert.throws(() => fsSlotFrame(0, 23), /24\.\.35/);
  assert.throws(() => fsSlotFrame(0, 36), /24\.\.35/);
  assert.throws(() => fsSlotFrame(4, 24), /footswitch/);
  assert.ok(fsSlotFrame(3, 35) instanceof Uint8Array);
});

test('the footswitch run writes the function, reports it kept and puts the old one back', async () => {
  const link = fakeLink();
  const old = await press(link, 1);
  let during: number | undefined;
  const t = io([
    'WRITE',
    async () => {
      during = await press(link, 1);
      return '';
    },
  ]);
  await runFootswitch(link, t, { footswitch: 'B', fn: 26 });
  assert.equal(during, 26);
  assert.equal(await press(link, 1), old);
  assert.match(t.asked[0] as string, /Drive AD/); // names the preset it will touch
  assert.match(t.said.join('\n'), /KEPT/);
  assert.match(t.said.join('\n'), /slot 3/);
  assert.match(t.said.join('\n'), /is back to/);
});

test('the footswitch run sends nothing without the typed confirmation', async () => {
  const link = fakeLink();
  const old = await press(link, 0);
  const t = io(['yes']);
  await runFootswitch(link, t, { footswitch: 'A', fn: 24 });
  assert.equal(await press(link, 0), old);
  assert.equal(t.asked.length, 1);
  assert.match(t.said.join('\n'), /Nothing sent/);
});

test('an interrupted footswitch run still puts the old function back', async () => {
  const link = fakeLink();
  const old = await press(link, 2);
  const t = io(['WRITE', () => Promise.reject(new Error('interrupted'))]);
  await assert.rejects(runFootswitch(link, t, { footswitch: 'C', fn: 30 }), /interrupted/);
  assert.equal(await press(link, 2), old);
  assert.match(t.said.join('\n'), /is back to/);
});

test('the buffer run tells an edited read from an unchanged one, for both indexes', async () => {
  const link = fakeLink();
  const volume = mbAssignments(parseMbPreset(await mbReadEditBuffer(link))).volume;
  const edited = io([
    async () => {
      await link.write(mbSetPatchVolume(volume === 100 ? 99 : volume + 1)); // stands in for the knob turned on the unit
      return '';
    },
  ]);
  await runBuffer(link, edited);
  assert.equal(edited.said.filter((l) => /EDITED/.test(l)).length, 2);

  const untouched = io(['']);
  await runBuffer(fakeLink(), untouched);
  assert.equal(untouched.said.filter((l) => /EDITED/.test(l)).length, 0);
  assert.equal(untouched.said.filter((l) => /same as before/.test(l)).length, 2);
});
