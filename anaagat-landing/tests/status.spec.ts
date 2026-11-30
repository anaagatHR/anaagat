import { expect, test } from '@playwright/test';
import { en } from '../src/i18n/en';
import { hi } from '../src/i18n/hi';
import { openStatus } from '../src/ui/openStatus';

// 2026-11-30 is a Monday. Times are written in IST, whatever zone the test machine is in.
const at = (ist: string, dict: typeof en = en) =>
  openStatus(new Date(`${ist}:00+05:30`), (key) => dict[key]);

test('open status at the edges of the working day', () => {
  expect(at('2026-11-30T09:29')).toMatchObject({
    open: false,
    text: 'Closed · opens Mon 9:30 AM',
  });
  expect(at('2026-11-30T09:30')).toMatchObject({
    open: true,
    clock: '09:30',
    text: 'Open now · closes 6:30 PM',
  });
  expect(at('2026-11-30T18:29').open).toBe(true);
  expect(at('2026-11-30T18:30')).toMatchObject({
    open: false,
    text: 'Closed · opens Tue 9:30 AM',
  });
});

test('open status over the weekend', () => {
  // Saturday is a working day; Sunday is not.
  expect(at('2026-12-05T12:00').open).toBe(true);
  expect(at('2026-12-05T18:30').text).toBe('Closed · opens Mon 9:30 AM');
  expect(at('2026-11-29T12:00')).toMatchObject({
    open: false,
    text: 'Closed · opens Mon 9:30 AM',
  });
  expect(at('2026-11-29T23:59').text).toBe('Closed · opens Mon 9:30 AM');
});

test('open status in Hindi', () => {
  expect(at('2026-11-30T09:30', hi).text).toBe('अभी खुला है · शाम 6:30 बजे बंद');
  expect(at('2026-11-29T12:00', hi).text).toBe('अभी बंद है · सोम सुबह 9:30 बजे खुलेगा');
});

test.describe('in the browser, for a visitor in another time zone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('badge and contact line follow the Jaipur clock and tick over', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-30T09:29:20+05:30') });
    await page.goto('/');
    const badge = page.locator('#status-badge');
    await expect(badge).toHaveText('Jaipur · 09:29 IST · Closed');
    await expect(page.locator('.badge')).not.toHaveClass(/is-open/);
    await expect(page.locator('#open-status')).toHaveText('Closed · opens Mon 9:30 AM');

    await page.clock.fastForward(41_000);
    await expect(badge).toHaveText('Jaipur · 09:30 IST · Open now');
    await expect(page.locator('.badge')).toHaveClass(/is-open/);
    await expect(page.locator('#open-status')).toHaveText('Open now · closes 6:30 PM');

    await page.locator('[data-lang="hi"]').click();
    await expect(badge).toHaveText('जयपुर · 09:30 IST · अभी खुला है');
    await expect(page.locator('#open-status')).toHaveText('अभी खुला है · शाम 6:30 बजे बंद');
  });

  test('closed on Sunday', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-29T12:00:00+05:30'));
    await page.goto('/');
    await expect(page.locator('#status-badge')).toHaveText('Jaipur · 12:00 IST · Closed');
  });
});
