import { test, expect } from "@playwright/test";
import { classify, updateModeFromEnv } from "../../src/core/vrp";
import { defineConfig, defaultConfig } from "../../src/config/vrp.config";

test.describe("classify (pass/fail decision)", () => {
  const limit = 0.01; // 1%

  test("a diff exactly at the limit passes; one pixel more fails", () => {
    // 10_000 pixels, limit 1% => 100 pixels allowed.
    expect(classify({ diffPixels: 100, diffRatio: 100 / 10_000, totalPixels: 10_000 }, limit)).toEqual({ status: "passed" });
    const over = classify({ diffPixels: 101, diffRatio: 101 / 10_000, totalPixels: 10_000 }, limit);
    expect(over.status).toBe("failed");
    expect(over.error).toBe("Diff too large: 1.01% (101px changed, limit 1.00%)");
  });

  test("no difference passes even with a zero tolerance", () => {
    expect(classify({ diffPixels: 0, diffRatio: 0, totalPixels: 50 }, 0).status).toBe("passed");
    expect(classify({ diffPixels: 1, diffRatio: 1 / 50, totalPixels: 50 }, 0).status).toBe("failed");
  });

  test("a size mismatch always fails and names both sizes", () => {
    const verdict = classify(
      { diffPixels: 100, diffRatio: 1, totalPixels: 100, sizeMismatch: { baseline: "375x812", actual: "375x900" } },
      1 // even a 100% tolerance does not accept a different size
    );
    expect(verdict).toEqual({ status: "failed", error: "Size changed: baseline 375x812, actual 375x900" });
  });
});

test.describe("configuration", () => {
  test("defineConfig overrides only the given keys", () => {
    const cfg = defineConfig({ maxDiffRatio: 0.05 });
    expect(cfg.maxDiffRatio).toBe(0.05);
    expect(cfg.threshold).toBe(defaultConfig.threshold);
    expect(cfg.viewports.map((v) => v.name)).toEqual(["mobile", "tablet", "desktop"]);
  });

  test("update mode is opt-in through VRP_UPDATE_BASELINES", () => {
    expect(updateModeFromEnv({})).toBe(false);
    expect(updateModeFromEnv({ VRP_UPDATE_BASELINES: "1" })).toBe(true);
    expect(updateModeFromEnv({ VRP_UPDATE_BASELINES: "true" })).toBe(true);
    expect(updateModeFromEnv({ VRP_UPDATE_BASELINES: "0" })).toBe(false);
  });
});
