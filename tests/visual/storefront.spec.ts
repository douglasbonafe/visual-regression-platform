/**
 * Visual regression suite for the Northwind Outfitters demo store
 * (demo-app/). Each capture is compared with the approved baseline committed
 * under baselines/. A missing baseline fails the test: CI must never
 * silently "pass" a screenshot nobody has reviewed.
 */
import { test, expect } from "@playwright/test";
import { currentConfig, visualSnapshot } from "../../src/core/vrp";
import type { SnapshotResult } from "../../src/types";

const MOBILE = { name: "mobile", width: 375, height: 812 };
const DESKTOP = { name: "desktop", width: 1280, height: 800 };

function expectAllPassed(results: SnapshotResult[]): void {
  // `npm run baselines:update` re-records baselines; there "new" is the expected outcome.
  const accepted = currentConfig().updateBaselines ? ["passed", "new"] : ["passed"];
  for (const r of results) {
    expect(accepted, `${r.name} [${r.viewport}]: ${r.error ?? ""}`).toContain(r.status);
  }
}

test("product listing", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Trail & Camp" })).toBeVisible();
  expectAllPassed(await visualSnapshot(page, "catalog", { viewports: [MOBILE, DESKTOP] }));
});

test("checkout summary (order number and timestamp masked)", async ({ page }) => {
  await page.goto("/checkout.html");
  await expect(page.getByTestId("order-total")).toHaveText("$384.48");
  expectAllPassed(
    await visualSnapshot(page, "checkout", {
      viewports: [MOBILE, DESKTOP],
      mask: ["[data-testid=order-meta]"],
    })
  );
});
