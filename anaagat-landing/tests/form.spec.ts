import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { site } from '../src/config/site';

interface Api {
  status: number;
  sent: Record<string, unknown>[];
}

// Opens the page with the form pointed at a mock endpoint.
async function open(page: Page, status = 200): Promise<Api> {
  const api: Api = { status, sent: [] };
  await page.route('**/api/quote', async (route) => {
    api.sent.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: api.status, json: {} });
  });
  await page.goto('/');
  await page.locator('#quote-form').evaluate((form) => {
    (form as HTMLElement).dataset.endpoint = '/api/quote';
  });
  return api;
}

// The form ignores anything finished within 3 seconds of its own start (when its script ran).
// Waiting 3.1 s from the first call here, which is always after that start, means a slow page load
// can't make a test look like a bot.
async function pastBotCheck(page: Page): Promise<void> {
  const form = page.locator('#quote-form');
  await form.evaluate((el) => ((el as HTMLElement).dataset.seen ??= String(performance.now())));
  await page.waitForFunction(
    () => performance.now() > Number(document.getElementById('quote-form')!.dataset.seen) + 3100,
  );
}

const button = (page: Page, name: string) =>
  page.locator('#quote-form').getByRole('button', { name, exact: true });
const stepHeading = (page: Page, n: number) => page.locator(`.form__step[data-step="${n}"] h3`);

async function fillAll(page: Page): Promise<void> {
  await page.locator('[name="services"][value="payroll"]').check();
  await page.locator('[name="services"][value="compliance"]').check();
  await page.locator('#f-headcount').selectOption('26–100');
  await button(page, 'Next').click();
  await page.locator('#f-company').fill('  Acme Textiles  ');
  await page.locator('#f-city').fill('Jaipur');
  await button(page, 'Next').click();
  await page.locator('#f-name').fill('Asha Verma');
  await page.locator('#f-email').fill('asha@acme.example');
  await page.locator('#f-phone').fill('+91 90019 65072');
  await page.locator('#f-consent').check();
  await pastBotCheck(page);
}

test('with JavaScript the form is three steps', async ({ page }) => {
  await open(page);
  await expect(stepHeading(page, 1)).toBeVisible();
  await expect(stepHeading(page, 2)).toBeHidden();
  await expect(stepHeading(page, 3)).toBeHidden();
  await expect(page.locator('.form__progress')).toContainText('Step 1/3');
  await expect(button(page, 'Back')).toBeHidden();
  await expect(button(page, 'Request a quote')).toBeHidden();
  // The privacy note is on every step.
  await expect(page.locator('.form__privacy')).toBeVisible();
});

test('validation: each step blocks until it is right, with linked errors', async ({ page }) => {
  await open(page);

  await button(page, 'Next').click();
  const servicesError = page.locator('#f-services-error');
  await expect(servicesError).toHaveText('Choose at least one service.');
  await expect(page.locator('#f-services')).toHaveAttribute('aria-describedby', /f-services-error/);
  await expect(page.locator('#f-summary a')).toHaveText(['Choose at least one service.']);
  await expect(page.locator('[name="services"]').first()).toBeFocused();
  await expect(stepHeading(page, 2)).toBeHidden();

  // Fixing the field clears its error at once.
  await page.locator('[name="services"][value="staffing"]').check();
  await expect(servicesError).toBeHidden();
  await expect(page.locator('#f-summary')).toBeEmpty();
  await button(page, 'Next').click();
  await expect(stepHeading(page, 2)).toBeFocused();
  await expect(page.locator('.form__progress')).toContainText('Step 2/3');

  await page.locator('#f-company').fill('   ');
  await button(page, 'Next').click();
  const company = page.locator('#f-company');
  await expect(page.locator('#f-company-error')).toBeVisible();
  await expect(company).toHaveAttribute('aria-invalid', 'true');
  await expect(company).toHaveAttribute('aria-describedby', 'f-company-error');
  await expect(company).toBeFocused();
  // The error shows on the field itself (--error), not only in the message under it.
  await expect(company).toHaveCSS('border-color', 'rgb(239, 68, 68)');
  await company.fill('Acme');
  await expect(company).not.toHaveAttribute('aria-invalid', 'true');
  await button(page, 'Next').click();
  await expect(stepHeading(page, 3)).toBeFocused();

  await page.locator('#f-name').fill('Asha');
  await page.locator('#f-email').fill('not-an-email');
  await page.locator('#f-phone').fill('12345');
  await button(page, 'Request a quote').click();
  await expect(page.locator('#f-summary a')).toHaveCount(3);
  await expect(page.locator('#f-email')).toBeFocused();
  await expect(page.locator('#f-phone')).toHaveAttribute(
    'aria-describedby',
    'f-phone-error f-phone-hint',
  );
  await expect(page.locator('#f-consent-error')).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).include('#quote').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  // Errors follow the language.
  await page.locator('[data-lang="hi"]').click();
  await expect(page.locator('#f-consent-error')).toContainText('बॉक्स पर टिक करें');
  await expect(page.locator('#f-summary a').first()).toContainText('ईमेल');
});

test('phone accepts Indian mobiles with or without +91', async ({ page }) => {
  await open(page);
  await page.locator('[name="services"]').first().check();
  await button(page, 'Next').click();
  await page.locator('#f-company').fill('Acme');
  await button(page, 'Next').click();
  // Consent stays unticked, so nothing is ever sent.
  const error = page.locator('#f-phone-error');
  for (const good of ['9001965072', '+919001965072', '+91 90019 65072', '90019-65072']) {
    await page.locator('#f-phone').fill(good);
    await button(page, 'Request a quote').click();
    await expect(error, good).toBeHidden();
  }
  for (const bad of ['12345', '5001965072', '900196507222', '+1 90019 65072']) {
    await page.locator('#f-phone').fill(bad);
    await button(page, 'Request a quote').click();
    await expect(error, bad).toBeVisible();
  }
});

