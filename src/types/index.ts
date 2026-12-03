export interface VRPConfig {
  /** Root directory for baseline screenshots */
  baselineDir: string;
  /** Root directory for actual + diff screenshots */
  snapshotsDir: string;
  /** Pixel difference threshold (0–1, default 0.1) */
  threshold: number;
  /** Maximum allowed differing pixels ratio (0–1, default 0.01 = 1%) */
  maxDiffRatio: number;
  /** Viewports to capture for each snapshot */
  viewports: Viewport[];
  /** Approve a capture as the baseline when none exists (status stays "new") */
  autoApproveNew: boolean;
  /** Re-approve new and failed captures instead of failing (VRP_UPDATE_BASELINES=1) */
  updateBaselines: boolean;
}

export interface Viewport {
  name: string;
  width: number;
  height: number;
}

export interface SnapshotResult {
  name: string;
  viewport: string;
  status: "passed" | "failed" | "new";
  diffPixels: number;
  diffRatio: number;
  baselinePath: string;
  actualPath: string;
  diffPath: string;
  error?: string;
}

export interface ComparisonReport {
  timestamp: string;
  totalTests: number;
  passed: number;
  failed: number;
  newSnapshots: number;
  results: SnapshotResult[];
}

export interface BaselineManifest {
  version: string;
  updatedAt: string;
  snapshots: Record<string, BaselineEntry>;
}

export interface BaselineEntry {
  name: string;
  viewport: string;
  path: string;
  approvedAt: string;
  approvedBy: string;
  checksum: string;
}
