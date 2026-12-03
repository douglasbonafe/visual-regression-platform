import { PNG } from "pngjs";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

export type RGB = [number, number, number];

/** Writes a width x height PNG filled with `fill`, with individual pixels overridden. */
export function writeSolidPng(
  file: string,
  width: number,
  height: number,
  fill: RGB,
  overrides: Array<{ x: number; y: number; color: RGB }> = []
): string {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height; i++) {
    png.data[i * 4] = fill[0];
    png.data[i * 4 + 1] = fill[1];
    png.data[i * 4 + 2] = fill[2];
    png.data[i * 4 + 3] = 255;
  }
  for (const { x, y, color } of overrides) {
    const i = (y * width + x) * 4;
    png.data[i] = color[0];
    png.data[i + 1] = color[1];
    png.data[i + 2] = color[2];
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
  return file;
}

export function pixelAt(file: string, x: number, y: number): RGB {
  const png = PNG.sync.read(fs.readFileSync(file));
  const i = (y * png.width + x) * 4;
  return [png.data[i], png.data[i + 1], png.data[i + 2]];
}

export function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `vrp-${prefix}-`));
}
