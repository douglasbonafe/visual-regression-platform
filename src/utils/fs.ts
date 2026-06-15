import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function fileExists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

export function readPng(filePath: string): Buffer {
  return fs.readFileSync(filePath);
}

export function writePng(filePath: string, data: Buffer): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, data);
}

export function checksumFile(filePath: string): string {
  const content = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 12);
}

export function snapshotKey(name: string, viewport: string): string {
  return `${name}__${viewport}`;
}
