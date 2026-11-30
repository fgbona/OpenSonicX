/**
 * An edited switch or list parameter (a delay's Sync, Trail, Time) shows an amber frame round its
 * value chip, not a dot that cut into "Desligado". A toggle that is not edited has no frame.
 */
import { connectMatribox, expect, MODELS, optionName, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const frame = (el: Element) => {
  const s = getComputedStyle(el.querySelector('.knob-value')!);
  return { style: s.outlineStyle, width: Number.parseFloat(s.outlineWidth) };
};

for (const lang of ['PT', 'EN'] as const) {
  test(`an edited switch frames its value chip (${lang})`, async ({ page }) => {
    await connectMatribox(page);
    await page.getByRole('button', { name: 'Add a block…' }).click();
    await page.getByRole('listbox').getByRole('option', { name: 'DLY', exact: true }).click();
    await page
      .getByRole('listbox')
      .getByRole('option', { name: optionName(MODELS.echo) })
      .click();
    await page.getByRole('button', { name: lang, exact: true }).click();
    const panel = page.locator('.editor-params');
    const switches = panel.getByRole('switch');
    await expect(switches.first()).toBeVisible();
    const count = await switches.count();
    expect(count, 'a delay has switch parameters').toBeGreaterThan(0);
    const toggles = panel.locator('.editor-toggle:has(.switch)');
    for (let i = 0; i < count; i++) await switches.nth(i).click();
    for (let i = 0; i < count; i++) {
      const toggle = toggles.nth(i);
      await expect(toggle).toHaveClass(/is-dirty/);
      await expect(toggle.getByRole('img', { name: lang === 'PT' ? /editad/i : /edited/i })).toHaveCount(1);
      const f = await toggle.evaluate(frame);
      expect(f.style).toBe('solid');
      expect(f.width).toBeGreaterThanOrEqual(2);
    }
    // The Save button wears the same frame while the preset has unsaved edits.
    const save = page.getByRole('button', { name: lang === 'PT' ? 'Salvar…' : 'Save…', exact: true });
    await expect(save).toHaveClass(/is-unsaved/);
    expect(await save.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    // A toggle that is not edited carries no frame.
    const clean = page.locator('.editor-toggle:not(.is-dirty)');
    for (let i = 0; i < (await clean.count()); i++) expect((await clean.nth(i).evaluate(frame)).style).toBe('none');
  });
}
