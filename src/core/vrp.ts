import type { Page } from "@playwright/test";
import type { VRPConfig, SnapshotResult, Viewport } from "../types";
import { captureScreenshot } from "./screenshot";
import { compareScreenshots } from "./comparator";
import { approveSnapshot, getBaselinePath, hasBaseline } from "./baseline";
import { defaultConfig } from "../config/vrp.config";
import * as path from "path";
import { fileExists } from "../utils/fs";

let _config: VRPConfig = defaultConfig;

export function configure(config: Partial<VRPConfig>): void {
  _config = { ...defaultConfig, ...config };
}

/**
 * Core VRP assertion. Drop this into any Playwright test.
 *
 * @example
 * await visualSnapshot(page, "homepage");
 * await visualSnapshot(page, "checkout-step-1", { mask: [".price-tag"] });
 */
export async function visualSnapshot(
  page: Page,
  name: string,
  options: {
    viewports?: Viewport[];
    mask?: string[];
    waitFor?: string | number;
    fullPage?: boolean;
  } = {}
): Promise<SnapshotResult[]> {
  const config = _config;
  const viewports = options.viewports ?? config.viewports;
  const results: SnapshotResult[] = [];

  for (const viewport of viewports) {
    const actualPath = await captureScreenshot({
      name,
      page,
      viewport,
      snapshotsDir: config.snapshotsDir,
      fullPage: options.fullPage ?? true,
      mask: options.mask,
      waitFor: options.waitFor,
    });

    const baselinePath = getBaselinePath(name, viewport.name);
    const diffPath = path.join(config.snapshotsDir, "diff", viewport.name, `${name}.png`);

    // No baseline yet
    if (!hasBaseline(name, viewport.name) || !fileExists(baselinePath)) {
      if (config.autoApproveNew) {
        approveSnapshot(name, viewport.name, actualPath, "auto");
        results.push({
          name,
          viewport: viewport.name,
          status: "new",
          diffPixels: 0,
          diffRatio: 0,
          baselinePath,
          actualPath,
          diffPath,
        });
      } else {
        results.push({
          name,
          viewport: viewport.name,
          status: "new",
          diffPixels: 0,
          diffRatio: 0,
          baselinePath: "",
          actualPath,
          diffPath: "",
          error: `No baseline found. Run: npm run approve -- --name "${name}" --viewport "${viewport.name}"`,
        });
      }
      continue;
    }

    // Compare
    const comparison = await compareScreenshots({
      baselinePath,
      actualPath,
      diffPath,
      threshold: config.threshold,
    });

    const passed = comparison.diffRatio <= config.maxDiffRatio;

    results.push({
      name,
      viewport: viewport.name,
      status: passed ? "passed" : "failed",
      diffPixels: comparison.diffPixels,
      diffRatio: comparison.diffRatio,
      baselinePath,
      actualPath,
      diffPath,
      error: passed
        ? undefined
        : `Diff too large: ${(comparison.diffRatio * 100).toFixed(2)}% (${comparison.diffPixels}px changed, limit ${(config.maxDiffRatio * 100).toFixed(1)}%)`,
    });
  }

  return results;
}
