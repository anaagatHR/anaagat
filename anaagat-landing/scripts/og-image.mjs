// Makes public/og-image.jpg (1200×630): the hero with the constellation poster, dark theme.
// Run "npm run build && npm run preview" in another terminal first, then "npm run og".
import { chromium } from 'playwright';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1200, height: 630 },
  colorScheme: 'dark',
  reducedMotion: 'reduce', // the still poster, not the live scene
});
const page = await context.newPage();
await page.goto('http://localhost:4173/');
await page.addStyleTag({
  // Only the brand, the headline and the constellation.
  content: `.header__tools, .nav, .badge, .hero .cta-row, .scroll-hint { display: none !important }
            .hero { min-height: 630px; padding-block: 0 } .header { position: absolute; inset: 0 0 auto }
            .hero__sub { max-width: 46ch }`,
});
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: 'public/og-image.jpg',
  type: 'jpeg',
  quality: 88,
  clip: { x: 0, y: 0, width: 1200, height: 630 },
});
await browser.close();
console.log('Wrote public/og-image.jpg');
