import * as fs from "fs";
import * as path from "path";
import type { BaselineManifest, BaselineEntry } from "../types";
import { checksumFile, ensureDir, fileExists, snapshotKey } from "../utils/fs";

const MANIFEST_FILE = "baselines/manifest.json";

function loadManifest(): BaselineManifest {
  if (!fileExists(MANIFEST_FILE)) {
    return { version: "1", updatedAt: new Date().toISOString(), snapshots: {} };
  }
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, "utf-8"));
}

function saveManifest(manifest: BaselineManifest): void {
  ensureDir(path.dirname(MANIFEST_FILE));
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2));
}

export function hasBaseline(name: string, viewport: string): boolean {
  const manifest = loadManifest();
  return snapshotKey(name, viewport) in manifest.snapshots;
}

export function getBaselinePath(name: string, viewport: string): string {
  return path.join("baselines", viewport, `${name}.png`);
}

export function approveSnapshot(
  name: string,
  viewport: string,
  sourcePath: string,
  approvedBy: string = "ci"
): void {
  const baselinePath = getBaselinePath(name, viewport);
  ensureDir(path.dirname(baselinePath));
  fs.copyFileSync(sourcePath, baselinePath);

  const manifest = loadManifest();
  const key = snapshotKey(name, viewport);
  manifest.snapshots[key] = {
    name,
    viewport,
    path: baselinePath,
    approvedAt: new Date().toISOString(),
    approvedBy,
    checksum: checksumFile(baselinePath),
  };
  saveManifest(manifest);

  console.log(`✅ Approved: ${name} [${viewport}] → ${baselinePath}`);
}

export function listPendingSnapshots(snapshotsDir: string): string[] {
  const pending: string[] = [];
  const manifest = loadManifest();

  const actualDir = path.join(snapshotsDir, "actual");
  if (!fileExists(actualDir)) return pending;

  for (const viewport of fs.readdirSync(actualDir)) {
    const viewportDir = path.join(actualDir, viewport);
    if (!fs.statSync(viewportDir).isDirectory()) continue;

    for (const file of fs.readdirSync(viewportDir)) {
      if (!file.endsWith(".png")) continue;
      const name = file.replace(".png", "");
      const key = snapshotKey(name, viewport);
      if (!(key in manifest.snapshots)) {
        pending.push(path.join(actualDir, viewport, file));
      }
    }
  }

  return pending;
}

export function verifyChecksum(name: string, viewport: string): boolean {
  const manifest = loadManifest();
  const key = snapshotKey(name, viewport);
  const entry: BaselineEntry | undefined = manifest.snapshots[key];
  if (!entry) return false;

  const currentChecksum = checksumFile(entry.path);
  return currentChecksum === entry.checksum;
}
