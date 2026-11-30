import { defineConfig } from '@playwright/test';

// Tests run against the production build, the same files that ship.
// "npm test" runs Chromium; "npm run test:all" adds Firefox and WebKit
// (first: npx playwright install firefox webkit).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    {
      name: 'chromium',
      // Full Chromium in its new headless mode: WebGL runs on the real GPU, as it does for
      // visitors. The default headless shell falls back to slow software rendering.
      use: { channel: 'chromium' },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
  },
});
