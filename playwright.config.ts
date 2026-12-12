import { defineConfig, devices } from '@playwright/test'

const reuseExistingServer = !process.env.CI

/**
 * Браузерный сценарий с настоящим бэкендом и клиентом (docs/spec/testing.md).
 * Бэкенд стартует с рабочими часами во все дни: CALENDAR_PRESET=every-day.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx tsx backend/index.ts',
      url: 'http://localhost:3001/api/health',
      env: { CALENDAR_PRESET: 'every-day' },
      reuseExistingServer,
    },
    {
      command: 'npx vite --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer,
    },
  ],
})
