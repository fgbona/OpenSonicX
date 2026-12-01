import AxeBuilder from '@axe-core/playwright';
import { test, expect, connect, openDock } from './fixtures.ts';
import { measure } from './contrast.ts';
import { openAssistantChat } from './assistant-chat.ts';

const CHAT = { panel: 'Tone assistant', keyRegion: 'Google Gemini key', keyLabel: 'Gemini API key', save: 'Save key', input: 'Message to the tone assistant', send: 'Send' };

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21aa'];
/** One model per amp finish (lib/ampSkins.ts). */
const FINISHES = ['TWD Deluxe', 'Dark Twin', 'Voks 30N', 'Brit 800', 'Calif DualM', 'Sol 100 OD', 'Halen 51', 'Eng 120', 'Bog XT', 'Jazz 120', 'A BassVT'];
const FACE_TEXT = '.face-amp :is(.knob-value, .knob-label, .amp-script, .editor-info)';

// axe walks the whole DOM (up to 3 passes per test): CPU-bound, so it needs the headroom (3x
// timeout) when many workers share the machine. Idle, these tests take a few seconds.
test.beforeEach(() => test.slow());

const violations = async (page: Parameters<typeof connect>[0]) =>
  (await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

for (const theme of ['dark', 'light'] as const) {
  test(`no WCAG A/AA violations before and after connecting (${theme} theme)`, async ({ page, pedal }) => {
    await page.goto('/');
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    expect(await violations(page)).toEqual([]);
    await connect(page, pedal);
    expect(await violations(page)).toEqual([]);
    // The AMP's model menu open: its style headings and its scrolling list.
    await page.locator('section.block-amp .picker-button').click();
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}

// axe leaves text over gradients unmeasured ("incomplete"); those are measured from pixels.
for (const theme of ['dark', 'light'] as const) {
  test(`text over gradients is readable too (${theme} theme)`, async ({ page, pedal }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await connect(page, pedal);
    const { incomplete } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const failures: string[] = [];
    for (const node of incomplete.flatMap((v) => v.nodes)) {
      if (/non-text/.test(node.any[0]?.message ?? '')) continue;
      const r = await measure(page, page.locator(node.target.join(' ')).first());
      if (r && r.ratio < r.required) failures.push(`${node.target.join(' ')} "${r.text}": ${r.ratio.toFixed(2)} < ${r.required}`);
    }
    expect(failures).toEqual([]);
  });
}

// axe cannot read contrast over the faceplates' gradients and textures, so it is measured from pixels.
test('every amp finish keeps its text readable (WCAG AA contrast)', async ({ page, pedal }) => {
  test.setTimeout(180_000);
  await connect(page, pedal);
  const failures: string[] = [];
  for (const model of FINISHES) {
    await page.locator('section.block-amp .picker-button').click();
    await page.getByRole('option', { name: new RegExp(`^${model}\\b`) }).click();
    await page.waitForTimeout(300);
    for (const el of await page.locator(FACE_TEXT).all()) {
      const r = await measure(page, el);
      if (r && r.ratio < r.required) failures.push(`${model} "${r.text}": ${r.ratio.toFixed(2)} < ${r.required}`);
    }
  }
  expect(failures).toEqual([]);
});

for (const theme of ['dark', 'light'] as const) {
  test(`the tone assistant's chat has no WCAG A/AA violations (${theme} theme)`, async ({ page, pedal }) => {
    await page.goto('/');
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await connect(page, pedal);
    await openAssistantChat(page, CHAT, 'Calif DualM, a Mesa Dual Rectifier.');
    expect(await violations(page)).toEqual([]);
    const { incomplete } = await new AxeBuilder({ page }).include('.assistant').withRules(['color-contrast']).analyze();
    const failures: string[] = [];
    for (const node of incomplete.flatMap((v) => v.nodes)) {
      if (/non-text/.test(node.any[0]?.message ?? '')) continue;
      const r = await measure(page, page.locator(node.target.join(' ')).first());
      if (r && r.ratio < r.required) failures.push(`${node.target.join(' ')} "${r.text}": ${r.ratio.toFixed(2)} < ${r.required}`);
    }
    expect(failures).toEqual([]);
  });
}

// An off (bypassed) block dims its controls; its knob labels and values must still read at AA.
for (const [theme, block] of [
  ['dark', 'amp'],
  ['light', 'amp'],
  ['dark', 'rvb'],
  ['light', 'rvb'],
] as const) {
  test(`an off ${block} block keeps its knob text readable (${theme} theme)`, async ({ page, pedal }) => {
    await page.goto('/');
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await connect(page, pedal);
    if (block !== 'amp') await page.locator('.tile-body', { hasText: block.toUpperCase() }).first().click();
    const editor = page.locator(`section.editor[aria-label="${block.toUpperCase()} block"]`);
    const on = editor.getByRole('switch', { name: /on$/ });
    if (await on.count()) await on.first().click(); // some blocks are already off in the fixture
    await expect(editor).toHaveClass(/editor-off/);
    expect(await violations(page)).toEqual([]);
    const failures: string[] = [];
    const texts = await editor.locator('.knob-label, .knob-value').all();
    expect(texts.length).toBeGreaterThan(0);
    for (const el of texts) {
      const r = await measure(page, el);
      if (r && r.ratio < r.required) failures.push(`"${r.text}": ${r.ratio.toFixed(2)} < ${r.required}`);
    }
    expect(failures).toEqual([]);
  });
}

// Windows High Contrast drops box-shadows and gradients: a lit LED must still differ from an unlit
// one, and a knob and the open model menu must still show where the keyboard is.
test('in forced colors the LEDs keep their state and the knob and menu their focus', async ({ page, pedal }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await connect(page, pedal);
  const fill = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => getComputedStyle(e).backgroundColor);
  await expect(page.locator('.tile-led.is-on').first()).toHaveCSS('forced-color-adjust', 'none');
  if ((await page.locator('.tile-led:not(.is-on)').count()) > 0) expect(await fill('.tile-led.is-on')).not.toBe(await fill('.tile-led:not(.is-on)'));

  const gain = page.locator('section.block-amp').getByRole('slider', { name: /gain/i });
  await gain.focus();
  await page.keyboard.press('ArrowUp');
  await expect(gain).toHaveCSS('outline-style', 'solid');

  await page.locator('section.block-amp .picker-button').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.picker-option.is-active')).toHaveCSS('outline-style', 'solid');
});

// The import inputs are transparent overlays on their buttons: Tab must show where focus is.
test('Tab onto a file import shows a focus ring on its button', async ({ page, pedal }) => {
  await connect(page, pedal);
  await openDock(page, 'Library');
  await page.getByRole('button', { name: 'Export preset' }).focus();
  await page.keyboard.press('Tab');
  const label = page.locator('label.file-button', { hasText: 'Import preset' });
  await expect(label.locator('input')).toBeFocused();
  const ring = await label.evaluate((e) => ({ style: getComputedStyle(e).outlineStyle, width: parseFloat(getComputedStyle(e).outlineWidth) }));
  expect(ring.style).not.toBe('none');
  expect(ring.width).toBeGreaterThanOrEqual(2);
  for (const key of ['Enter', 'Space']) {
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press(key);
    await chooser;
  }
});

for (const theme of ['dark', 'light'] as const) {
  test(`the convert dialog and its report have no WCAG A/AA violations (${theme} theme)`, async ({ page, pedal }) => {
    await connect(page, pedal);
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await openDock(page, 'Library');
    await page.getByRole('button', { name: 'Convert to Matribox II Pro…' }).click();
    await expect(page.getByRole('region', { name: 'What changed' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}
