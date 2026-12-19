#!/usr/bin/env node
/**
 * Post-processes orval's generated MSW mock files (each tag folder's
 * own .msw.ts under src/api/generated/) to replace every bare wildcard
 * handler path (one starting with a lone leading asterisk) with one
 * anchored to TENANT_API_BASE (src/mocks/api-base.ts) — orval's own MSW
 * generator has no config option for this, so it's patched here instead
 * of by hand. Run automatically as the last step of `pnpm run
 * api:generate` (package.json), so a future regeneration from a live
 * spec gets this fix re-applied rather than silently regressing it.
 *
 * Why this matters: a leading asterisk matches ANY same-origin fetch
 * ending in that suffix — not just real API calls. It's what caused a
 * hard navigation to an admin page (e.g. an admin workspaces detail
 * route) to come back with a fake tenant Family object's JSON instead
 * of the page, because the generated families.msw.ts's own wildcard
 * detail-route handler matched the admin page's own document request.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GENERATED_ROOT = join(__dirname, "..", "src", "api", "generated");

// Matches a quoted string literal starting with "*/" — e.g. '*/families' or '*/families/:id'.
const WILDCARD = /(['"])\*\/((?:(?!\1).)*)\1/g;

let totalFiles = 0;
let totalReplacements = 0;

for (const folder of readdirSync(GENERATED_ROOT, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const mswPath = join(GENERATED_ROOT, folder.name, `${folder.name}.msw.ts`);
  let content;
  try {
    content = readFileSync(mswPath, "utf-8");
  } catch {
    continue; // not every generated tag folder has a .msw.ts file
  }

  let fileReplacements = 0;
  const patched = content.replace(WILDCARD, (_match, _quote, remainder) => {
    fileReplacements++;
    return `\`\${TENANT_API_BASE}/${remainder}\``;
  });
  if (fileReplacements === 0) continue;

  // Insert the import right after the last top-level `import ... from '...'` block.
  const importInsertion = `\nimport { TENANT_API_BASE } from "../../../mocks/api-base";\n`;
  const lastImportMatch = [...patched.matchAll(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm)].pop();
  const withImport = lastImportMatch
    ? patched.slice(0, lastImportMatch.index + lastImportMatch[0].length) +
      importInsertion +
      patched.slice(lastImportMatch.index + lastImportMatch[0].length)
    : importInsertion + patched;

  writeFileSync(mswPath, withImport, "utf-8");
  totalFiles++;
  totalReplacements += fileReplacements;
  console.log(`patched ${folder.name}/${folder.name}.msw.ts (${fileReplacements} handler${fileReplacements === 1 ? "" : "s"})`);
}

console.log(`\nDone: ${totalReplacements} handler path(s) anchored across ${totalFiles} file(s).`);
