import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sceneProgress } from '../src/motion/story';

// ?tier=low keeps the scene light and switches off the frame-time guard, so a busy test machine
// can't demote the page to the poster halfway through a test.
const STORY = '/?tier=low';

/** Scrolls the pinned hero to scroll progress s (0..1), without smooth scrolling. */
const scrollStory = (page: Page, s: number) =>
  page.evaluate((s) => {
    const track = document.getElementById('story')!;
    const top = track.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + s * (track.offsetHeight - innerHeight), behavior: 'instant' });
  }, s);

/** Opens the page with the opening already seen, and waits for the scene. */
async function openStory(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('seen', '1'));
  await page.goto(STORY);
  await expect(page.locator('.hero__gl canvas')).toHaveCSS('opacity', '1');
}

const panel = (page: Page, tint: string) =>
  page.locator(`.chapter[data-tint="${tint}"] .chapter__copy`);
const tick = (page: Page, n: number) => page.locator(`.rail a[href="#step-${n}"]`);

test('scene progress: each chapter forms, then holds, and the outro ends on 5', () => {
  expect(sceneProgress(0)).toBe(0);
  expect(sceneProgress(0.09)).toBe(0);
  expect(sceneProgress(0.155)).toBeCloseTo(0.5);
  expect(sceneProgress(0.25)).toBe(1); // holding on Hire
  expect(sceneProgress(0.45)).toBe(2);
  expect(sceneProgress(0.65)).toBe(3);
  expect(sceneProgress(0.85)).toBe(4);
  expect(sceneProgress(1)).toBe(5);
  // It never runs backwards as the page scrolls down.
  let last = 0;
  for (let s = 0; s <= 1.0001; s += 0.001) {
    const u = sceneProgress(s);
    expect(u).toBeGreaterThanOrEqual(last);
    last = u;
  }
});

test('the opening plays once per session and leaves the headline as plain text', async ({
  page,
}) => {
  await page.goto(STORY);
  const html = page.locator('html');
  await expect(html).toHaveClass(/has-story/);
  await expect(html).not.toHaveClass(/intro/, { timeout: 10_000 });
  await expect(page.locator('#hero-h1')).toHaveCSS('opacity', '1');
  await expect(page.locator('.hero__sub')).toHaveCSS('opacity', '1');
  // SplitText's line and character wrappers are gone again.
  await expect(page.locator('#hero-h1 div')).toHaveCount(0);
  await expect(page.locator('#hero-h1')).toHaveText(/Hire, deploy, pay, comply\.\s*One partner\./);

  await page.reload();
  await expect(page.locator('.hero__gl canvas')).toBeAttached();
  await expect(html).not.toHaveClass(/intro/);
});

test('any key ends the opening at once', async ({ page }) => {
  await page.goto(STORY);
  await page.keyboard.press('Tab');
  await expect(page.locator('html')).not.toHaveClass(/intro/, { timeout: 1500 });
  await expect(page.locator('.hero .cta-row')).toHaveCSS('opacity', '1');
});

test('scroll story: copy, rail and labels follow the scroll, and reverse', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStory(page);
  await expect(page.locator('.hero__copy')).toHaveCSS('opacity', '1');
  await expect(panel(page, 'hire')).toHaveCSS('opacity', '0');

  await scrollStory(page, 0.45);
  await expect(panel(page, 'deploy')).toHaveCSS('opacity', '1');
  await expect(panel(page, 'hire')).toHaveCSS('opacity', '0');
  await expect(page.locator('.hero__copy')).toHaveCSS('opacity', '0');
  await expect(tick(page, 2)).toHaveAttribute('aria-current', 'step');
  // The four site labels are pinned to the icons: on screen, in the right half, in reading order.
  const labels = page.locator('[data-anchor="sites"] > li');
  await expect(labels.first()).toHaveCSS('opacity', '1');
  const xs = [];
  for (const label of await labels.all()) {
    const box = (await label.boundingBox())!;
    expect(box.x).toBeGreaterThan(600);
    expect(box.x + box.width).toBeLessThan(1440);
    xs.push(box.x);
  }
  expect(xs).toEqual([...xs].sort((a, b) => a - b));

  await scrollStory(page, 0.85);
  await expect(panel(page, 'comply')).toHaveCSS('opacity', '1');
  await expect(tick(page, 4)).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-anchor="orbit"] > .is-lit')).toHaveCount(5);

  // Back to the top: everything is as it was.
  await scrollStory(page, 0);
  await expect(page.locator('.hero__copy')).toHaveCSS('opacity', '1');
  await expect(panel(page, 'comply')).toHaveCSS('opacity', '0');
  await expect(page.locator('.rail [aria-current]')).toHaveCount(0);
  await expect(page.locator('[data-anchor="orbit"] > .is-lit')).toHaveCount(0);
});

