import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../lib/clipboard.ts';

/** A document whose execCommand('copy') records the selected textarea's value. */
function fakeDocument(copies: string[], works = true) {
  const appended: unknown[] = [];
  const doc = {
    createElement: () => {
      const el = { value: '', style: {} as Record<string, string>, setAttribute() {}, select() {}, remove: () => appended.splice(appended.indexOf(el), 1) };
      return el;
    },
    body: { appendChild: (el: unknown) => appended.push(el) },
    execCommand: (cmd: string) => {
      if (cmd !== 'copy' || !works) return false;
      copies.push((appended.at(-1) as { value: string }).value);
      return true;
    },
  };
  return { doc: doc as unknown as Document, appended };
}

test('copies with the Clipboard API when it is there', async () => {
  const written: string[] = [];
  const clipboard = { writeText: async (t: string) => void written.push(t) };
  assert.equal(await copyText('F0 F7', { clipboard, document: fakeDocument([]).doc }), true);
  assert.deepEqual(written, ['F0 F7']);
});

test('falls back to a selected textarea when the Clipboard API refuses (Electron, no permission)', async () => {
  const copies: string[] = [];
  const { doc, appended } = fakeDocument(copies);
  const clipboard = {
    writeText: async () => {
      throw new DOMException('Write permission denied.', 'NotAllowedError');
    },
  };
  assert.equal(await copyText('log', { clipboard, document: doc }), true);
  assert.deepEqual(copies, ['log']);
  assert.equal(appended.length, 0, 'the helper textarea is removed');
});

test('falls back when there is no Clipboard API (page not on a secure origin)', async () => {
  const copies: string[] = [];
  assert.equal(await copyText('log', { clipboard: undefined, document: fakeDocument(copies).doc }), true);
  assert.deepEqual(copies, ['log']);
});

test('reports failure when neither way copies', async () => {
  assert.equal(await copyText('log', { clipboard: undefined, document: fakeDocument([], false).doc }), false);
});
