import { test, expect } from "@playwright/test";
import { buildReport, escapeHtml, renderHtml } from "../../src/report/report";
import type { SnapshotResult } from "../../src/types";

function result(name: string, status: SnapshotResult["status"], error?: string): SnapshotResult {
  return { name, viewport: "mobile", status, diffPixels: 0, diffRatio: 0, baselinePath: "", actualPath: "", diffPath: "", error };
}

test("report counts each status", () => {
  const report = buildReport(
    [result("a", "passed"), result("b", "failed"), result("c", "failed"), result("d", "new")],
    new Date("2026-01-02T03:04:05Z")
  );
  expect(report).toMatchObject({ timestamp: "2026-01-02T03:04:05.000Z", totalTests: 4, passed: 1, failed: 2, newSnapshots: 1 });
});

test("HTML report lists failures first and escapes names and errors", () => {
  const html = renderHtml(
    buildReport([result("home", "passed"), result("<img src=x onerror=alert(1)>", "failed", 'Diff "too" large')], new Date(0))
  );
  expect(html).not.toContain("<img src=x");
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).toContain("Diff &quot;too&quot; large");
  expect(html.indexOf('data-status="failed"')).toBeLessThan(html.indexOf('data-status="passed"'));
  expect(escapeHtml(`a&b<'>`)).toBe("a&amp;b&lt;&#39;&gt;");
});
