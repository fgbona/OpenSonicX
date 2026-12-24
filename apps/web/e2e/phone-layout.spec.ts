import { devices, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { connect, expect, openDock, test as pmTest } from './fixtures.ts';
import { connectMatribox, test as mbTest } from './matribox-fixtures.ts';

/**
 * Every pedal's page at phone widths: no sideways page scroll, a 16px gutter, 44px tap targets, and
 * dialogs that fit the screen and scroll inside. Simulated pedals only.
 */
const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 440, height: 956 },
];

/** Page overflow, controls under 44px (counting a ::after hit area) and what pokes out of the screen. */
const audit = (page: Page) =>
  page.evaluate(() => {
    const w = window.innerWidth;
    const hit = (el: Element) => {
      const r = el.getBoundingClientRect();
      const a = getComputedStyle(el, '::after');
      const pw = a.position === 'absolute' ? Number.parseFloat(a.width) || 0 : 0;
      const ph = a.position === 'absolute' ? Number.parseFloat(a.height) || 0 : 0;
      return { w: Math.max(r.width, pw), h: Math.max(r.height, ph) };
    };
    const name = (el: Element) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 40)} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}`;
    const small: string[] = [];
    const sel = 'button, select, [role=tab], [role=switch], input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file])';
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      const h = hit(el);
      if (h.w < 43.5 || h.h < 43.5) small.push(`${name(el)} ${Math.round(h.w)}x${Math.round(h.h)}`);
    }
    // Content outside the screen that no scroll container of its own holds.
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || (r.right <= w + 0.5 && r.left >= -0.5)) continue;
      let p = el.parentElement;
      let held = false;
      while (p && p !== document.body) {
        if (getComputedStyle(p).overflowX !== 'visible') held = true;
        p = p.parentElement;
      }
      if (!held) out.push(name(el));
    }
    return { sideways: document.documentElement.scrollWidth - w, small, out };
  });

async function expectFits(page: Page) {
  await page.evaluate(() =>
    document.querySelectorAll('details').forEach((d) => {
      d.open = true;
    }),
  ); // folded panels count too
  const a = await audit(page);
  expect(a.sideways, 'sideways page scroll').toBeLessThanOrEqual(0);
  expect(a.out, 'content outside the screen').toEqual([]);
  expect(a.small, 'tap targets under 44px').toEqual([]);
}

/** Nothing inside a panel runs past its right edge: catches clipping that an overflow:hidden ancestor hides from scrollWidth. */
async function expectNothingClipped(panel: Locator) {
  const clipped = await panel.evaluate((root) => {
    const edge = root.getBoundingClientRect().right + 1;
    return Array.from(root.querySelectorAll('*'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width && r.height && r.right > edge;
      })
      .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 30)} ${(el.textContent ?? '').trim().slice(0, 30)}`);
  });
  expect(clipped, 'content running past the panel edge').toEqual([]);
}

/** The MIDI tab's "Set up my controller" panel (open by default). */
async function openControllerSetup(page: Page) {
  await openDock(page, 'MIDI'); // on a phone the dock is stacked, with no tab to press
  const setup = page.getByRole('region', { name: 'Set up my controller' });
  await expect(setup).toBeVisible();
  return setup;
}

/** An open dialog stays inside the screen with a 16px gutter and scrolls inside when it is taller. */
async function expectSheetFits(page: Page, name: string | RegExp) {
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  const screen = page.viewportSize()!;
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(15.5);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.width - 15.5);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
  const a = await audit(page);
  expect(a.sideways).toBeLessThanOrEqual(0);
  const inside = await dialog.evaluate((el) => {
    const d = el.getBoundingClientRect();
    return Array.from(el.querySelectorAll('button, select, input')).filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width && (r.right > d.right + 0.5 || r.left < d.left - 0.5);
    }).length;
  });
  expect(inside, 'controls wider than the dialog').toBe(0);
}

for (const size of SIZES) {
  const label = `${size.width}x${size.height}`;

  pmTest.describe(`Pocket Master ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectFits(page);
      await page.locator('.sidebar-toggle').tap();
      await expectFits(page);
    });
    pmTest('the MIDI controller setup is not clipped', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectNothingClipped(await openControllerSetup(page));
    });
    pmTest('the import dialog fits', async ({ page, pedal }) => {
      await connect(page, pedal);
      const json = readFileSync(new URL('../../../packages/core/test/fixtures/preset-files/v1-iron-lead.json', import.meta.url));
      await page.getByLabel('Choose a Pocket Master preset file (.json or .prst)').setInputFiles({ name: 'lead.json', mimeType: 'application/json', buffer: json });
      await expectSheetFits(page, 'Import a preset');
    });
    pmTest('Organize and Global options fit', async ({ page, pedal }) => {
      await connect(page, pedal);
      await page.locator('.sidebar-toggle').tap();
      await page.getByRole('button', { name: 'Organize…' }).tap();
      await expectSheetFits(page, 'Organize presets');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Show the global settings' }).tap();
      await expectFits(page);
    });
  });

  pmTest.describe(`Smart Box ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size, plugged: ['Smart Box'] });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectFits(page);
      await page.locator('.sidebar-toggle').tap();
      await expectFits(page);
    });
    pmTest('the MIDI controller setup is not clipped', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectNothingClipped(await openControllerSetup(page));
    });
  });

  mbTest.describe(`Matribox ${label}`, () => {
    mbTest.use({ ...pixel, viewport: size });
    mbTest('every panel fits, with tap targets of 44px', async ({ page }) => {
      await connectMatribox(page);
      await expectFits(page);
      await page.locator('.sidebar-toggle').tap();
      await expectFits(page);
    });
    mbTest('Save and Organize fit', async ({ page }) => {
      await connectMatribox(page);
      await page.getByRole('button', { name: 'Save…', exact: true }).tap();
      await expectSheetFits(page, /Save/);
      await page.keyboard.press('Escape');
      await page.locator('.sidebar-toggle').tap();
      await page.getByRole('button', { name: 'Organize…' }).tap();
      await expectSheetFits(page, 'Organize presets');
    });
  });
}

/**
 * Tablets: touch screens wider than a phone. The stacked page (768 and 1024 wide) and the workstation
 * shell (1366 x 1024) keep the 44px tap targets and fit the screen.
 */
/** Below the workstation shell every preset action is on the page, so there is no More actions menu. */
const expectNoMoreMenu = async (page: Page, width: number) => {
  if (width < 1280) await expect(page.getByRole('button', { name: 'More actions' })).toBeHidden();
};

const TABLETS = [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1366, height: 1024 },
];

for (const size of TABLETS) {
  const label = `${size.width}x${size.height}`;

  pmTest.describe(`Pocket Master on a tablet ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectNoMoreMenu(page, size.width);
      await expectFits(page);
    });
  });

  pmTest.describe(`Smart Box on a tablet ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size, plugged: ['Smart Box'] });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectNoMoreMenu(page, size.width);
      await expectFits(page);
    });
  });

  mbTest.describe(`Matribox on a tablet ${label}`, () => {
    mbTest.use({ ...pixel, viewport: size });
    mbTest('every panel fits, with tap targets of 44px', async ({ page }) => {
      await connectMatribox(page);
      await expectNoMoreMenu(page, size.width);
      await expectFits(page);
    });
  });
}
