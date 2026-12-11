#!/usr/bin/env node
/**
 * Counts off-scale style literals and refuses to let the number grow.
 *
 * This is a ratchet, not a gate. The app has hundreds of these and fixing them
 * all at once is not the plan — so the script compares against a committed
 * budget and fails only when a change makes things WORSE. Migrating a screen
 * lowers the number; `--save` writes the new floor.
 *
 *   npm run design:check          report, and fail if worse than the budget
 *   npm run design:check -- --save  accept the current numbers as the new floor
 *
 * Files that DEFINE the scale are skipped; so is mock data, which is content.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "src");
const BUDGET = join(ROOT, "design-budget.json");

/** The scale, as it will exist after the type migration. */
const ALLOWED = {
  // socialType roles: display/title/section/body/label/caption/overline + input
  fontSize: new Set([36, 30, 21, 16, 15, 13, 11]),
  // three weights, assigned by role
  fontWeight: new Set(["400", "600", "800"]),
  // socialSpacing, including the two values the app actually uses
  spacing: new Set([0, 4, 8, 12, 16, 20, 24, 32, 48]),
  // socialRadius
  radius: new Set([14, 20, 28, 34, 999]),
};

const SKIP = [
  "src/theme/",          // defines the scale
  "src/data/",           // content, not UI
  "src/screens/archive/" // flagged-off code, not shipping
];

const RULES = [
  { key: "fontSize",   re: /\bfontSize:\s*(\d+)/g,                       ok: (v) => ALLOWED.fontSize.has(+v) },
  { key: "fontWeight", re: /\bfontWeight:\s*"(\d+|bold|normal)"/g,       ok: (v) => ALLOWED.fontWeight.has(v) },
  { key: "spacing",    re: /\b(?:padding|margin|gap)(?:Horizontal|Vertical|Top|Bottom|Left|Right)?:\s*(\d+)/g,
                       ok: (v) => ALLOWED.spacing.has(+v) },
  // Only flag small radii. Anything >= 36 is almost always `size / 2` on a
  // decorative circle, which is derived rather than arbitrary.
  { key: "radius",     re: /\bborderRadius:\s*(\d+)/g,                   ok: (v) => +v >= 36 || ALLOWED.radius.has(+v) },
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(full)) out.push(full);
  }
  return out;
}

const counts = { fontSize: 0, fontWeight: 0, spacing: 0, radius: 0 };
const byFile = new Map();

for (const file of walk(SRC)) {
  const rel = relative(ROOT, file);
  if (SKIP.some((s) => rel.startsWith(s))) continue;
  const lines = readFileSync(file, "utf8").split("\n");

  lines.forEach((line, i) => {
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line))) {
        if (rule.ok(m[1])) continue;
        counts[rule.key]++;
        if (!byFile.has(rel)) byFile.set(rel, []);
        byFile.get(rel).push(`${i + 1}: ${rule.key} ${m[1]}`);
      }
    }
  });
}

const total = Object.values(counts).reduce((a, b) => a + b, 0);
const ranked = [...byFile.entries()].sort((a, b) => b[1].length - a[1].length);

for (const [file, hits] of ranked.slice(0, 15)) {
  console.log(`\n  ${file}  (${hits.length})`);
  for (const hit of hits.slice(0, 6)) console.log(`      ${hit}`);
  if (hits.length > 6) console.log(`      … ${hits.length - 6} more`);
}

console.log(`\n  ${"─".repeat(52)}`);
for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(12)} ${v}`);
console.log(`  ${"TOTAL".padEnd(12)} ${total}   across ${byFile.size} files\n`);

const save = process.argv.includes("--save");
const prev = existsSync(BUDGET) ? JSON.parse(readFileSync(BUDGET, "utf8")) : null;

if (save || !prev) {
  writeFileSync(BUDGET, JSON.stringify({ total, counts, updated: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
  console.log(`  budget ${prev ? "updated" : "created"}: ${total}\n`);
  process.exit(0);
}

if (total > prev.total) {
  console.log(`  ✗ budget is ${prev.total}, found ${total} (+${total - prev.total}). Fix them or run with --save.\n`);
  process.exit(1);
}

console.log(
  total < prev.total
    ? `  ✓ down ${prev.total - total} from ${prev.total}. Run with --save to lock it in.\n`
    : `  ✓ holding at ${total}.\n`,
);
