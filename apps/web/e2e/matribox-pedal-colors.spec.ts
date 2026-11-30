/**
 * A block takes the colour of the real pedal its model is based on: a TS808-based drive is Tube
 * Screamer green, a model with no known gear keeps its module's colour. With SHOTS_DIR set, the
 * test also saves a chain of coloured blocks per theme.
 */
import { MB_CATALOG } from '@pocket-master/core';
import { GEAR_COLORS } from '../lib/pedalColorTable.ts';
import { connectMatribox, expect, MODELS, optionName, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const tintOf = (el: Element) => getComputedStyle(el).getPropertyValue('--tint').trim();
/** The colour the tint really paints in this scheme: light-dark() resolved, read through `color`. */
const paintOf = (el: Element) => {
  const probe = el.appendChild(document.createElement('i'));
  probe.style.color = 'var(--tint)';
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
};

async function addDrive(page: import('@playwright/test').Page, model: typeof MODELS.screamer) {
  await page.getByRole('button', { name: 'Add a block…' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'DRV', exact: true }).click();
  await page
    .getByRole('listbox')
    .getByRole('option', { name: optionName(model) })
    .click();
}

for (const scheme of ['dark', 'light'] as const) {
  test(`a TS808-based drive tile is Tube Screamer green (${scheme})`, async ({ page }) => {
    await connectMatribox(page);
    if (scheme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await addDrive(page, MODELS.screamer);
    const tiles = page.locator('.tiles .tile').filter({ has: page.locator('.tile-label', { hasText: 'DRV' }) });
    const screamer = tiles.last();
    await expect(screamer).toContainText('SKR');
    expect(await screamer.evaluate(tintOf)).toContain('#3f9b3a');
    // The pedal drawing inside the tile wears the enclosure colour too, not a hashed paint.
    await expect(screamer.locator(`.rig-icon [fill="${GEAR_COLORS['Ibanez TS808']!.hex}"]`)).not.toHaveCount(0);
    const led = await screamer.evaluate(paintOf);
    const [r, g, b] = led.match(/\d+/g)!.map(Number) as [number, number, number];
    expect(g, `tint ${led} is green`).toBeGreaterThan(r + 30);
    expect(g).toBeGreaterThan(b + 30);
    // The loaded preset's own drive (a Boss DS-1) is orange, not the module's red.
    expect(await tiles.first().evaluate(tintOf)).toContain('#f26b21');
    // The panel and the footswitch-free chain keep to the same colour.
    expect(await page.locator('.editor').evaluate(tintOf)).toContain('#3f9b3a');
    // A model with no known gear keeps the module colour: no inline tint.
    await page.getByRole('button', { name: 'Add a block…' }).click();
    await page.getByRole('listbox').getByRole('option', { name: 'RVB', exact: true }).click();
    await page
      .getByRole('listbox')
      .getByRole('option', { name: optionName(MODELS.hall) })
      .click();
    const rvb = page
      .locator('.tiles .tile')
      .filter({ has: page.locator('.tile-label', { hasText: 'RVB' }) })
      .last();
    expect(await rvb.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--tint'))).toBe('');
    if (process.env.SHOTS_DIR) {
      for (const [module, gear] of [
        ['MOD', 'MXR Phase 90'],
        ['DLY', 'Boss DM-2'],
        ['MOD', 'Boss CE-2B'],
        ['DRV', 'Boss BD-2'],
      ] as const) {
        const model = MB_CATALOG.modules.find((m) => m.name === module)!.models.find((m) => m.basedOn === gear)!;
        await page.getByRole('button', { name: 'Add a block…' }).click();
        await page.getByRole('listbox').getByRole('option', { name: module, exact: true }).click();
        await page
          .getByRole('listbox')
          .getByRole('option', { name: optionName(model) })
          .click();
      }
    }
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/pedal-colors-${scheme}.png`, fullPage: true });
  });
}
