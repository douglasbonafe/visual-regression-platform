import { test, expect } from "@playwright/test";
import { visualSnapshot } from "../../src/core/vrp";
import { configure } from "../../src/core/vrp";

// Configure once per suite
test.beforeAll(() => {
  configure({
    threshold: 0.1,
    maxDiffRatio: 0.01,
    autoApproveNew: process.env.VRP_AUTO_APPROVE === "true",
    viewports: [
      { name: "mobile", width: 375, height: 812 },
      { name: "desktop", width: 1440, height: 900 },
    ],
  });
});

test.describe("Playwright.dev — Visual Regression Demo", () => {
  test("homepage", async ({ page }) => {
    await page.goto("/");

    const results = await visualSnapshot(page, "homepage", {
      // Mask dynamic elements that would cause flaky diffs
      mask: ["[data-testid='version-badge']", ".announcement-bar"],
      waitFor: "networkidle",
    });

    for (const result of results) {
      expect(result.status, `[${result.viewport}] ${result.error}`).not.toBe(
        "failed"
      );
    }
  });

  test("docs page — mobile only", async ({ page }) => {
    await page.goto("/docs/intro");

    const results = await visualSnapshot(page, "docs-intro", {
      viewports: [{ name: "mobile", width: 375, height: 812 }],
      fullPage: false, // Above-the-fold only
    });

    for (const result of results) {
      expect(result.status, `[${result.viewport}] ${result.error}`).not.toBe(
        "failed"
      );
    }
  });

  test("component interaction — button hover state", async ({ page }) => {
    await page.goto("/");

    // Navigate to a specific component
    const getStartedBtn = page.getByRole("link", { name: /get started/i }).first();
    await getStartedBtn.waitFor({ state: "visible" });
    await getStartedBtn.hover();

    const results = await visualSnapshot(page, "homepage-btn-hover", {
      viewports: [{ name: "desktop", width: 1440, height: 900 }],
      fullPage: false,
    });

    for (const result of results) {
      expect(result.status, `[${result.viewport}] ${result.error}`).not.toBe(
        "failed"
      );
    }
  });
});
