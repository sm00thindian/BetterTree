import { defineConfig, devices } from '@playwright/test'

// Locally uses the installed Google Chrome (no browser download needed).
// CI installs Playwright's Chromium and sets PW_CHANNEL=chromium.
const channel = process.env.PW_CHANNEL ?? 'chrome'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5188/', ...devices['Desktop Chrome'], channel: channel === 'chromium' ? undefined : channel },
  projects: [
    { name: 'desktop' },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: channel === 'chromium' ? undefined : channel } },
  ],
  webServer: { command: 'npx vite --port 5188 --strictPort --bypass-lock', url: 'http://localhost:5188/', reuseExistingServer: !process.env.CI },
})