test('Back keeps what was typed', async ({ page }) => {
  await open(page);
  await page.locator('[name="services"][value="payroll"]').check();
  await button(page, 'Next').click();
  await page.locator('#f-company').fill('Acme');
  await page.locator('#f-message').fill('Need 40 loaders by March.');
  await expect(page.locator('#f-message-count')).toHaveText('25');
  await button(page, 'Back').click();
  await expect(stepHeading(page, 1)).toBeFocused();
  await expect(page.locator('[name="services"][value="payroll"]')).toBeChecked();
  await button(page, 'Next').click();
  await expect(page.locator('#f-company')).toHaveValue('Acme');
});

test('success: posts JSON once and shows the thank-you state', async ({ page }) => {
  const api = await open(page);
  await fillAll(page);
  await button(page, 'Request a quote').click();

  await expect(page.locator('#f-success-title')).toBeFocused();
  await expect(page.locator('#f-success')).toContainText('we’ve received your enquiry');
  await expect(page.locator('#f-success')).toContainText('Mon–Sat, 9:30 AM – 6:30 PM IST');
  await expect(page.locator(`#f-success a[href="${site.whatsapp}"]`)).toBeVisible();
  await expect(page.locator(`#f-success a[href="tel:${site.phoneE164}"]`)).toBeVisible();
  await expect(page.locator('.form__body')).toBeHidden();

  expect(api.sent).toEqual([
    {
      lang: 'en',
      services: ['payroll', 'compliance'],
      headcount: '26–100',
      industry: '',
      company: 'Acme Textiles',
      city: 'Jaipur',
      message: '',
      name: 'Asha Verma',
      email: 'asha@acme.example',
      phone: '+91 90019 65072',
      consent: 'yes',
    },
  ]);
  // Form data never reaches the URL.
  expect(new URL(page.url()).search).toBe('');

  const { violations } = await new AxeBuilder({ page }).include('#quote').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test('failure: says so, keeps the data, and a retry can succeed', async ({ page }) => {
  const api = await open(page, 500);
  await fillAll(page);
  await button(page, 'Request a quote').click();

  const failure = page.locator('#f-failure');
  await expect(failure).toContainText('We couldn’t send your enquiry.');
  await expect(failure.locator(`a[href="tel:${site.phoneE164}"]`)).toBeVisible();
  await expect(failure.locator(`a[href="${site.whatsapp}"]`)).toBeVisible();
  await expect(page.locator('#f-name')).toHaveValue('Asha Verma');
  await expect(button(page, 'Request a quote')).toBeEnabled();
  await button(page, 'Back').click();
  await expect(page.locator('#f-company')).toHaveValue('  Acme Textiles  ');
  await button(page, 'Next').click();

  api.status = 200;
  await button(page, 'Request a quote').click();
  await expect(page.locator('#f-success')).toBeVisible();
  expect(api.sent).toHaveLength(2);
});

test('no endpoint configured: the error state, not a silent drop', async ({ page }) => {
  test.skip(site.form.endpoint !== '', 'site.form.endpoint is set');
  await page.goto('/');
  await fillAll(page);
  await button(page, 'Request a quote').click();
  await expect(page.locator('#f-failure')).toBeVisible();
  await expect(page.locator('#f-email')).toHaveValue('asha@acme.example');
});

test('honeypot: a filled trap field sends nothing', async ({ page }) => {
  const api = await open(page);
  await fillAll(page);
  await page.locator('[name="website"]').evaluate((el) => ((el as HTMLInputElement).value = 'x'));
  await button(page, 'Request a quote').click();
  await expect(page.locator('#f-success')).toBeVisible();
  expect(api.sent).toEqual([]);
});

test('keyboard only: the whole form can be completed', async ({ page }) => {
  const api = await open(page);
  const tabTo = async (target: Locator) => {
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error(`Tab never reached ${target}`);
  };

  await page.locator('#quote-h').scrollIntoViewIfNeeded();
  await page.locator('[name="services"]').first().focus();
  await page.keyboard.press('Space');
  await tabTo(button(page, 'Next'));
  await page.keyboard.press('Enter');
  await expect(stepHeading(page, 2)).toBeFocused();

  await tabTo(page.locator('#f-company'));
  await page.keyboard.type('Acme');
  // Enter in a field moves on; it does not send the form early.
  await page.keyboard.press('Enter');
  await expect(stepHeading(page, 3)).toBeFocused();
  expect(api.sent).toEqual([]);

  await tabTo(page.locator('#f-name'));
  await page.keyboard.type('Asha Verma');
  await tabTo(page.locator('#f-email'));
  await page.keyboard.type('asha@acme.example');
  await tabTo(page.locator('#f-phone'));
  await page.keyboard.type('9001965072');
  await tabTo(page.locator('#f-consent'));
  await page.keyboard.press('Space');
  await pastBotCheck(page);
  await tabTo(button(page, 'Request a quote'));
  await page.keyboard.press('Enter');

  await expect(page.locator('#f-success-title')).toBeFocused();
  expect(api.sent).toHaveLength(1);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('one long form with every field and a submit button', async ({ page }) => {
    await page.goto('/');
    for (const n of [1, 2, 3]) await expect(stepHeading(page, n)).toBeVisible();
    await expect(button(page, 'Request a quote')).toBeVisible();
    await expect(button(page, 'Next')).toBeHidden();
    await expect(page.locator('.field__error:visible')).toHaveCount(0);
    await expect(page.locator('#quote-form')).toHaveAttribute('method', 'post');
  });
});