test('rail links jump to their chapter, by mouse and by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStory(page);
  await tick(page, 3).click();
  await expect(tick(page, 3)).toHaveAttribute('aria-current', 'step', { timeout: 10_000 });
  await expect(panel(page, 'pay')).toHaveCSS('opacity', '1');

  await tick(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(tick(page, 1)).toHaveAttribute('aria-current', 'step', { timeout: 10_000 });
  await expect(panel(page, 'hire')).toHaveCSS('opacity', '1');
});

test('"How it works" lands on chapter 1, not on the top of the pinned hero', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStory(page);
  await page.locator('.header .nav a', { hasText: 'How it works' }).click();
  await expect(tick(page, 1)).toHaveAttribute('aria-current', 'step', { timeout: 10_000 });
});

test('outro: the closing line shows and the point lands in "Get a quote"', async ({ page }) => {
  await openStory(page);
  await scrollStory(page, 1);
  const outro = page.locator('.outro');
  await expect(outro).toHaveCSS('opacity', '1');
  await expect(outro).toContainText('Four jobs.');
  await expect(outro.locator('.btn')).toHaveClass(/is-lit/);
  await expect(page.locator('.hero__gl')).toHaveCSS('opacity', '0');
  // Scrolling back brings the scene back.
  await scrollStory(page, 0.85);
  await expect(page.locator('.hero__gl')).toHaveCSS('opacity', '1');
  await expect(outro).toBeHidden();
});

test('phone: the copy sits in a card under the shape, nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openStory(page);
  for (const [s, tint] of [
    [0.25, 'hire'],
    [0.45, 'deploy'],
    [0.65, 'pay'],
    [0.85, 'comply'],
  ] as const) {
    await scrollStory(page, s);
    await expect(panel(page, tint)).toHaveCSS('opacity', '1');
    const box = (await panel(page, tint).boundingBox())!;
    expect(box.y).toBeGreaterThan(844 * 0.5); // the top of the screen is left to the shape
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});

test('reduced motion: nothing pins and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-motion', 'off');
  await expect(html).not.toHaveClass(/has-story|intro|lenis/);
  await expect(page.locator('.hero__gl canvas')).toHaveCount(0);
  await expect(page.locator('.hero__poster')).toBeVisible();
  // Chapters are plain stacked sections with their figures; the marquee is a static wrapped list.
  await expect(page.locator('.chapter .fig').first()).toBeVisible();
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.marquee > li')).toHaveCount(8);

  // Scroll through the whole page: no CSS or Web Animations run, and nothing is transformed.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 700) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y);
    await page.waitForTimeout(250);
    const moving = await page.evaluate(() => {
      const running = document.getAnimations().filter((a) => a.playState === 'running').length;
      const moved = [...document.querySelectorAll<HTMLElement>('main *, .header')].filter((el) => {
        if (el.closest('.stack')) return false; // the plates' fixed 3D pose is not movement
        // Scroll effects and reveals all work through "transform"; at rest it must be none or identity.
        const { transform } = getComputedStyle(el);
        return transform !== 'none' && transform !== 'matrix(1, 0, 0, 1, 0, 0)';
      });
      return { running, moved: moved.map((el) => el.className) };
    });
    expect(moving).toEqual({ running: 0, moved: [] });
  }
  // The pages stay open: nothing scrubs the stack closed.
  expect(
    await page.locator('.stack').evaluate((el) => getComputedStyle(el).getPropertyValue('--k')),
  ).toBe('1.3');
});

test('services: one row is open, the rows advance by themselves, and a choice stops that', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?tier=none');
  const rows = page.locator('.svc__item');
  const open = page.locator('.svc__item.is-open');
  await expect(rows).toHaveCount(5);
  await expect(open).toHaveCount(1);
  await expect(rows.first()).toHaveClass(/is-open/);
  await expect(rows.first().locator('.svc__tab')).toHaveAttribute('aria-expanded', 'true');
  await expect(rows.nth(1).locator('.svc__body')).toBeHidden();

  // On screen, the live icon draws and the next row opens without anyone touching it.
  await page.locator('.svc').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.mouse.move(5, 5);
  const creature = page.locator('.svc__creature');
  await expect(creature).toBeVisible();
  await expect
    .poll(() =>
      creature.evaluate((el: HTMLCanvasElement) => {
        const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
        return data.some((value, i) => i % 4 === 3 && value > 0);
      }),
    )
    .toBe(true);
  await expect(rows.nth(1)).toHaveClass(/is-open/, { timeout: 8000 });

  // A click opens that row and ends the cycle.
  await rows.nth(3).locator('.svc__tab').click();
  await expect(open).toHaveCount(1);
  await expect(rows.nth(3)).toHaveClass(/is-open/);
  await expect(rows.nth(3).locator('.svc__body p')).toBeVisible();
  await expect(rows.nth(1).locator('.svc__tab')).toHaveAttribute('aria-expanded', 'false');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(5500);
  await expect(rows.nth(3)).toHaveClass(/is-open/);
});

