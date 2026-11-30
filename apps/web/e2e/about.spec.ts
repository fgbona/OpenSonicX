import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21aa'];
const H1 = { en: 'The editor for your Sonicake pedal', pt: 'O editor da sua pedaleira Sonicake' };

test.describe('English browser', () => {
  test.use({ locale: 'en-US' });

  test('renders in English with the editor as the main call to action', async ({ page }) => {
    await page.goto('/about');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1.en);
    await expect(page).toHaveTitle(/free open-source editor/);
    await expect(page.getByRole('main').getByRole('link', { name: 'Open the editor' }).first()).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/fgbona/OpenSonicX');
    await expect(page.getByText('not affiliated with or endorsed by Sonicake')).toBeVisible();
  });

  test('only the hero screenshot is fetched eagerly, at high priority', async ({ page }) => {
    await page.goto('/about');
    const shots = page.locator('.site-shot img');
    await expect(shots.first()).toHaveAttribute('fetchpriority', 'high');
    await expect(shots.first()).toHaveAttribute('loading', 'eager');
    await expect(page.locator('.site-shot img[fetchpriority]')).toHaveCount(1);
  });

  test('the toggle switches language and the choice sticks', async ({ page }) => {
    await page.goto('/about');
    await page.getByRole('button', { name: 'PT', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1.pt);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1.pt);
  });

  test('every "Open the editor" link opens the editor in a new tab', async ({ page, context }) => {
    await page.goto('/about');
    const links = page.getByRole('link', { name: 'Open the editor' });
    await expect(links).toHaveCount(3);
    for (const link of await links.all()) await expect(link).toHaveAttribute('target', '_blank');
    const [editor] = await Promise.all([context.waitForEvent('page'), page.getByRole('main').getByRole('link', { name: 'Open the editor' }).first().click()]);
    await expect(editor).toHaveURL(/\/$/);
    await expect(editor.getByRole('heading', { name: 'Plug in your pedal' })).toBeVisible();
    await expect(page).toHaveURL(/\/about$/);
    await editor.getByRole('link', { name: 'Project page' }).click();
    await expect(editor).toHaveURL(/\/about$/);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`no WCAG A/AA violations (${theme} theme)`, async ({ page }) => {
      await page.goto('/about');
      if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }

  test('a phone has no horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('Brazilian browser', () => {
  test.use({ locale: 'pt-BR' });

  test('renders in Portuguese', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1.pt);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page).toHaveTitle(/editor livre e de código aberto/);
    await expect(page.getByRole('main').getByRole('link', { name: 'Abrir o editor' }).first()).toHaveAttribute('href', '/');
  });

  test('no WCAG A/AA violations', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1.pt);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});
