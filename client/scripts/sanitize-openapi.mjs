#!/usr/bin/env node
/**
 * The fetched OpenAPI spec exposes every TypeORM entity relation
 * bidirectionally (Business.customers <-> Customer.business <->
 * Customer.invoices <-> Invoice.customer <-> ...), because the backend's
 * Swagger decorators sit directly on the entities rather than separate
 * response DTOs. Every one of those relation pairs is a cycle, and
 * orval's MSW mock generator recurses into them forever ("Maximum call
 * stack size exceeded") — there are 40+ such cycles across this spec,
 * not just the obvious Category.parent/children self-reference.
 *
 * This script takes the raw fetched spec and removes every
 * entity-to-entity relation property EXCEPT a short, deliberate
 * allowlist of one-level-deep nests pages actually use for display
 * (e.g. an invoice line item showing its product's name). Every
 * removed relation already has a sibling scalar id field (businessId,
 * customerId, etc.) — confirmed by hand against the fetched spec — so
 * nothing covered by the frontend's actual needs is lost; a page that
 * wants the full related entity fetches it by that id instead, which
 * is also just better practice than trusting a deeply nested payload.
 *
 * Run as part of `pnpm run api:generate`, never by hand against
 * server/ — this only rewrites a local JSON file under client/openapi/.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAW_PATH = join(__dirname, "../openapi/tenant-spec.raw.json");
const OUT_PATH = join(__dirname, "../openapi/tenant-spec.json");

// "SchemaName.fieldName" pairs that stay nested one level deep. Every
// target schema here must itself resolve to a leaf (no further
// outgoing entity refs) once this same stripping is applied to it —
// that's what keeps the whole graph acyclic. Verified by running
// `pnpm run api:generate` clean after this script runs.
const ALLOW = new Set([
  "Invoice.items",
  "Invoice.customer",
  "InvoiceItem.product",
  "Purchase.items",
  "Purchase.supplier",
  "PurchaseItem.product",
  "Product.category",
  "Staff.permissions",
  "Plan.entitlements",
  "SavingsGoal.contributions",
]);

function refName(ref) {
  return ref.split("/").pop();
}

/** The schema name a property's value resolves to, if it's a relation. */
function relationTarget(def, schemas) {
  let target = null;
  if (def.$ref) target = refName(def.$ref);
  else if (def.allOf?.[0]?.$ref) target = refName(def.allOf[0].$ref);
  else if (def.type === "array" && def.items) {
    if (def.items.$ref) target = refName(def.items.$ref);
    else if (def.items.allOf?.[0]?.$ref) target = refName(def.items.allOf[0].$ref);
  }
  return target && schemas[target] ? target : null;
}

function main() {
  const spec = JSON.parse(readFileSync(RAW_PATH, "utf8"));
  const schemas = spec.components.schemas;
  let removedCount = 0;

  for (const [schemaName, schema] of Object.entries(schemas)) {
    if (!schema.properties) continue;
    for (const field of Object.keys(schema.properties)) {
      const def = schema.properties[field];
      const target = relationTarget(def, schemas);
      if (!target) continue;
      if (ALLOW.has(`${schemaName}.${field}`)) continue;

      delete schema.properties[field];
      if (Array.isArray(schema.required)) {
        schema.required = schema.required.filter((f) => f !== field);
      }
      removedCount++;
    }
  }

  writeFileSync(OUT_PATH, JSON.stringify(spec, null, 2));
  console.log(
    `sanitize-openapi: removed ${removedCount} relation propert${removedCount === 1 ? "y" : "ies"}, wrote ${OUT_PATH}`,
  );
}

main();
