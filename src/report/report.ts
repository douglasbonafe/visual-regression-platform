import * as fs from "fs";
import type { ComparisonReport, SnapshotResult } from "../types";

export function buildReport(results: SnapshotResult[], timestamp: Date): ComparisonReport {
  return {
    timestamp: timestamp.toISOString(),
    totalTests: results.length,
    passed: results.filter((r) => r.status === "passed").length,
    failed: results.filter((r) => r.status === "failed").length,
    newSnapshots: results.filter((r) => r.status === "new").length,
    results,
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function imgToDataUri(p: string): string {
  if (!p || !fs.existsSync(p)) return "";
  return `data:image/png;base64,${fs.readFileSync(p).toString("base64")}`;
}

/** Self-contained HTML page: baseline / actual / diff side by side, failures first. */
export function renderHtml(report: ComparisonReport): string {
  const order = { failed: 0, new: 1, passed: 2 } as const;
  const sorted = [...report.results].sort((a, b) => order[a.status] - order[b.status]);
  const cards = sorted
    .map((r) => {
      const images = [
        ["Baseline", imgToDataUri(r.baselinePath)],
        ["Actual", imgToDataUri(r.actualPath)],
        ["Diff", imgToDataUri(r.diffPath)],
      ]
        .filter(([, src]) => src)
        .map(([label, src]) => `<figure><figcaption>${label}</figcaption><img src="${src}" alt="${label}" /></figure>`)
        .join("");
      const diff =
        r.status === "new" ? "" : `<span class="pct">${(r.diffRatio * 100).toFixed(2)}% (${r.diffPixels}px)</span>`;
      return `<section class="card ${r.status}" data-status="${r.status}">
  <header><strong>${escapeHtml(r.name)}</strong> <span class="tag">${escapeHtml(r.viewport)}</span> <span class="status">${r.status}</span> ${diff}</header>
  ${r.error ? `<p class="error">${escapeHtml(r.error)}</p>` : ""}
  <div class="images">${images}</div>
</section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Visual Regression Report</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; background: #f5f7fa; color: #1f2933; }
  body > header { padding: 16px 24px; background: #102a43; color: #fff; }
  .summary { display: flex; gap: 16px; padding: 12px 24px; }
  .card { margin: 12px 24px; background: #fff; border: 1px solid #d9e2ec; border-left-width: 6px; border-radius: 6px; padding: 12px; }
  .card.failed { border-left-color: #c53030; } .card.new { border-left-color: #2b6cb0; } .card.passed { border-left-color: #2f855a; }
  .tag { background: #e3f8ff; padding: 0 6px; border-radius: 3px; font-size: 12px; }
  .status { text-transform: uppercase; font-size: 12px; } .pct { float: right; }
  .error { color: #c53030; font-size: 13px; }
  .images { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; }
  figure { margin: 0; } figcaption { font-size: 12px; color: #627d98; } img { width: 100%; border: 1px solid #d9e2ec; }
</style>
</head>
<body>
<header><h1>Visual Regression Report</h1><div>${escapeHtml(report.timestamp)}</div></header>
<div class="summary">
  <span id="passed">${report.passed} passed</span>
  <span id="failed">${report.failed} failed</span>
  <span id="new">${report.newSnapshots} new</span>
</div>
${cards}
</body>
</html>
`;
}
