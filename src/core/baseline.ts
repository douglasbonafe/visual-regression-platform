import * as fs from "fs";
import * as path from "path";
import type { BaselineManifest, BaselineEntry } from "../types";
import { checksumFile, ensureDir, fileExists, snapshotKey } from "../utils/fs";

/**
 * Baselines live in `<baselineDir>/<viewport>/<name>.png`, and every approved
 * image is recorded in `<baselineDir>/manifest.json` with its SHA-256 prefix.
 * A PNG that is on disk but not in the manifest (or whose checksum no longer
 * matches) was not approved through this tool and is not trusted.
 */
export function manifestPath(baselineDir: string): string {
  return path.join(baselineDir, "manifest.json");
}

export function loadManifest(baselineDir: string): BaselineManifest {
  const file = manifestPath(baselineDir);
  if (!fileExists(file)) {
    return { version: "1", updatedAt: "", snapshots: {} };
  }
  return JSON.parse(fs.readFileSync(file, "utf-8")) as BaselineManifest;
}

function saveManifest(baselineDir: string, manifest: BaselineManifest): void {
  ensureDir(baselineDir);
  manifest.updatedAt = new Date().toISOString();
  // Sorted keys keep manifest diffs reviewable.
  const snapshots = Object.fromEntries(
    Object.entries(manifest.snapshots).sort(([a], [b]) => a.localeCompare(b))
  );
  fs.writeFileSync(
    manifestPath(baselineDir),
    JSON.stringify({ ...manifest, snapshots }, null, 2) + "\n"
  );
}

export function getBaselinePath(baselineDir: string, name: string, viewport: string): string {
  return path.join(baselineDir, viewport, `${name}.png`);
}

export function hasBaseline(baselineDir: string, name: string, viewport: string): boolean {
  const manifest = loadManifest(baselineDir);
  return (
    snapshotKey(name, viewport) in manifest.snapshots &&
    fileExists(getBaselinePath(baselineDir, name, viewport))
  );
}

export function approveSnapshot(
  baselineDir: string,
  name: string,
  viewport: string,
  sourcePath: string,
  approvedBy: string = "ci"
): BaselineEntry {
  if (!fileExists(sourcePath)) {
    throw new Error(`Cannot approve ${name} [${viewport}]: ${sourcePath} does not exist`);
  }
  const baselinePath = getBaselinePath(baselineDir, name, viewport);
  ensureDir(path.dirname(baselinePath));
  fs.copyFileSync(sourcePath, baselinePath);

  const manifest = loadManifest(baselineDir);
  const entry: BaselineEntry = {
    name,
    viewport,
    path: path.relative(baselineDir, baselinePath).split(path.sep).join("/"),
    approvedAt: new Date().toISOString(),
    approvedBy,
    checksum: checksumFile(baselinePath),
  };
  manifest.snapshots[snapshotKey(name, viewport)] = entry;
  saveManifest(baselineDir, manifest);
  return entry;
}

/**
 * Actual screenshots that need a decision: never approved, or compared and
 * failed (a failed comparison leaves its diff image behind; a passing one
 * removes it).
 */
export function listPendingSnapshots(baselineDir: string, snapshotsDir: string): string[] {
  const pending: string[] = [];
  const manifest = loadManifest(baselineDir);
  const actualDir = path.join(snapshotsDir, "actual");
  if (!fileExists(actualDir)) return pending;

  for (const viewport of fs.readdirSync(actualDir).sort()) {
    const viewportDir = path.join(actualDir, viewport);
    if (!fs.statSync(viewportDir).isDirectory()) continue;

    for (const file of fs.readdirSync(viewportDir).sort()) {
      if (!file.endsWith(".png")) continue;
      const name = file.slice(0, -".png".length);
      const approved = snapshotKey(name, viewport) in manifest.snapshots;
      const failed = fileExists(path.join(snapshotsDir, "diff", viewport, file));
      if (!approved || failed) {
        pending.push(path.join(viewportDir, file));
      }
    }
  }
  return pending;
}

/** True when the baseline PNG on disk is byte-identical to what was approved. */
export function verifyChecksum(baselineDir: string, name: string, viewport: string): boolean {
  const entry = loadManifest(baselineDir).snapshots[snapshotKey(name, viewport)];
  if (!entry) return false;
  const file = getBaselinePath(baselineDir, name, viewport);
  if (!fileExists(file)) return false;
  return checksumFile(file) === entry.checksum;
}
