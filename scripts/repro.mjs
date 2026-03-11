/**
 * Minimal reproduction for: https://github.com/sveltejs/language-tools/issues/2182
 * Fix (pending):            https://github.com/sveltejs/language-tools/pull/2965
 *
 * WHO THIS AFFECTS
 * ----------------
 * Library maintainers — not end users. Specifically, anyone who:
 *   1. Is publishing a Svelte component library (using svelte-package / emitDts), AND
 *   2. Has Svelte components that import shared TypeScript code from outside the
 *      Svelte source root (libRoot).
 *
 * This is a common pattern. For example, in jazz-tools the Svelte bindings live
 * in src/lib/ but import core runtime code from src/runtime/ — outside libRoot.
 *
 * WHAT GOES WRONG
 * ---------------
 * svelte-package forces rootDir = libRoot (src/lib/). When TypeScript follows an
 * import to a file outside rootDir, it emits that file's declaration using an
 * absolute path — because it cannot express the path relative to rootDir.
 *
 * emitDts does not filter these out, so TypeScript writes e.g. src/runtime/db.d.ts
 * next to the source file. The bug has two variants:
 *
 *   (a) The file is written directly next to the source (src/runtime/db.d.ts).
 *
 *   (b) A second bug compounds this: if pathPrefix is set (e.g. when declarationDir
 *       is relative), path.join(pathPrefix, absolutePath) collapses to the absolute
 *       path, writing into an unexpected location deep inside the source tree.
 *
 */

import { emitDts } from "svelte2tsx";
import { createRequire } from "module";
import { readdirSync, rmSync } from "fs";
import { join, relative, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);

// This mirrors what svelte-package passes to emitDts.
const libRoot = join(__dirname, "src", "lib");
const declarationDir = join(__dirname, "dist", "lib");

function findDtsOutsideDeclarationDir(root, declarationDir) {
  const absDecl = resolve(declarationDir);
  const results = [];
  const skip = new Set(["node_modules", "dist"]);

  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) walk(full);
      } else if (
        entry.name.endsWith(".d.ts") ||
        entry.name.endsWith(".d.ts.map")
      ) {
        if (!resolve(full).startsWith(absDecl)) {
          results.push(full);
        }
      }
    }
  }
  walk(root);
  return results;
}

const svelteShimsPath = require.resolve("svelte2tsx/svelte-shims.d.ts");

console.log("Project layout:");
console.log(
  "  src/lib/          ← libRoot (Svelte components, will be published)",
);
console.log("  src/runtime/      ← shared TypeScript, outside libRoot");
console.log(
  "  dist/lib/         ← declarationDir (where .d.ts files should go)",
);
console.log();
console.log("Provider.svelte imports from ../runtime/db.js — outside libRoot.");
console.log("Running emitDts (as svelte-package would)...");
console.log();

try {
  await emitDts({ declarationDir, libRoot, svelteShimsPath });
} catch (err) {
  console.error("emitDts threw:", err.message);
  process.exit(1);
}

const spurious = findDtsOutsideDeclarationDir(__dirname, declarationDir);

console.log("=== Result ===");
if (spurious.length === 0) {
  console.log("✓ No declaration files written outside dist/lib/");
  console.log("  Bug is fixed — scripts/cleanup.mjs can be deleted.");
} else {
  console.log("✗ BUG: Declaration files written outside dist/lib/:");
  for (const f of spurious) {
    console.log("  ", relative(__dirname, f));
  }
  console.log();
  console.log(
    "  This is why library maintainers like jazz-tools are forced to run",
  );
  console.log(
    "  a post-build cleanup script (scripts/cleanup.mjs) after every build.",
  );
  console.log();
  console.log("  Cleaning up spurious files...");
  for (const f of spurious) rmSync(f, { force: true });
  console.log("  Done.");
}

console.log();
console.log("Files written to dist/lib/:");
try {
  for (const f of readdirSync(declarationDir)) {
    console.log("  ", f);
  }
} catch {
  console.log("  (dist/lib/ was not created)");
}
