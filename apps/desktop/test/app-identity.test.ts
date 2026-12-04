import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP_ID, userDataDir } from '../src/app-identity.ts';
import { menuTemplate } from '../src/menu.ts';

test('userData stays in the original "Pocket Master Editor" folder', () => {
  assert.equal(userDataDir('/appdata'), '/appdata/Pocket Master Editor');
});

test('the appId is unchanged', () => {
  assert.equal(APP_ID, 'io.github.fgbona.pocketmastereditor');
});

test('the menu has the View menu role (Toggle Full Screen) and the app menu on macOS', () => {
  assert.ok(menuTemplate(true).some((m) => m.role === 'viewMenu'));
  assert.equal(menuTemplate(true)[0]?.role, 'appMenu');
  assert.equal(menuTemplate(false)[0]?.role, 'fileMenu');
});
