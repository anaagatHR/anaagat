import { expect, test } from '@playwright/test';
import { site, type Stat } from '../src/config/site';
import { statsHtml } from '../src/ui/stats';

const stat = (value: number | null): Stat => ({
  id: 'x',
  value,
  suffix: '+',
  label: { en: 'X', hi: 'X' },
});

test('stats: only real numbers render, and none means no strip at all', () => {
  expect(statsHtml('en', [stat(null), stat(0), stat(-3), stat(NaN), stat(Infinity)])).toBe('');
  const html = statsHtml('en', [stat(null), stat(120)]);
  expect(html).toContain('data-count="120"');
  expect(html.match(/class="stat"/g)).toHaveLength(1);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the page is complete in English', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toContainText('Hire, deploy, pay, comply.');
    await expect(page.locator('h1')).toContainText('One partner.');
    for (const id of [
      'how',
      'trust',
      'services',
      'one-partner',
      'industries',
      'compliance',
      'quote',
      'contact',
    ]) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
    // No element is left with an unfilled key.
    expect(await page.locator('[data-i18n]:empty').count()).toBe(0);
    await expect(page.locator('#quote-form [name="email"]')).toBeVisible();
    // Controls that need JavaScript stay hidden.
    await expect(page.locator('.lang')).toBeHidden();
    await expect(page.locator('#theme-toggle')).toBeHidden();
    await expect(page.locator(`a[href="tel:${site.phoneE164}"]`).first()).toBeAttached();
  });

  test('the privacy notice is complete', async ({ page }) => {
    await page.goto('/privacy.html');
    await expect(page.locator('h1')).toHaveText('Privacy notice');
    expect(await page.locator('[data-i18n]:empty').count()).toBe(0);
  });
});

test('empty stats stay out of the DOM', async ({ page }) => {
  await page.goto('/');
  const anyReal = site.stats.some(
    (s) => typeof s.value === 'number' && Number.isFinite(s.value) && s.value > 0,
  );
  await expect(page.locator('#stats')).toHaveCount(anyReal ? 1 : 0);
});

test('no admin, staff or sign-in link on the public page', async ({ page }) => {
  await page.goto('/');
  const links = await page
    .locator('a')
    .evaluateAll((as) => as.map((a) => `${a.getAttribute('href')} ${a.textContent}`));
  expect(links.filter((l) => /admin|login|log in|sign.?in|staff|team/i.test(l))).toEqual([]);
});

test('?lang=hi opens the page in Hindi (the old /hi/ address redirects here)', async ({ page }) => {
  await page.goto('/?lang=hi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('[data-lang="hi"]')).toHaveAttribute('aria-pressed', 'true');
});

test('language toggle switches, sets lang and persists', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-lang="hi"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('h1')).toContainText('एक साथी।');
  await expect(page).toHaveTitle(/अनागत/);
  await expect(page.locator('[data-lang="hi"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('h1')).toContainText('एक साथी।');
  await page.locator('[data-lang="en"]').click();
  await expect(page.locator('h1')).toContainText('One partner.');
});

test('theme toggle switches and persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.locator('#theme-toggle').click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

for (const width of [360, 390, 430]) {
  for (const lang of ['en', 'hi'] as const) {
    test(`no horizontal scroll at ${width}px (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

test('desktop shows the nav, mobile shows the menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.header .nav')).toBeVisible();
  await expect(page.locator('#menu-open')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('.header .nav')).toBeHidden();
  await page.locator('#menu-open').click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
});
