# Visual Regression Platform

> **Demo project, demo pipeline.** This repository is a portfolio demo, so its CI is a demo too. To save GitHub Actions minutes it does not run on every push or pull request: it runs on a schedule, on the 1st and 16th of each month (about every 15 days), and on demand from the Actions tab. To use it as a real gate, add `push` and `pull_request` triggers back to the workflow. GitHub pauses scheduled workflows after 60 days without repository activity; re-enable them from the Actions tab.

A small, self-hosted visual regression tool built on Playwright and
[pixelmatch](https://github.com/mapbox/pixelmatch). It captures screenshots
of a page at several viewports, compares them pixel by pixel with baselines
committed to the repository, and fails the test when the change is larger than
a configured budget. Dynamic content (order numbers, timestamps) can be masked,
baselines are approved through a CLI that records a checksum for each image,
and every run produces a self-contained HTML report with baseline, actual and
diff images side by side.

The repository ships with a demo storefront (`demo-app/`, "Northwind
Outfitters", a fictional outdoor shop) so the whole thing runs offline with one
command.

## Quick start

```bash
npm ci
npx playwright install chromium   # skip inside the Playwright Docker image
npm test                          # unit tests + visual tests against demo-app/
```

`npm test` starts the demo store on `http://localhost:4173` (Playwright
`webServer`), runs the unit suite and the visual suite, and writes the report
to `snapshots/report/index.html`.

The committed baselines were recorded on Ubuntu 24.04 with Chromium from
Playwright 1.61.0. On another OS the storefront snapshots can differ by more
than the 1% budget (see [Determinism](#determinism)); the unit tests and the
regression-detection tests do not depend on them.

## What the tests prove

| Suite | File | What it checks |
|---|---|---|
| unit | `tests/unit/comparator.spec.ts` | pixel counts and ratio on generated PNGs with a known number of changed pixels; colour threshold; size changes; diff image marks the changed coordinates |
| unit | `tests/unit/classify.spec.ts` | pass/fail boundary (exactly at the budget passes, one pixel more fails), size mismatch always fails, config merging |
| unit | `tests/unit/baseline.spec.ts` | approval writes image + manifest checksum, tampered baselines are rejected, unapproved PNGs are ignored, pending list |
| unit | `tests/unit/report.spec.ts` | report counts, failures listed first, HTML escaping |
| visual | `tests/visual/storefront.spec.ts` | catalog and checkout pages at mobile and desktop against the committed baselines in `baselines/` |
| visual | `tests/visual/regression-detection.spec.ts` | end to end: records a baseline in a temp dir, then ships a CSS regression on the checkout button and asserts it is reported as failed with the red diff pixels inside the button; a one-digit price change fails with a zero budget; the random order number passes when masked and fails when not; a missing baseline is reported as `new`, never `passed`; a baseline PNG replaced without approval fails the checksum |

The regression-detection tests record their own baselines during the run, so
they hold on any machine.

## Using it in a test

```ts
import { test, expect } from "@playwright/test";
import { visualSnapshot } from "../../src/core/vrp";

test("checkout", async ({ page }) => {
  await page.goto("/checkout.html");
  const results = await visualSnapshot(page, "checkout", {
    viewports: [{ name: "mobile", width: 375, height: 812 }],
    mask: ["[data-testid=order-meta]"], // painted magenta before comparing
  });
  for (const r of results) expect(r.status, r.error).toBe("passed");
});
```

`visualSnapshot` returns one result per viewport with status `passed`,
`failed` or `new` (no approved baseline). It does not throw, so the test
decides what to assert. Options: `viewports`, `mask`, `waitFor` (selector or
milliseconds), `fullPage` (default `true`), `config` (per-call overrides) and
`report` (default `true`).

Suite-wide settings go through `configure()` from `src/core/vrp.ts`:

| Key | Default | Meaning |
|---|---|---|
| `threshold` | `0.1` | pixelmatch per-pixel colour tolerance (0 = exact) |
| `maxDiffRatio` | `0.01` | share of pixels allowed to differ before the snapshot fails |
| `baselineDir` / `snapshotsDir` | `baselines` / `snapshots` | where baselines and actual/diff images go |
| `autoApproveNew` | `false` | record a missing baseline instead of reporting it |
| `updateBaselines` | `false` (or `VRP_UPDATE_BASELINES=1`) | re-record new and failed snapshots |

Anti-aliased pixels are excluded from the count (`includeAA: false`).

## Baseline workflow

```bash
npm run test:visual                 # a changed page fails; actual + diff land in snapshots/
open snapshots/report/index.html    # review (xdg-open on Linux)
npm run approve                     # list pending snapshots and confirm
npm run approve -- --name checkout --viewport mobile
npm run approve -- --all
npm run clean -- --force            # delete snapshots/actual and snapshots/diff
```

"Pending" means a capture with no baseline, or whose last comparison failed.
Approval copies the image to `baselines/<viewport>/<name>.png` and records who
approved it and a SHA-256 prefix in `baselines/manifest.json`. A baseline PNG
edited without going through approval no longer matches its checksum and the
test fails, so a baseline change always shows up as a manifest change in the
pull request.

`npm run baselines:update` re-records every new or failed snapshot in one go
(POSIX shell; it sets `VRP_UPDATE_BASELINES=1`).

## Determinism

Pixel comparisons only work when the rendering stack is fixed:

- the demo store bundles its font (DejaVu Sans, `demo-app/fonts/`) instead of
  relying on system fonts;
- Chromium runs with LCD text, font hinting and GPU rasterisation disabled and
  an sRGB colour profile (`playwright.config.ts`);
- animations, transitions and the caret are frozen; captures wait for
  `document.fonts.ready` and network idle;
- dynamic text is masked;
- CI runs inside `mcr.microsoft.com/playwright:v1.61.0-noble`, the image that
  matches the pinned `@playwright/test` version, with retries disabled.

To record baselines in exactly the CI environment, either run
`npm run baselines:update:docker` (needs Docker) or start the workflow
manually with **update_baselines** checked: it re-records the baselines inside
the CI image and uploads them as the `baselines` artifact, which you review and
commit. When Playwright is upgraded, bump the image tag together with the
package version and re-record.

## CI

`.github/workflows/visual-regression.yml` runs on the 1st and 16th of each month and on demand: `npm ci`, typecheck, unit tests, visual tests. It needs no secrets.
It writes a per-snapshot table to the job summary and uploads `snapshots/`
(actual, diff, HTML report) and `test-results/` as an artifact.

## Layout

```
src/core/vrp.ts          visualSnapshot(), classify(), configure()
src/core/screenshot.ts   capture with masking and frozen motion
src/core/comparator.ts   pixelmatch wrapper, writes the diff image
src/core/baseline.ts     baseline files + manifest with checksums
src/report/report.ts     report model and HTML rendering
reporter/html-reporter.ts  Playwright reporter that writes snapshots/report/
scripts/                 approve and clean CLIs
demo-app/                static demo store + zero-dependency server
baselines/               approved baselines (committed)
```

## Limits

- Chromium only. Other browsers would need their own baselines.
- Comparison is pixel based. It does not understand layout or text, so a
  1-pixel shift of a large block counts every shifted pixel.
- Baselines are tied to the browser build; upgrading Playwright means
  re-recording them.
- `docker/` only packages the suite in the CI image for local runs
  (`docker compose -f docker/docker-compose.yml run --rm vrp`); there is no
  hosted service.

## License

MIT. The bundled DejaVu fonts keep their own license (`demo-app/fonts/LICENSE.txt`).
