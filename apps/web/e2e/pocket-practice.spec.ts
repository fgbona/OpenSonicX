/** The Practice tab of the Pocket Master and the Smart Box: looper and metronome, as the manual's Control Changes. Simulated pedals only. */
import type { Page } from '@playwright/test';
import { connect, expect, openDock, test } from './fixtures.ts';

test.use({ viewport: { width: 1440, height: 900 } });

for (const name of ['Pocket Master', 'Smart Box'] as const) {
  test.describe(name, () => {
    if (name === 'Smart Box') test.use({ plugged: ['Smart Box'] });
    const panel = (page: Page, region: string) => page.getByRole('tabpanel', { name: 'Practice' }).getByRole('region', { name: region });

    test('each looper button sends its Control Change; Record opens the looper first', async ({ page, pedal }) => {
      await connect(page, pedal);
      await openDock(page, 'Practice');
      const looper = panel(page, 'Looper');
      const sent: string[] = [];
      for (const [button, frames] of [
        ['Open looper', ['B0 3B 7F']],
        ['Record', ['B0 3B 7F', 'B0 3C 7F']],
        ['Play', ['B0 3E 7F']],
        ['Stop', ['B0 3E 00']],
        ['With effects (Post)', ['B0 43 00']],
        ['Without effects (Pre)', ['B0 43 7F']],
        ['Close looper', ['B0 3B 00']],
      ] as const) {
        await looper.getByRole('button', { name: button, exact: true }).click();
        sent.push(...frames);
        await expect.poll(() => pedal.controls).toEqual(sent);
      }
      // Not in these pedals' MIDI list.
      for (const button of ['Auto record', 'Remove/restore overdub']) await expect(looper.getByRole('button', { name: button })).toHaveCount(0);
      await looper.getByRole('spinbutton', { name: 'Playback level' }).fill('50');
      await looper.getByRole('button', { name: 'Set playback level' }).click();
      await expect.poll(() => pedal.controls.at(-1)).toBe('B0 42 32');
      await expect(page.locator('p.alert')).toHaveCount(0);
    });

    test('the loop is deleted only after a confirmation', async ({ page, pedal }) => {
      await connect(page, pedal);
      await openDock(page, 'Practice');
      const looper = panel(page, 'Looper');
      await looper.getByRole('button', { name: 'Delete loop…' }).click();
      await looper.getByRole('button', { name: 'Keep it' }).click();
      await looper.getByRole('button', { name: 'Delete loop…' }).click();
      expect(pedal.controls).toEqual([]);
      await looper.getByRole('button', { name: 'Delete the loop' }).click();
      await expect.poll(() => pedal.controls).toEqual(['B0 40 7F']);
    });

    test('the metronome plays, stops and takes a time signature and a volume; nothing is shown as set at first', async ({ page, pedal }) => {
      await connect(page, pedal);
      await openDock(page, 'Practice');
      const metronome = panel(page, 'Metronome');
      const signature = metronome.getByRole('combobox', { name: 'Time signature' });
      await expect(signature).toHaveValue('');
      await expect(metronome.getByRole('spinbutton', { name: 'Metronome volume' })).toHaveValue('');
      await signature.selectOption({ label: '6/8' });
      await metronome.getByRole('button', { name: 'Play', exact: true }).click();
      await metronome.getByRole('spinbutton', { name: 'Metronome volume' }).fill('60');
      await metronome.getByRole('button', { name: 'Set metronome volume' }).click();
      await metronome.getByRole('button', { name: 'Stop', exact: true }).click();
      await expect.poll(() => pedal.controls).toEqual(['B0 5E 07', 'B0 5D 7F', 'B0 5F 3C', 'B0 5D 00']);
    });
  });
}

test.describe('Smart Box', () => {
  test.use({ plugged: ['Smart Box'] });
  test('keeps its Controls tab, after Practice', async ({ page, pedal }) => {
    await connect(page, pedal);
    await expect(page.locator('.ws-dock-tabs').getByRole('tab')).toHaveText(['Clones & IRs', 'Practice', 'Controls', 'MIDI', 'AI', 'Backups', 'Global & EQ']);
  });
});
