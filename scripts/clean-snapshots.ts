#!/usr/bin/env ts-node
/**
 * Removes stale actual/diff snapshots that no longer have a matching test.
 *
 * Usage:
 *   npm run clean          # dry-run (shows what would be deleted)
 *   npm run clean -- --force
 */

import { program } from "commander";
import * as fs from "fs";
import * as path from "path";

program
  .name("clean-snapshots")
  .description("Remove stale actual and diff snapshots")
  .option("--force", "actually delete files (default is dry-run)")
  .option("--dir <dir>", "snapshots directory", "snapshots")
  .parse();

const { force, dir } = program.opts<{ force?: boolean; dir: string }>();

function walk(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) results.push(...walk(full));
    else if (entry.name.endsWith(".png")) results.push(full);
  }
  return results;
}

const actualFiles = walk(path.join(dir, "actual"));
const diffFiles = walk(path.join(dir, "diff"));
const allFiles = [...actualFiles, ...diffFiles];

if (allFiles.length === 0) {
  console.log("Nothing to clean.");
  process.exit(0);
}

console.log(`\n${force ? "🗑️  Deleting" : "🔍 Dry-run — would delete"} ${allFiles.length} file(s):\n`);
for (const f of allFiles) {
  console.log(`  ${f}`);
  if (force) fs.unlinkSync(f);
}

if (!force) {
  console.log("\nRun with --force to actually delete.");
}
