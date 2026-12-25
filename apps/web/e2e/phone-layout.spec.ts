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

const TABS = {
  pocket: ['Clones & IRs', 'Practice', 'MIDI', 'AI', 'Backups', 'Global'],
  smart: ['Clones & IRs', 'Practice', 'Controls', 'MIDI', 'AI', 'Backups', 'Global'],
  matribox: ['Clones & IRs', 'Practice', 'MIDI', 'AI', 'Backups', 'Global & EQ'],
};

/**
 * The page with every tab folded, then with each one open: one panel at a time, brought into view
 * between the header and the tab bar, and nothing at the page's end left behind the bar.
 */
async function expectEveryTabFits(page: Page, names: readonly string[]) {
  const bar = page.locator('.ws-dock-bar');
  await expect(bar.getByRole('tab')).toHaveText([...names]);
  await expect(page.getByRole('tabpanel')).toHaveCount(0);
  await expectFits(page);
  for (const name of names) {
    await bar.getByRole('tab', { name, exact: true }).tap();
    const panel = page.getByRole('tabpanel');
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAccessibleName(name);
    await expect
      .poll(async () => {
        const header = (await page.locator('.toolbar').boundingBox())!;
        const top = (await panel.boundingBox())!.y;
        return top >= header.y + header.height - 1 && top < (await bar.boundingBox())!.y - 44;
      }, `${name} starts between the header and the tab bar`)
      .toBe(true);
    await expectFits(page);
    await expectNothingClipped(panel);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const end = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('main, footer, .main > *'), (el) => el.getBoundingClientRect().bottom)));
  expect(end, 'the end of the page is above the tab bar').toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
  await bar.getByRole('tab', { name: names.at(-1), exact: true }).tap(); // the open tab folds
  await expect(page.getByRole('tabpanel')).toHaveCount(0);
}

/**
 * Nothing inside a panel runs past its right edge: catches clipping that an overflow:hidden ancestor hides from
 * scrollWidth. What a box of its own scrolls sideways (the EQ's strip of knobs) is reachable; the box itself must fit.
 */
async function expectNothingClipped(panel: Locator) {
  const clipped = await panel.evaluate((root) => {
    const edge = root.getBoundingClientRect().right + 1;
    return Array.from(root.querySelectorAll('*'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.right <= edge) return false;
        for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
        return true;
      })
      .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 30)} ${(el.textContent ?? '').trim().slice(0, 30)}`);
  });
  expect(clipped, 'content running past the panel edge').toEqual([]);
}

/** The MIDI tab's "Set up my controller" panel (open by default). */
async function openControllerSetup(page: Page) {
  await openDock(page, 'MIDI');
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
      await expectEveryTabFits(page, TABS.pocket);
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
      await openDock(page, 'Global'); // reads the settings, like the workstation's tab
      await expect(page.getByRole('region', { name: 'Global options' }).getByText('Backlight')).toBeVisible();
      await expectFits(page);
    });
  });

  pmTest.describe(`Smart Box ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size, plugged: ['Smart Box'] });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectEveryTabFits(page, TABS.smart);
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
      await expectEveryTabFits(page, TABS.matribox);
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
 * Tablets: touch screens wider than a phone. The one-column page (768 and 1024 wide) and the workstation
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
      if (size.width < 1280) await expectEveryTabFits(page, TABS.pocket);
      else await expectFits(page);
    });
  });

  pmTest.describe(`Smart Box on a tablet ${label}`, () => {
    pmTest.use({ ...pixel, viewport: size, plugged: ['Smart Box'] });
    pmTest('every panel fits, with tap targets of 44px', async ({ page, pedal }) => {
      await connect(page, pedal);
      await expectNoMoreMenu(page, size.width);
      if (size.width < 1280) await expectEveryTabFits(page, TABS.smart);
      else await expectFits(page);
    });
  });

  mbTest.describe(`Matribox on a tablet ${label}`, () => {
    mbTest.use({ ...pixel, viewport: size });
    mbTest('every panel fits, with tap targets of 44px', async ({ page }) => {
      await connectMatribox(page);
      await expectNoMoreMenu(page, size.width);
      if (size.width < 1280) await expectEveryTabFits(page, TABS.matribox);
      else await expectFits(page);
    });
  });
}

mbTest.describe('Matribox on a phone on its side 844x390', () => {
  mbTest.use({ ...pixel, viewport: { width: 844, height: 390 } });
  mbTest('an open tab gets the screen: the header scrolls away and only the tab bar stays', async ({ page }) => {
    await connectMatribox(page);
    await openDock(page, 'Practice');
    await expect(page.locator('.toolbar')).not.toBeInViewport();
    await expect(page.getByRole('tablist', { name: 'Workstation dock' })).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await page.getByRole('tabpanel', { name: 'Practice' }).boundingBox())!.y).toBeLessThan(60);
    await expectFits(page);
  });
});
