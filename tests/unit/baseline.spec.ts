import { test, expect } from "@playwright/test";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import {
  approveSnapshot,
  getBaselinePath,
  hasBaseline,
  listPendingSnapshots,
  loadManifest,
  verifyChecksum,
} from "../../src/core/baseline";
import { tempDir, writeSolidPng } from "./png-fixtures";

function sha12(file: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12);
}

test.describe("baseline store", () => {
  let root: string;
  let baselineDir: string;
  let snapshotsDir: string;

  test.beforeEach(() => {
    root = tempDir("baseline");
    baselineDir = path.join(root, "my-baselines");
    snapshotsDir = path.join(root, "snapshots");
  });

  test("approving copies the image into <dir>/<viewport>/<name>.png and records its checksum", () => {
    const actual = writeSolidPng(path.join(snapshotsDir, "actual", "mobile", "checkout.png"), 4, 4, [10, 20, 30]);
    expect(hasBaseline(baselineDir, "checkout", "mobile")).toBe(false);

    approveSnapshot(baselineDir, "checkout", "mobile", actual, "douglas");

    const stored = path.join(baselineDir, "mobile", "checkout.png");
    expect(getBaselinePath(baselineDir, "checkout", "mobile")).toBe(stored);
    expect(fs.readFileSync(stored).equals(fs.readFileSync(actual))).toBe(true);
    const entry = loadManifest(baselineDir).snapshots["checkout__mobile"];
    expect(entry).toMatchObject({ name: "checkout", viewport: "mobile", approvedBy: "douglas", path: "mobile/checkout.png" });
    expect(entry.checksum).toBe(sha12(actual));
    expect(hasBaseline(baselineDir, "checkout", "mobile")).toBe(true);
    expect(hasBaseline(baselineDir, "checkout", "desktop")).toBe(false);
  });

  test("a baseline edited after approval fails checksum verification", () => {
    const actual = writeSolidPng(path.join(snapshotsDir, "actual", "desktop", "home.png"), 4, 4, [0, 0, 0]);
    approveSnapshot(baselineDir, "home", "desktop", actual);
    expect(verifyChecksum(baselineDir, "home", "desktop")).toBe(true);

    writeSolidPng(getBaselinePath(baselineDir, "home", "desktop"), 4, 4, [0, 0, 1]);
    expect(verifyChecksum(baselineDir, "home", "desktop")).toBe(false);
    expect(verifyChecksum(baselineDir, "never-approved", "desktop")).toBe(false);
  });

  test("a PNG dropped into the baseline folder without the manifest is not a baseline", () => {
    writeSolidPng(getBaselinePath(baselineDir, "sneaky", "mobile"), 4, 4, [0, 0, 0]);
    expect(hasBaseline(baselineDir, "sneaky", "mobile")).toBe(false);
  });

  test("pending = never approved, or approved but the last comparison failed", () => {
    const actualDir = path.join(snapshotsDir, "actual");
    const fresh = writeSolidPng(path.join(actualDir, "mobile", "fresh.png"), 2, 2, [0, 0, 0]);
    const ok = writeSolidPng(path.join(actualDir, "mobile", "ok.png"), 2, 2, [0, 0, 0]);
    const broken = writeSolidPng(path.join(actualDir, "desktop", "broken.png"), 2, 2, [0, 0, 0]);
    approveSnapshot(baselineDir, "ok", "mobile", ok);
    approveSnapshot(baselineDir, "broken", "desktop", broken);
    // A failed comparison leaves a diff image behind.
    writeSolidPng(path.join(snapshotsDir, "diff", "desktop", "broken.png"), 2, 2, [255, 0, 0]);

    expect(listPendingSnapshots(baselineDir, snapshotsDir)).toEqual([broken, fresh]);
  });

  test("approving a missing file fails loudly instead of writing an empty baseline", () => {
    expect(() => approveSnapshot(baselineDir, "x", "mobile", path.join(root, "nope.png"))).toThrow(/does not exist/);
    expect(fs.existsSync(path.join(baselineDir, "manifest.json"))).toBe(false);
  });
});
