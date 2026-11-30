import { expect, test } from '@playwright/test';

// A browser with WebGL switched off: the API is there, but getContext('webgl2') returns null.
test.use({ launchOptions: { args: ['--disable-3d-apis'] } });
test.skip(({ browserName }) => browserName !== 'chromium', 'the switch is a Chromium flag');

test('without WebGL: the poster shows, chapters stack, and the console has no errors', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));

  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/poster/);
  await expect(page.locator('html')).not.toHaveClass(/has-story/);
  await expect(page.locator('.hero__poster')).toBeVisible();
  await expect(page.locator('.hero__gl canvas')).toHaveCount(0);
  await expect(page.locator('.chapter .fig').first()).toBeVisible();
  await expect(page.locator('h1')).toBeVisible();
  // The rest of the motion layer still runs.
  await expect(page.locator('html')).toHaveClass(/lenis/);

  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});
