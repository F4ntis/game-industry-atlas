import { isDatabaseConfigured } from "@gia/database";
import {
  listIngestionActivity,
  type IngestionRunStatus,
} from "@gia/database/operations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statuses = new Set<IngestionRunStatus>([
  "queued",
  "running",
  "succeeded",
  "partial",
  "failed",
  "cancelled",
]);

function badRequest(message: string) {
  return Response.json({ error: "invalid_query", message }, { status: 400, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const statusValue = url.searchParams.get("status");
  if (statusValue && !statuses.has(statusValue as IngestionRunStatus)) {
    return badRequest("status is not a supported ingestion status");
  }

  const query = url.searchParams.get("q")?.trim();
  if (query && query.length > 100) return badRequest("q must be 100 characters or fewer");

  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "20");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000) {
    return badRequest("page must be an integer between 1 and 10000");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return badRequest("pageSize must be an integer between 1 and 50");
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "The ingestion activity database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await listIngestionActivity({
      status: statusValue ? statusValue as IngestionRunStatus : undefined,
      query: query || undefined,
      page,
      pageSize,
    });
    return Response.json({
      data: result.items,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      },
    }, {
      status: 200,
      headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" },
    });
  } catch {
    return Response.json(
      { error: "activity_unavailable", message: "The ingestion activity log is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
