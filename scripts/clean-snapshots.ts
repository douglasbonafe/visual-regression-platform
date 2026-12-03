/**
 * Deletes generated actual/diff screenshots (never baselines).
 *
 *   npm run clean             # dry run
 *   npm run clean -- --force
 */
import { program } from "commander";
import * as fs from "fs";
import * as path from "path";

program
  .name("clean-snapshots")
  .description("Remove generated actual and diff screenshots")
  .option("--force", "actually delete files (default is a dry run)")
  .option("--dir <dir>", "snapshots directory", "snapshots")
  .parse();

const { force, dir } = program.opts<{ force?: boolean; dir: string }>();

function walk(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith(".png") ? [full] : [];
  });
}

const files = [...walk(path.join(dir, "actual")), ...walk(path.join(dir, "diff"))];
if (files.length === 0) {
  console.log("Nothing to clean.");
} else {
  console.log(`${force ? "Deleting" : "Dry run — would delete"} ${files.length} file(s):`);
  for (const f of files) {
    console.log(`  ${f}`);
    if (force) fs.unlinkSync(f);
  }
  if (!force) console.log("Run with --force to delete.");
}
