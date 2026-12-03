import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.DEMO_PORT ?? 4173);

export default defineConfig({
  timeout: 60_000,
  retries: 0, // a visual test that needs a retry is a flaky visual test
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["./reporter/html-reporter.ts"]],

  projects: [
    {
      // Pure Node tests of the diff engine, baseline store and report.
      name: "unit",
      testDir: "./tests/unit",
    },
    {
      // Browser tests against the demo storefront in demo-app/.
      name: "visual",
      testDir: "./tests/visual",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `http://localhost:${PORT}`,
        colorScheme: "light",
        locale: "en-US",
        timezoneId: "UTC",
        deviceScaleFactor: 1,
        launchOptions: {
          // Flags that remove host-dependent rendering differences
          // (LCD sub-pixel text, font hinting, GPU raster, colour profile).
          args: [
            "--font-render-hinting=none",
            "--disable-lcd-text",
            "--disable-gpu",
            "--force-color-profile=srgb",
            "--disable-skia-runtime-opts",
          ],
        },
      },
    },
  ],

  webServer: {
    command: `node demo-app/server.mjs`,
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
