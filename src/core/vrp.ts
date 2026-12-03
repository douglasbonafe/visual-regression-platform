import { test, type Page, type TestInfo } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import type { VRPConfig, SnapshotResult, Viewport } from "../types";
import { captureScreenshot } from "./screenshot";
import { compareScreenshots, type ComparisonOutput } from "./comparator";
import { approveSnapshot, getBaselinePath, hasBaseline, verifyChecksum } from "./baseline";
import { defaultConfig } from "../config/vrp.config";
import { fileExists } from "../utils/fs";

let _config: VRPConfig = { ...defaultConfig, updateBaselines: updateModeFromEnv() };

/** Sets the suite-wide configuration (merged over the defaults and the environment). */
export function configure(config: Partial<VRPConfig>): void {
  _config = { ...defaultConfig, updateBaselines: updateModeFromEnv(), ...config };
}

export function currentConfig(): VRPConfig {
  return _config;
}

/** `VRP_UPDATE_BASELINES=1` re-approves new and failed snapshots instead of failing. */
export function updateModeFromEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VRP_UPDATE_BASELINES === "1" || env.VRP_UPDATE_BASELINES === "true";
}

/** Pass/fail decision for one comparison. A change exactly at the limit passes. */
export function classify(
  comparison: ComparisonOutput,
  maxDiffRatio: number
): { status: "passed" | "failed"; error?: string } {
  if (comparison.sizeMismatch) {
    return {
      status: "failed",
      error: `Size changed: baseline ${comparison.sizeMismatch.baseline}, actual ${comparison.sizeMismatch.actual}`,
    };
  }
  if (comparison.diffRatio <= maxDiffRatio) return { status: "passed" };
  return {
    status: "failed",
    error:
      `Diff too large: ${(comparison.diffRatio * 100).toFixed(2)}% ` +
      `(${comparison.diffPixels}px changed, limit ${(maxDiffRatio * 100).toFixed(2)}%)`,
  };
}

export interface VisualSnapshotOptions {
  viewports?: Viewport[];
  mask?: string[];
  waitFor?: string | number;
  fullPage?: boolean;
  /** Per-call overrides of the suite configuration. */
  config?: Partial<VRPConfig>;
  /** Add the results to the HTML report (default true). */
  report?: boolean;
}

/**
 * Captures `name` at every viewport and compares each capture with its
 * approved baseline. Returns one result per viewport; it never throws on a
 * visual difference, so the caller decides what to assert.
 */
export async function visualSnapshot(
  page: Page,
  name: string,
  options: VisualSnapshotOptions = {}
): Promise<SnapshotResult[]> {
  const config: VRPConfig = { ..._config, ...options.config };
  const update = config.updateBaselines;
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
    const baselinePath = getBaselinePath(config.baselineDir, name, viewport.name);
    const diffPath = path.join(config.snapshotsDir, "diff", viewport.name, `${name}.png`);
    fs.rmSync(diffPath, { force: true });

    const base = { name, viewport: viewport.name, actualPath, baselinePath };

    if (!hasBaseline(config.baselineDir, name, viewport.name)) {
      if (config.autoApproveNew || update) {
        approveSnapshot(config.baselineDir, name, viewport.name, actualPath, update ? "update-mode" : "auto-approve");
        results.push({ ...base, status: "new", diffPixels: 0, diffRatio: 0, diffPath: "" });
      } else {
        results.push({
          ...base,
          status: "new",
          diffPixels: 0,
          diffRatio: 0,
          baselinePath: "",
          diffPath: "",
          error: `No approved baseline. Review the actual image, then run: npm run approve -- --name "${name}" --viewport "${viewport.name}"`,
        });
      }
      continue;
    }

    if (!verifyChecksum(config.baselineDir, name, viewport.name)) {
      results.push({
        ...base,
        status: "failed",
        diffPixels: 0,
        diffRatio: 0,
        diffPath: "",
        error: `Baseline ${baselinePath} does not match the checksum in manifest.json; it was changed without approval.`,
      });
      continue;
    }

    const comparison = compareScreenshots({
      baselinePath,
      actualPath,
      diffPath,
      threshold: config.threshold,
    });
    const verdict = classify(comparison, config.maxDiffRatio);

    if (verdict.status === "passed") {
      fs.rmSync(diffPath, { force: true });
    } else if (update) {
      approveSnapshot(config.baselineDir, name, viewport.name, actualPath, "update-mode");
      fs.rmSync(diffPath, { force: true });
    }

    results.push({
      ...base,
      status: update && verdict.status === "failed" ? "new" : verdict.status,
      diffPixels: comparison.diffPixels,
      diffRatio: comparison.diffRatio,
      diffPath: fileExists(diffPath) ? diffPath : "",
      error: update ? undefined : verdict.error,
    });
  }

  if (options.report !== false) await attachResults(results);
  return results;
}

/** Hands results to the HTML reporter through Playwright test attachments. */
async function attachResults(results: SnapshotResult[]): Promise<void> {
  let info: TestInfo;
  try {
    info = test.info();
  } catch {
    return; // called outside a Playwright test
  }
  for (const result of results) {
    await info.attach("vrp-result", {
      body: JSON.stringify(result),
      contentType: "application/json",
    });
  }
}
