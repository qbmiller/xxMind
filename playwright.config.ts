import { defineConfig } from "playwright/test"

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 10_000,
  use: {
    baseURL: "http://127.0.0.1:1421",
    channel: "chrome",
    headless: true,
  },
  webServer: {
    command: "pnpm dev --host 127.0.0.1 --port 1421",
    url: "http://127.0.0.1:1421",
    reuseExistingServer: true,
  },
})
