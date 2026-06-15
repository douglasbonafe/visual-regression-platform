import type { Page } from "@playwright/test";
import * as path from "path";
import type { Viewport } from "../types";
import { ensureDir } from "../utils/fs";

export interface ScreenshotOptions {
  name: string;
  page: Page;
  viewport: Viewport;
  snapshotsDir: string;
  fullPage?: boolean;
  mask?: string[]; // CSS selectors of elements to mask (e.g. dynamic content)
  waitFor?: string | number; // selector or ms to wait before capture
}

/**
 * Captures a screenshot for a given viewport, handles masking of
 * dynamic elements (dates, user avatars, ads, etc.) — same pattern
 * Percy/Applitools use to reduce flaky diffs.
 */
export async function captureScreenshot(opts: ScreenshotOptions): Promise<string> {
  const { name, page, viewport, snapshotsDir, fullPage = true, mask = [], waitFor } = opts;

  // Set viewport
  await page.setViewportSize({ width: viewport.width, height: viewport.height });

  // Wait for stability
  if (typeof waitFor === "number") {
    await page.waitForTimeout(waitFor);
  } else if (typeof waitFor === "string") {
    await page.waitForSelector(waitFor, { state: "visible" });
  }

  // Disable CSS animations for deterministic captures
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        transition-delay: 0s !important;
      }
    `,
  });

  // Wait for network idle
  await page.waitForLoadState("networkidle");

  // Build mask locators
  const maskLocators = mask.map((selector) => page.locator(selector));

  const outputPath = path.join(snapshotsDir, "actual", viewport.name, `${name}.png`);
  ensureDir(path.dirname(outputPath));

  await page.screenshot({
    path: outputPath,
    fullPage,
    animations: "disabled",
    mask: maskLocators,
    maskColor: "#FF00FF", // magenta mask — easy to spot in reviews
  });

  return outputPath;
}
