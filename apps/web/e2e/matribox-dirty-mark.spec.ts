/**
 * The "edited" dot of a switch parameter (a delay's Sync, Trail) sits clear of the Off / On chip
 * text: it used to cut into "Desligado" once the value was changed and not yet saved.
 */
import { connectMatribox, expect, MODELS, optionName, test } from './matribox-fixtures.ts';

test.use({ viewport: { width: 1280, height: 900 } });

for (const lang of ['PT', 'EN'] as const) {
  test(`a switch's edited dot does not overlap its value text (${lang})`, async ({ page }) => {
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
    for (let i = 0; i < count; i++) await switches.nth(i).click();
    const toggles = panel.locator('.editor-toggle:has(.switch)');
    for (let i = 0; i < count; i++) {
      const toggle = toggles.nth(i);
      await expect(toggle.locator('.ws-param-dirty')).toBeVisible();
      const { text, dot } = await toggle.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el.querySelector('.knob-value')!);
        return { text: range.getBoundingClientRect().toJSON(), dot: el.querySelector('.ws-param-dirty')!.getBoundingClientRect().toJSON() };
      });
      const overlap = dot.left < text.right && dot.right > text.left && dot.top < text.bottom && dot.bottom > text.top;
      expect(overlap, `dot ${JSON.stringify(dot)} vs text ${JSON.stringify(text)}`).toBe(false);
    }
  });
}
