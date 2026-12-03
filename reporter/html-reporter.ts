import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import * as fs from "fs";
import * as path from "path";
import type { SnapshotResult } from "../src/types";
import { buildReport, renderHtml } from "../src/report/report";

const REPORT_DIR = process.env.VRP_REPORT_DIR ?? "snapshots/report";

/**
 * Collects the `vrp-result` attachments that visualSnapshot() adds to each
 * test and writes snapshots/report/report.json + index.html.
 */
class VRPHtmlReporter implements Reporter {
  private results: SnapshotResult[] = [];
  private startTime = new Date();

  onBegin(): void {
    this.startTime = new Date();
    this.results = [];
  }

  onTestEnd(_test: TestCase, result: TestResult): void {
    for (const attachment of result.attachments) {
      if (attachment.name !== "vrp-result" || !attachment.body) continue;
      try {
        this.results.push(JSON.parse(attachment.body.toString()) as SnapshotResult);
      } catch {
        // ignore malformed attachments
      }
    }
  }

  onEnd(): void {
    if (this.results.length === 0) return; // unit-only runs produce no visual report
    const report = buildReport(this.results, this.startTime);
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(path.join(REPORT_DIR, "report.json"), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(REPORT_DIR, "index.html"), renderHtml(report));
    console.log(
      `\nVisual report: ${path.join(REPORT_DIR, "index.html")} — ` +
        `${report.passed} passed, ${report.failed} failed, ${report.newSnapshots} new`
    );
  }

  printsToStdio(): boolean {
    return false;
  }
}

export default VRPHtmlReporter;
