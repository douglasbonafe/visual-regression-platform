import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import * as fs from "fs";
import { ensureDir, writePng } from "../utils/fs";
import * as path from "path";

export interface ComparisonInput {
  baselinePath: string;
  actualPath: string;
  diffPath: string;
  threshold: number;
}

export interface ComparisonOutput {
  diffPixels: number;
  diffRatio: number;
  totalPixels: number;
  widthMismatch?: boolean;
  heightMismatch?: boolean;
}

/**
 * Pixel-by-pixel comparison using pixelmatch.
 * Generates a diff image highlighting changed regions.
 */
export async function compareScreenshots(
  input: ComparisonInput
): Promise<ComparisonOutput> {
  const baseline = PNG.sync.read(fs.readFileSync(input.baselinePath));
  const actual = PNG.sync.read(fs.readFileSync(input.actualPath));

  if (baseline.width !== actual.width || baseline.height !== actual.height) {
    return {
      diffPixels: -1,
      diffRatio: 1,
      totalPixels: 0,
      widthMismatch: baseline.width !== actual.width,
      heightMismatch: baseline.height !== actual.height,
    };
  }

  const { width, height } = baseline;
  const totalPixels = width * height;
  const diffPng = new PNG({ width, height });

  const diffPixels = pixelmatch(
    baseline.data,
    actual.data,
    diffPng.data,
    width,
    height,
    {
      threshold: input.threshold,
      includeAA: false,    // ignore anti-aliasing differences
      diffColor: [255, 0, 0],   // red for changed pixels
      diffColorAlt: [0, 255, 0], // green for added pixels
    }
  );

  ensureDir(path.dirname(input.diffPath));
  writePng(input.diffPath, PNG.sync.write(diffPng));

  return {
    diffPixels,
    diffRatio: diffPixels / totalPixels,
    totalPixels,
  };
}
