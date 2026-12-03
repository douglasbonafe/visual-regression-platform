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
  /** CSS selectors of dynamic content (order numbers, timestamps) to paint over. */
  mask?: string[];
  /** A CSS selector to wait for, or a number of milliseconds to wait. */
  waitFor?: string | number;
}

const FREEZE_MOTION_CSS = `
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    caret-color: transparent !important;
  }
`;

/**
 * Captures one screenshot at one viewport into
 * `<snapshotsDir>/actual/<viewport>/<name>.png` and returns that path.
 */
export async function captureScreenshot(opts: ScreenshotOptions): Promise<string> {
  const { name, page, viewport, snapshotsDir, fullPage = true, mask = [], waitFor } = opts;

  await page.setViewportSize({ width: viewport.width, height: viewport.height });

  if (typeof waitFor === "number") {
    await page.waitForTimeout(waitFor);
  } else if (typeof waitFor === "string") {
    await page.locator(waitFor).first().waitFor({ state: "visible" });
  }

  await page.addStyleTag({ content: FREEZE_MOTION_CSS });
  await page.waitForLoadState("networkidle");
  // Web fonts load asynchronously; a capture taken before they are ready
  // renders fallback glyphs and produces a false diff.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  const outputPath = path.join(snapshotsDir, "actual", viewport.name, `${name}.png`);
  ensureDir(path.dirname(outputPath));

  await page.screenshot({
    path: outputPath,
    fullPage,
    animations: "disabled",
    caret: "hide",
    mask: mask.map((selector) => page.locator(selector)),
    maskColor: "#FF00FF",
  });

  return outputPath;
}
