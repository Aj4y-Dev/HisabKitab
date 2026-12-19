/**
 * Audit log — the route (`AuditLogControllerFindForBusinessParams`) and
 * filters are real, but the response has no declared Swagger type
 * (returns `customInstance<void>`, same "Missing Swagger response types"
 * pattern as gap #10), so the shape here (manual-types.ts's
 * `AuditLogEntry`) is a reasonable target, not a confirmed real contract.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";

export function auditLogHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/audit-logs`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("audit-log-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const actorId = url.searchParams.get("actorId");
      const action = url.searchParams.get("action");
      const entityType = url.searchParams.get("entityType");
      const entityId = url.searchParams.get("entityId");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 200);

      let items = scenario === "empty" ? [] : [...dataset.auditLogEntries];
      if (actorId) items = items.filter((e) => e.actorId === actorId);
      if (action) items = items.filter((e) => e.action === action);
      if (entityType) items = items.filter((e) => e.entityType === entityType);
      if (entityId) items = items.filter((e) => e.entityId === entityId);
      if (from) items = items.filter((e) => e.createdAt >= from);
      if (to) items = items.filter((e) => e.createdAt <= to);

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: items.slice(start, start + limit), meta: { page, limit, total } });
    }),
  ];
}
