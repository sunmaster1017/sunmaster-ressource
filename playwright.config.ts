import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:43179'
export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 43179 --strictPort',
    url: baseURL,
  },
})
