import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import * as fs from "fs";
import { writePng } from "../utils/fs";

export interface ComparisonInput {
  baselinePath: string;
  actualPath: string;
  diffPath: string;
  /** pixelmatch per-pixel colour tolerance, 0 (exact) to 1 (anything matches). */
  threshold: number;
}

export interface ComparisonOutput {
  diffPixels: number;
  diffRatio: number;
  totalPixels: number;
  /** Set when the images cannot be compared pixel by pixel. */
  sizeMismatch?: { baseline: string; actual: string };
}

/**
 * Pixel-by-pixel comparison using pixelmatch. Always writes a diff image
 * (changed pixels in red) so a reviewer can see where the change is.
 * Anti-aliased pixels are ignored, which absorbs most sub-pixel font noise.
 */
export function compareScreenshots(input: ComparisonInput): ComparisonOutput {
  const baseline = PNG.sync.read(fs.readFileSync(input.baselinePath));
  const actual = PNG.sync.read(fs.readFileSync(input.actualPath));

  if (baseline.width !== actual.width || baseline.height !== actual.height) {
    // A size change (e.g. a full-page screenshot that grew) is always a
    // failure: every pixel is counted as different.
    const totalPixels = Math.max(baseline.width * baseline.height, actual.width * actual.height);
    return {
      diffPixels: totalPixels,
      diffRatio: 1,
      totalPixels,
      sizeMismatch: {
        baseline: `${baseline.width}x${baseline.height}`,
        actual: `${actual.width}x${actual.height}`,
      },
    };
  }

  const { width, height } = baseline;
  const totalPixels = width * height;
  const diffPng = new PNG({ width, height });

  const diffPixels = pixelmatch(baseline.data, actual.data, diffPng.data, width, height, {
    threshold: input.threshold,
    includeAA: false,
    diffColor: [255, 0, 0],
  });

  writePng(input.diffPath, PNG.sync.write(diffPng));

  return { diffPixels, diffRatio: diffPixels / totalPixels, totalPixels };
}