test('industries: each column has a line icon, and with motion on the icons move', async ({
  page,
}) => {
  await page.goto('/?tier=none');
  await expect(page.locator('.ind__item')).toHaveCount(4);
  await expect(page.locator('.ind__icon .ani')).toHaveCount(4);
  await page.locator('.ind').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(page.locator('.ind__icon .ani').first()).toBeVisible();
  // One moving part from each icon: smoke, a wheel, the heartbeat, a line of code.
  for (const part of ['.ani__puff', '.ani__wheel', '.ani__beat', '.ani__code--1']) {
    await expect(page.locator(part).first()).not.toHaveCSS('animation-name', 'none');
  }

  // Motion off: the same drawings, still.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.ind__icon .ani')).toHaveCount(4);
  await expect(page.locator('.ani__wheel').first()).toHaveCSS('animation-name', 'none');
});

test('services on a phone: rows open on a tap, with no live canvas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?tier=none');
  const rows = page.locator('.svc__item');
  await expect(page.locator('.svc__creature')).toBeHidden();
  await expect(rows.first().locator('.svc__body p')).toBeVisible();
  await rows.nth(2).locator('.svc__tab').click();
  await expect(rows.nth(2).locator('.svc__body p')).toBeVisible();
  await expect(rows.first().locator('.svc__body')).toBeHidden();
  // Nothing advances by itself here: the page must not move under a reader's thumb.
  await page.waitForTimeout(5500);
  await expect(rows.nth(2)).toHaveClass(/is-open/);
});

test('the stack arrives closed and opens into four pages as it scrolls in', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?tier=none'); // no pinned story: the stack is a short scroll away
  const stack = page.locator('.stack');
  const k = () => stack.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--k')));
  await expect.poll(k).toBeLessThan(0.2);
  await expect(stack.locator('.plate--slab')).toHaveCSS('opacity', '1');
  await stack.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(k).toBeGreaterThan(1.25);
  await expect(stack.locator('.plate--slab')).toHaveCSS('opacity', '0');
  await expect(stack.locator('.plate[data-tint="hire"] span')).toHaveCSS('opacity', '1');
});

test('motion toggle: switches live, keeps what was typed, and is remembered', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('seen', '1'));
  await page.goto(STORY);
  const html = page.locator('html');
  const toggle = page.locator('#motion-toggle');
  await expect(html).toHaveClass(/has-story/);
  await expect(toggle).toHaveText('Motion: On');
  await page.locator('[name="services"][value="payroll"]').check();
  await page.locator('#f-headcount').selectOption('26–100');

  await toggle.click();
  await expect(html).toHaveAttribute('data-motion', 'off');
  await expect(html).not.toHaveClass(/has-story|lenis/);
  await expect(toggle).toHaveText('Motion: Off');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.hero__gl canvas')).toHaveCount(0);
  await expect(page.locator('.marquee > li')).toHaveCount(8);
  await expect(page.locator('[name="services"][value="payroll"]')).toBeChecked();
  await expect(page.locator('#f-headcount')).toHaveValue('26–100');

  await page.reload();
  await expect(html).toHaveAttribute('data-motion', 'off');
  await expect(html).not.toHaveClass(/has-story/);

  await toggle.click();
  await expect(html).toHaveAttribute('data-motion', 'on');
  await expect(html).toHaveClass(/has-story/);
  await expect(page.locator('.marquee > li')).toHaveCount(32);
  // The toggle is in the footer, far from the hero: the scene is only built once it is near.
  await expect(page.locator('.hero__gl canvas')).toHaveCount(0);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.locator('.hero__gl canvas')).toBeAttached();
});

test('?tier=none: the poster and stacked chapters, with a clean console', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/?tier=none');
  await expect(page.locator('html')).not.toHaveClass(/has-story/);
  await expect(page.locator('.hero__poster')).toBeVisible();
  await expect(page.locator('.hero__gl canvas')).toHaveCount(0);
  await expect(page.locator('.chapter .fig').first()).toBeVisible();
  expect(problems).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`layout stays put from load through a full scroll at ${width}px (CLS ≤ 0.02)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => {
      const w = window as Window & { cls?: number };
      w.cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          w.cls! += (entry as PerformanceEntry & { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(STORY);
    await expect(page.locator('html')).not.toHaveClass(/intro/, { timeout: 10_000 });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y);
      await page.waitForTimeout(120);
    }
    const cls = await page.evaluate(() => (window as Window & { cls?: number }).cls);
    expect(cls).toBeLessThanOrEqual(0.02);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe: mid-story and outro (${theme})`, async ({ page, browserName }) => {
    // Same known issue as in a11y.spec.ts.
    test.fixme(browserName === 'firefox', 'Firefox page crash during axe');
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await openStory(page);
    for (const [s, ready] of [
      [0.45, panel(page, 'deploy')],
      [1, page.locator('.outro')],
    ] as const) {
      await scrollStory(page, s);
      await expect(ready).toHaveCSS('opacity', '1');
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
        [],
      );
    }
  });
}
