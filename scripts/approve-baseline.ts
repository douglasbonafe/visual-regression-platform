#!/usr/bin/env ts-node
/**
 * CLI to approve snapshots as new baselines.
 *
 * Usage:
 *   npm run approve                        # interactive: list pending, approve all
 *   npm run approve -- --name homepage     # approve specific snapshot (all viewports)
 *   npm run approve -- --name homepage --viewport mobile
 *   npm run approve -- --all               # approve everything pending
 */

import { program } from "commander";
import * as readline from "readline";
import * as path from "path";
import { approveSnapshot, listPendingSnapshots } from "../src/core/baseline";

program
  .name("approve-baseline")
  .description("Approve visual snapshots as new baselines")
  .option("--name <name>", "snapshot name to approve")
  .option("--viewport <viewport>", "viewport to approve (default: all)")
  .option("--all", "approve all pending snapshots without prompting")
  .option("--approved-by <user>", "author label for manifest", process.env.USER ?? "ci")
  .parse();

const opts = program.opts<{
  name?: string;
  viewport?: string;
  all?: boolean;
  approvedBy: string;
}>();

const SNAPSHOTS_DIR = "snapshots";

async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`${question} [y/N] `, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === "y" || answer.toLowerCase() === "yes");
    });
  });
}

async function main() {
  if (opts.name && opts.viewport) {
    // Approve a specific snapshot
    const actualPath = path.join(SNAPSHOTS_DIR, "actual", opts.viewport, `${opts.name}.png`);
    approveSnapshot(opts.name, opts.viewport, actualPath, opts.approvedBy);
    return;
  }

  if (opts.name) {
    // Approve all viewports for a given name
    const pending = listPendingSnapshots(SNAPSHOTS_DIR).filter((p) =>
      p.includes(`/${opts.name}.png`)
    );

    if (pending.length === 0) {
      console.log(`No pending snapshots found for "${opts.name}"`);
      return;
    }

    for (const p of pending) {
      const parts = p.split(path.sep);
      const viewport = parts[parts.length - 2];
      const name = parts[parts.length - 1].replace(".png", "");
      approveSnapshot(name, viewport, p, opts.approvedBy);
    }
    return;
  }

  // List all pending
  const pending = listPendingSnapshots(SNAPSHOTS_DIR);

  if (pending.length === 0) {
    console.log("✅ No pending snapshots. All baselines are up to date.");
    return;
  }

  console.log(`\n🆕 Pending snapshots (${pending.length}):\n`);
  pending.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));

  if (!opts.all) {
    const ok = await confirm("\nApprove all as new baselines?");
    if (!ok) {
      console.log("Aborted.");
      return;
    }
  }

  for (const p of pending) {
    const parts = p.split(path.sep);
    const viewport = parts[parts.length - 2];
    const name = parts[parts.length - 1].replace(".png", "");
    approveSnapshot(name, viewport, p, opts.approvedBy);
  }

  console.log(`\n✅ Approved ${pending.length} snapshot(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
