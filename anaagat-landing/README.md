# Anaagat Humanpower — landing page

A static landing page for anaagathr.com: Vite + TypeScript, no framework. The hero is a WebGL particle
scene (three.js) that tells the business in a pinned scroll story: constellation → Hire → Deploy → Pay
→ Comply → one point. Everything on the page is real text and works without JavaScript.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173, live reload
npm run build      # type-check, then build to dist/
npm run preview    # serve dist/ on http://localhost:4173
```

Deploy the `dist/` folder to any static host.

## Before launch: what to fill in

Everything lives in `src/config/site.ts`.

| Field                 | What to do                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form.endpoint`       | URL that accepts `POST` with a JSON body: `/api/quote`, the Pages Function in the repo root (see "The quote form" in the root README). It does not exist under `npm run dev` or `npm run preview`, so there the form shows its error state. |
| `stats[].value`       | Real numbers only. A stat with `null` is hidden; if all four are `null` the whole strip is left out of the page.                                                                                                                            |
| `recruitkrUrl`        | Confirm the RecruitKr address.                                                                                                                                                                                                              |
| `showLabourCodesNote` | Set `true` once the Labour Codes line in the compliance section is approved.                                                                                                                                                                |
| phone, hours, address | Used by the header, contact section, open-now badge and the JSON-LD.                                                                                                                                                                        |

The form posts: `lang`, `services[]`, `headcount`, `industry`, `company`, `city`, `message`, `name`,
`email`, `phone`, `consent`.

Text is in `src/i18n/en.ts` and `src/i18n/hi.ts`. **Have a native speaker review the Hindi before launch.**

Brand files (logos in `public/brand/`, favicons, app icons, `public/og-image.jpg`) all come from
`scripts/brand-assets.mjs`. Its header lists the tools it needs; they are not project dependencies.

## How the hero decides what to show

A small inline script (in `vite.config.ts`) runs before first paint and sets the mode on `<html>`.

| Situation                                                           | Result                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Motion on, WebGL2 available                                         | Live scene, pinned scroll story (400vh on wide screens, 260vh stacked).   |
| Reduced motion (system setting) or the footer's "Motion: Off"       | Still poster of the constellation, chapters as ordinary stacked sections. |
| No WebGL, or the device can't hold 28 ms a frame at the lowest tier | Same as above.                                                            |
| No JavaScript                                                       | Same as above, English.                                                   |

Tiers (`src/scene/tier.ts`): high 40,000 particles, mid 18,000, low 8,000. Force one for testing with
`?tier=high|mid|low|none`. `window.__hero` reports the tier in use and the measured median frame time.

## Checks

```bash
npm run lint
npm test             # Playwright, Chromium (real GPU)
npm run test:all     # plus Firefox and WebKit: npx playwright install firefox webkit
npm run lhci         # Lighthouse, mobile profile, 3 runs, asserts the budgets
npm run lhci -- --collect.settings.preset=desktop
```

## Budgets and where they stand (1 Dec 2026, Intel UHD 620 laptop)

| Budget                               | Measured                                                         |
| ------------------------------------ | ---------------------------------------------------------------- |
| Initial JS ≤ 90 kB gzip              | 66 kB (app + gsap + lenis)                                       |
| three.js chunk ≤ 170 kB gzip, lazy   | 135 kB                                                           |
| Fonts ≤ 140 kB                       | English 135 kB. **Hindi 538 kB** (see below)                     |
| Lighthouse mobile: performance ≥ 90  | 92 to 97 over three runs; accessibility, best practices, SEO 100 |
| Lighthouse desktop: performance ≥ 95 | 99                                                               |
| LCP ≤ 2.0 s, CLS ≤ 0.02              | Mobile 0.8 to 0.9 s, 0.005. Desktop 0.8 s, 0                     |
| TBT ≤ 150 ms                         | Desktop 50 ms. **Mobile 210 to 330 ms** (see below)              |
| 60 fps                               | Median frame 16.7 ms, p95 16.9 ms, on all three tiers            |

### Not meeting target

- **Mobile TBT.** Under Lighthouse's 4× CPU slowdown, the page's first layout and starting three.js
  each make one long task. Two ways to bring it down, neither done: `content-visibility: auto` on the
  sections below the story (needs care with anchor links), or moving the scene into a worker with
  `OffscreenCanvas`.
- **Hindi fonts.** Each Devanagari face is about 100 kB and the design uses four (Mukta 400/500/700,
  Tiro italic). They load only on the Hindi page. Dropping Mukta 500 and the Tiro accent would bring
  it to roughly 235 kB.
- **Bloom** (optional in the brief) is left out: it would add a render pass and more of three.js.
- **Marquee pause on focus.** It pauses on hover; the chips are not focusable, so there is nothing to
  focus. The footer's Motion toggle stops it.
- **Browsers.** Tested in Chromium, Firefox and WebKit through Playwright. Not tested on real Safari
  for iOS or Samsung Internet. In Firefox, the automated accessibility scan crashes the page under the
  test runner while the scene is live (marked `fixme` in the tests); the same scan run directly in
  Firefox passes with no violations.

## Versions

gsap 3.15.1 · lenis 1.3.29 · three 0.187.0 · vite 6.4.6 · typescript 6.0.3 · @playwright/test 1.65.1 ·
@lhci/cli 0.16.1 · @axe-core/playwright 4.14.1 · eslint 10.16.0 · prettier 3.10.1 · @fontsource 5.3.0
(inter, inter-tight, playfair-display, jetbrains-mono, mukta, tiro-devanagari-hindi)
