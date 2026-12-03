import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { compareScreenshots } from "../../src/core/comparator";
import { pixelAt, tempDir, writeSolidPng, type RGB } from "./png-fixtures";

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

test.describe("compareScreenshots", () => {
  let dir: string;
  test.beforeEach(() => {
    dir = tempDir("cmp");
  });

  test("identical images have zero differing pixels", () => {
    const a = writeSolidPng(path.join(dir, "a.png"), 10, 10, WHITE);
    const b = writeSolidPng(path.join(dir, "b.png"), 10, 10, WHITE);
    const out = compareScreenshots({ baselinePath: a, actualPath: b, diffPath: path.join(dir, "d.png"), threshold: 0.1 });
    expect(out).toEqual({ diffPixels: 0, diffRatio: 0, totalPixels: 100 });
  });

  test("counts each changed pixel and reports the ratio over the whole image", () => {
    // Three isolated black pixels on white, away from each other so none is
    // classified as anti-aliasing: 3 of 20x10 = 200 pixels changed.
    const changed = [
      { x: 2, y: 2, color: BLACK },
      { x: 10, y: 5, color: BLACK },
      { x: 17, y: 8, color: BLACK },
    ];
    const a = writeSolidPng(path.join(dir, "a.png"), 20, 10, WHITE);
    const b = writeSolidPng(path.join(dir, "b.png"), 20, 10, WHITE, changed);
    const diffPath = path.join(dir, "diff", "d.png");

    const out = compareScreenshots({ baselinePath: a, actualPath: b, diffPath, threshold: 0.1 });

    expect(out.diffPixels).toBe(3);
    expect(out.totalPixels).toBe(200);
    expect(out.diffRatio).toBeCloseTo(3 / 200, 10);
    // The diff image marks exactly the changed coordinates in red.
    expect(pixelAt(diffPath, 10, 5)).toEqual([255, 0, 0]);
    expect(pixelAt(diffPath, 0, 0)).not.toEqual([255, 0, 0]);
  });

  test("colour changes below the threshold are tolerated, above it are not", () => {
    const base = writeSolidPng(path.join(dir, "a.png"), 10, 10, [200, 200, 200]);
    // 1 unit of grey: perceptually invisible.
    const nearlySame = writeSolidPng(path.join(dir, "b.png"), 10, 10, [200, 200, 200], [{ x: 5, y: 5, color: [201, 201, 201] }]);
    // A saturated red pixel: clearly a change.
    const red = writeSolidPng(path.join(dir, "c.png"), 10, 10, [200, 200, 200], [{ x: 5, y: 5, color: [220, 0, 0] }]);

    const d = path.join(dir, "d.png");
    expect(compareScreenshots({ baselinePath: base, actualPath: nearlySame, diffPath: d, threshold: 0.1 }).diffPixels).toBe(0);
    expect(compareScreenshots({ baselinePath: base, actualPath: red, diffPath: d, threshold: 0.1 }).diffPixels).toBe(1);
    // threshold 0 means exact match: even the 1-unit change counts.
    expect(compareScreenshots({ baselinePath: base, actualPath: nearlySame, diffPath: d, threshold: 0 }).diffPixels).toBe(1);
  });

  test("a size change is reported as a full mismatch without a diff image", () => {
    const a = writeSolidPng(path.join(dir, "a.png"), 10, 10, WHITE);
    const b = writeSolidPng(path.join(dir, "b.png"), 10, 12, WHITE);
    const diffPath = path.join(dir, "d.png");
    const out = compareScreenshots({ baselinePath: a, actualPath: b, diffPath, threshold: 0.1 });
    expect(out.sizeMismatch).toEqual({ baseline: "10x10", actual: "10x12" });
    expect(out.diffRatio).toBe(1);
    expect(fs.existsSync(diffPath)).toBe(false);
  });
});
