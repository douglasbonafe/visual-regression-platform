/**
 * End-to-end proof that the engine catches regressions. Every test records
 * its own baseline into a temporary directory during the run, so these
 * checks do not depend on the committed baselines or on host fonts.
 */
import { test, expect, type Page } from "@playwright/test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { visualSnapshot } from "../../src/core/vrp";
import { PNG } from "pngjs";

const DESKTOP = { name: "desktop", width: 1280, height: 800 };

function isolatedConfig() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vrp-e2e-"));
  return {
    baselineDir: path.join(root, "baselines"),
    snapshotsDir: path.join(root, "snapshots"),
    updateBaselines: false,
    autoApproveNew: true,
  };
}

/** Serves styles.css with an extra rule appended, as a bad CSS deploy would. */
async function shipCss(page: Page, extraCss: string): Promise<void> {
  await page.route("**/styles.css", async (route) => {
    const original = await route.fetch();
    await route.fulfill({ response: original, body: (await original.text()) + "\n" + extraCss });
  });
}

const MASK = ["[data-testid=order-meta]"];

test("an unchanged page passes against a baseline recorded in the same run", async ({ page }) => {
  const config = isolatedConfig();
  await page.goto("/checkout.html");
  const [first] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });
  expect(first.status).toBe("new");

  await page.reload();
  const [second] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });
  expect(second.status).toBe("passed");
  expect(second.diffPixels).toBe(0);
});

test("a CSS regression on the checkout button is detected and located", async ({ page }) => {
  const config = isolatedConfig();
  await page.goto("/checkout.html");
  await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });

  // The regression: the primary call to action loses its colour and grows.
  await shipCss(page, ".place-order { background: #cbd2d9; color: #52606d; padding: 24px 16px; }");
  await page.reload();
  const [result] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });

  expect(result.status).toBe("failed");
  expect(result.diffRatio).toBeGreaterThan(0.01);
  expect(result.error).toMatch(/^Diff too large/);

  // The red pixels in the diff image must sit inside the button's box.
  const box = (await page.getByTestId("place-order").boundingBox())!;
  const diff = PNG.sync.read(fs.readFileSync(result.diffPath));
  const at = (x: number, y: number) => {
    const i = (Math.round(y) * diff.width + Math.round(x)) * 4;
    return [diff.data[i], diff.data[i + 1], diff.data[i + 2]];
  };
  expect(at(box.x + 4, box.y + box.height / 2)).toEqual([255, 0, 0]);
  expect(at(5, 5)).not.toEqual([255, 0, 0]); // header unchanged
});

test("with a zero-pixel budget, a one-digit change in the order total fails", async ({ page }) => {
  const config = { ...isolatedConfig(), maxDiffRatio: 0 };
  await page.goto("/checkout.html");
  await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });

  await page.reload();
  await page.getByTestId("order-total").evaluate((el) => (el.textContent = "$384.43"));
  const [result] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });
  expect(result.status).toBe("failed");
  expect(result.diffPixels).toBeGreaterThan(0);
});

test("masking hides the per-load order number; without the mask the same page fails", async ({ page }) => {
  const masked = isolatedConfig();
  const unmasked = isolatedConfig();
  await page.goto("/checkout.html");
  await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config: masked, report: false });
  await visualSnapshot(page, "checkout", { viewports: [DESKTOP], config: { ...unmasked, maxDiffRatio: 0 }, report: false });

  await page.reload(); // new random order number and timestamp
  const [withMask] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config: masked, report: false });
  const [withoutMask] = await visualSnapshot(page, "checkout", {
    viewports: [DESKTOP],
    config: { ...unmasked, maxDiffRatio: 0 },
    report: false,
  });

  expect(withMask.status).toBe("passed");
  expect(withoutMask.status).toBe("failed");
});

test("a page with no approved baseline is reported as new with instructions, never as passed", async ({ page }) => {
  const config = { ...isolatedConfig(), autoApproveNew: false };
  await page.goto("/");
  const [result] = await visualSnapshot(page, "catalog", { viewports: [DESKTOP], config, report: false });
  expect(result.status).toBe("new");
  expect(result.error).toContain('npm run approve -- --name "catalog" --viewport "desktop"');
  expect(fs.existsSync(path.join(config.baselineDir, "desktop", "catalog.png"))).toBe(false);
});

test("a baseline replaced on disk without approval fails even if the page is unchanged", async ({ page }) => {
  const config = isolatedConfig();
  await page.goto("/checkout.html");
  await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });

  // Overwrite the approved PNG with the current capture re-encoded: same
  // pixels, different bytes, no manifest update.
  const baseline = path.join(config.baselineDir, "desktop", "checkout.png");
  const png = PNG.sync.read(fs.readFileSync(baseline));
  fs.writeFileSync(baseline, PNG.sync.write(png, { deflateLevel: 1 }));

  const [result] = await visualSnapshot(page, "checkout", { viewports: [DESKTOP], mask: MASK, config, report: false });
  expect(result.status).toBe("failed");
  expect(result.error).toMatch(/does not match the checksum/);
});
