# Visual Regression Platform

Pixel-accurate UI change detection with baseline management, multi-viewport support, and interactive HTML reports — built with Playwright, TypeScript, and Docker.

> Think Percy or Applitools, but self-hosted and fully open.

---

## Features

- **Automated screenshots** across configurable viewports (mobile / tablet / desktop)
- **Pixel-by-pixel diffing** via [pixelmatch](https://github.com/mapbox/pixelmatch) with tunable threshold
- **Baseline approval workflow** — CLI to review and approve new/changed snapshots
- **Interactive HTML report** — side-by-side baseline / actual / diff with filter controls
- **Docker** — guaranteed rendering consistency across machines
- **GitHub Actions** — PR comments with summary, artifact upload, baseline caching

---

## Quick Start

```bash
npm install
npx playwright install chromium

# First run: no baselines yet → status = "new"
npm test

# Approve all new snapshots as baselines
npm run approve -- --all

# Run again: now diffs against approved baselines
npm test
```

---

## Architecture

```
visual-regression-platform/
├── src/
│   ├── core/
│   │   ├── vrp.ts          # Main API: visualSnapshot()
│   │   ├── screenshot.ts   # Playwright capture with masking + animation freeze
│   │   ├── comparator.ts   # pixelmatch diff engine
│   │   └── baseline.ts     # Baseline store + manifest (JSON)
│   ├── config/
│   │   └── vrp.config.ts   # Defaults + defineConfig()
│   └── types/
│       └── index.ts
├── reporter/
│   └── html-reporter.ts    # Custom Playwright reporter → HTML with diff viewer
├── tests/
│   └── examples/
│       └── demo.spec.ts    # Example tests using visualSnapshot()
├── scripts/
│   ├── approve-baseline.ts # CLI: review + approve pending snapshots
│   └── clean-snapshots.ts  # CLI: remove stale actual/diff files
├── docker/
│   ├── Dockerfile
│   └── docker-compose.yml
├── .github/workflows/
│   └── visual-regression.yml
└── baselines/              # Committed to git — source of truth
    └── manifest.json
```

---

## Usage in Tests

```typescript
import { test, expect } from "@playwright/test";
import { visualSnapshot } from "../../src/core/vrp";

test("checkout page", async ({ page }) => {
  await page.goto("/checkout");

  const results = await visualSnapshot(page, "checkout", {
    // Mask dynamic content (prices, timestamps, user avatars)
    mask: [".cart-price", ".session-timer"],
    viewports: [
      { name: "mobile",  width: 375,  height: 812 },
      { name: "desktop", width: 1440, height: 900  },
    ],
  });

  for (const result of results) {
    expect(result.status).not.toBe("failed");
  }
});
```

---

## Baseline Workflow

```bash
# See all pending (new/changed) snapshots
npm run approve

# Approve everything
npm run approve -- --all

# Approve a specific page + viewport
npm run approve -- --name checkout --viewport mobile

# Clean up stale actual/diff images
npm run clean
npm run clean -- --force
```

---

## Docker

```bash
# Run full suite in a container (consistent fonts + GPU rendering)
docker-compose -f docker/docker-compose.yml run --rm vrp

# Or use the npm shortcut
npm run test:docker
```

---

## GitHub Actions

The workflow at `.github/workflows/visual-regression.yml`:

1. Restores approved baselines from cache (keyed to `main`)
2. Runs tests against `BASE_URL` (from secrets)
3. Posts a PR comment with pass/fail/new counts
4. Uploads the HTML report as a downloadable artifact
5. Saves updated baselines to cache on merges to `main`

To approve all new snapshots via CI, trigger the workflow manually with `approve_all: true`.

---

## Configuration

```typescript
// playwright.config.ts or per-suite
import { configure } from "./src/core/vrp";

configure({
  threshold: 0.1,        // per-pixel color diff tolerance (0–1)
  maxDiffRatio: 0.01,    // max % of pixels allowed to change (1% default)
  autoApproveNew: false, // set true in CI to auto-baseline on first run
  viewports: [
    { name: "mobile",  width: 375,  height: 812  },
    { name: "desktop", width: 1440, height: 900  },
  ],
});
```

---

## Stack

| Tool | Role |
|---|---|
| Playwright | Browser automation + screenshot capture |
| pixelmatch | Pixel-level image comparison |
| pngjs | PNG decode/encode for diff generation |
| TypeScript | Type safety across the platform |
| Docker | Consistent rendering environment |
| GitHub Actions | CI integration with PR comments |

---

## Comparison with Percy / Applitools

| Feature | This Platform | Percy | Applitools |
|---|---|---|---|
| Self-hosted | ✅ | ❌ | ❌ |
| Baseline approval workflow | ✅ | ✅ | ✅ |
| Multi-viewport | ✅ | ✅ | ✅ |
| AI-based smart diff | ❌ | ✅ | ✅ |
| Cost | Free | $$ | $$$$ |
| Custom reporters | ✅ | ❌ | ❌ |
| Docker support | ✅ | ✅ | ✅ |

---

## License

MIT
