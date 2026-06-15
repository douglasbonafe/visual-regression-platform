import type { VRPConfig } from "../types";

export const defaultConfig: VRPConfig = {
  baselineDir: "baselines",
  snapshotsDir: "snapshots",
  threshold: 0.1,
  maxDiffRatio: 0.01,
  viewports: [
    { name: "mobile", width: 375, height: 812 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1440, height: 900 },
  ],
  autoApproveNew: false,
  animations: "disabled",
};

export function defineConfig(overrides: Partial<VRPConfig>): VRPConfig {
  return { ...defaultConfig, ...overrides };
}
