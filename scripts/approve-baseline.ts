/**
 * Approve reviewed screenshots as baselines.
 *
 *   npm run approve                                   # list pending, ask before approving
 *   npm run approve -- --all                          # approve every pending snapshot
 *   npm run approve -- --name checkout                # every pending viewport of one snapshot
 *   npm run approve -- --name checkout --viewport mobile
 *
 * "Pending" = an actual screenshot that has no baseline yet, or whose last
 * comparison failed (see listPendingSnapshots).
 */
import { program } from "commander";
import * as readline from "readline";
import * as path from "path";
import { approveSnapshot, listPendingSnapshots } from "../src/core/baseline";
import { defaultConfig } from "../src/config/vrp.config";

program
  .name("approve-baseline")
  .description("Approve visual snapshots as baselines")
  .option("--name <name>", "snapshot name to approve")
  .option("--viewport <viewport>", "viewport to approve (default: all pending viewports)")
  .option("--all", "approve all pending snapshots without prompting")
  .option("--approved-by <user>", "name recorded in manifest.json", process.env.USER ?? "unknown")
  .option("--baseline-dir <dir>", "baseline directory", defaultConfig.baselineDir)
  .option("--snapshots-dir <dir>", "snapshots directory", defaultConfig.snapshotsDir)
  .parse();

const opts = program.opts<{
  name?: string;
  viewport?: string;
  all?: boolean;
  approvedBy: string;
  baselineDir: string;
  snapshotsDir: string;
}>();

function parse(p: string): { name: string; viewport: string } {
  return { viewport: path.basename(path.dirname(p)), name: path.basename(p, ".png") };
}

async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`${question} [y/N] `, (answer) => {
      rl.close();
      resolve(["y", "yes"].includes(answer.trim().toLowerCase()));
    });
  });
}

async function main(): Promise<void> {
  let pending = listPendingSnapshots(opts.baselineDir, opts.snapshotsDir).map((p) => ({ p, ...parse(p) }));
  if (opts.name) pending = pending.filter((s) => s.name === opts.name);
  if (opts.viewport) pending = pending.filter((s) => s.viewport === opts.viewport);

  if (pending.length === 0) {
    console.log("No pending snapshots match. Run the visual tests first (npm run test:visual).");
    return;
  }

  console.log(`Pending snapshots (${pending.length}):`);
  pending.forEach((s) => console.log(`  ${s.viewport}/${s.name}  ←  ${s.p}`));

  const explicit = Boolean(opts.all || opts.name);
  if (!explicit && !(await confirm("Approve all of them as baselines?"))) {
    console.log("Aborted.");
    return;
  }

  for (const s of pending) {
    approveSnapshot(opts.baselineDir, s.name, s.viewport, s.p, opts.approvedBy);
    console.log(`approved ${s.viewport}/${s.name}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
