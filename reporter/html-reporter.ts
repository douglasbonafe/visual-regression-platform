import type {
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import * as fs from "fs";
import * as path from "path";
import type { SnapshotResult, ComparisonReport } from "../src/types";

const REPORT_DIR = "snapshots/report";

/**
 * Custom Playwright reporter that generates an interactive HTML report
 * showing baseline vs actual vs diff side-by-side — similar to Percy's UI.
 */
class VRPHtmlReporter implements Reporter {
  private results: SnapshotResult[] = [];
  private startTime: Date = new Date();

  onBegin(_config: unknown, _suite: Suite): void {
    this.startTime = new Date();
    this.results = [];
    fs.mkdirSync(REPORT_DIR, { recursive: true });
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    // VRP tests attach snapshot results to test annotations
    const snapshotAnnotations = test.annotations
      .filter((a) => a.type === "vrp-result")
      .map((a) => JSON.parse(a.description ?? "{}") as SnapshotResult);

    // Also extract from attachments
    for (const attachment of result.attachments) {
      if (attachment.name === "vrp-result" && attachment.body) {
        try {
          const parsed = JSON.parse(attachment.body.toString()) as SnapshotResult;
          this.results.push(parsed);
        } catch {
          // skip malformed
        }
      }
    }

    this.results.push(...snapshotAnnotations);
  }

  onEnd(): void {
    const report: ComparisonReport = {
      timestamp: this.startTime.toISOString(),
      totalTests: this.results.length,
      passed: this.results.filter((r) => r.status === "passed").length,
      failed: this.results.filter((r) => r.status === "failed").length,
      newSnapshots: this.results.filter((r) => r.status === "new").length,
      results: this.results,
    };

    // Save JSON report
    fs.writeFileSync(
      path.join(REPORT_DIR, "report.json"),
      JSON.stringify(report, null, 2)
    );

    // Generate HTML
    const html = generateHtml(report);
    const indexPath = path.join(REPORT_DIR, "index.html");
    fs.writeFileSync(indexPath, html);

    console.log(`\n📊 Visual Regression Report: ${indexPath}`);
    console.log(
      `   ✅ Passed: ${report.passed}  ❌ Failed: ${report.failed}  🆕 New: ${report.newSnapshots}`
    );
  }
}

function generateHtml(report: ComparisonReport): string {
  const rows = report.results
    .map((r) => {
      const statusIcon =
        r.status === "passed" ? "✅" : r.status === "new" ? "🆕" : "❌";
      const statusClass =
        r.status === "passed"
          ? "passed"
          : r.status === "new"
          ? "new"
          : "failed";

      const imgToBase64 = (p: string): string => {
        if (!p || !fs.existsSync(p)) return "";
        return `data:image/png;base64,${fs.readFileSync(p).toString("base64")}`;
      };

      const baselineImg = imgToBase64(r.baselinePath);
      const actualImg = imgToBase64(r.actualPath);
      const diffImg = imgToBase64(r.diffPath);

      const diffPct = (r.diffRatio * 100).toFixed(2);

      return `
        <div class="card ${statusClass}">
          <div class="card-header">
            <span class="status-icon">${statusIcon}</span>
            <span class="snapshot-name">${r.name}</span>
            <span class="viewport-tag">${r.viewport}</span>
            ${r.status !== "new" ? `<span class="diff-pct">${diffPct}% diff (${r.diffPixels}px)</span>` : ""}
          </div>
          ${r.error ? `<div class="error-msg">${r.error}</div>` : ""}
          <div class="images">
            ${baselineImg ? `<div class="img-col"><div class="img-label">Baseline</div><img src="${baselineImg}" /></div>` : ""}
            ${actualImg ? `<div class="img-col"><div class="img-label">Actual</div><img src="${actualImg}" /></div>` : ""}
            ${diffImg ? `<div class="img-col"><div class="img-label">Diff</div><img src="${diffImg}" /></div>` : ""}
          </div>
        </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Visual Regression Report — ${new Date(report.timestamp).toLocaleString()}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0f1117; color: #e2e8f0; }
  header { padding: 24px 32px; border-bottom: 1px solid #1e2a3a; display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
  h1 { font-size: 1.4rem; font-weight: 700; color: #fff; }
  .summary { display: flex; gap: 16px; margin-left: auto; }
  .badge { padding: 4px 12px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
  .badge.passed { background: #14532d; color: #4ade80; }
  .badge.failed { background: #450a0a; color: #f87171; }
  .badge.new { background: #1e3a5f; color: #60a5fa; }
  .filter-bar { padding: 16px 32px; display: flex; gap: 10px; flex-wrap: wrap; }
  .filter-btn { padding: 6px 14px; border-radius: 6px; border: 1px solid #2d3748; background: transparent; color: #94a3b8; cursor: pointer; font-size: 0.85rem; }
  .filter-btn.active, .filter-btn:hover { background: #1e2a3a; color: #e2e8f0; border-color: #4a5568; }
  .cards { padding: 0 32px 32px; display: flex; flex-direction: column; gap: 20px; }
  .card { border: 1px solid #1e2a3a; border-radius: 10px; overflow: hidden; }
  .card.failed { border-color: #7f1d1d; }
  .card.new { border-color: #1e3a5f; }
  .card-header { padding: 14px 18px; display: flex; align-items: center; gap: 12px; background: #161b27; flex-wrap: wrap; }
  .status-icon { font-size: 1rem; }
  .snapshot-name { font-weight: 600; font-size: 0.95rem; color: #f1f5f9; }
  .viewport-tag { padding: 2px 8px; background: #1e293b; border-radius: 4px; font-size: 0.75rem; color: #94a3b8; }
  .diff-pct { margin-left: auto; font-size: 0.8rem; color: #f87171; font-weight: 500; }
  .card.passed .diff-pct { color: #4ade80; }
  .error-msg { padding: 10px 18px; background: #1c1014; color: #fca5a5; font-size: 0.8rem; border-top: 1px solid #7f1d1d; }
  .images { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1px; background: #1e2a3a; }
  .img-col { background: #0f1117; padding: 12px; }
  .img-label { font-size: 0.7rem; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin-bottom: 8px; }
  .img-col img { width: 100%; border-radius: 4px; display: block; border: 1px solid #1e2a3a; cursor: zoom-in; }
  .img-col img:hover { transform: scale(1.01); transition: transform .15s; }
  .ts { margin-left: auto; font-size: 0.75rem; color: #64748b; }
</style>
</head>
<body>
<header>
  <h1>🔍 Visual Regression Report</h1>
  <span class="ts">${new Date(report.timestamp).toLocaleString()}</span>
  <div class="summary">
    <span class="badge passed">✅ ${report.passed} passed</span>
    <span class="badge failed">❌ ${report.failed} failed</span>
    <span class="badge new">🆕 ${report.newSnapshots} new</span>
  </div>
</header>
<div class="filter-bar">
  <button class="filter-btn active" onclick="filter('all')">All (${report.totalTests})</button>
  <button class="filter-btn" onclick="filter('failed')">Failed (${report.failed})</button>
  <button class="filter-btn" onclick="filter('new')">New (${report.newSnapshots})</button>
  <button class="filter-btn" onclick="filter('passed')">Passed (${report.passed})</button>
</div>
<div class="cards" id="cards">
${rows}
</div>
<script>
  function filter(status) {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');
    document.querySelectorAll('.card').forEach(card => {
      card.style.display = (status === 'all' || card.classList.contains(status)) ? '' : 'none';
    });
  }
</script>
</body>
</html>`;
}

export default VRPHtmlReporter;
