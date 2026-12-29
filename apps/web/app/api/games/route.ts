import { isDatabaseConfigured } from "@gia/database";
import { listGames, type GameDevelopmentStatus } from "@gia/database/directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statuses = new Set<GameDevelopmentStatus>([
  "rumoured",
  "announced",
  "in_development",
  "early_access",
  "released",
  "cancelled",
  "unknown",
]);
const responseHeaders = {
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
};

function badRequest(message: string) {
  return Response.json({ error: "invalid_query", message }, { status: 400, headers: responseHeaders });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const statusValue = url.searchParams.get("status");
  if (statusValue && !statuses.has(statusValue as GameDevelopmentStatus)) {
    return badRequest("status is not a supported development status");
  }

  const countryValue = url.searchParams.get("country")?.trim().toUpperCase() || undefined;
  if (countryValue && !/^[A-Z]{2}$/.test(countryValue)) {
    return badRequest("country must be an ISO 3166-1 alpha-2 code");
  }

  const platformKey = url.searchParams.get("platform") || undefined;
  if (platformKey && !/^[a-z0-9][a-z0-9._-]{1,79}$/.test(platformKey)) {
    return badRequest("platform must be a valid platform key");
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
      { error: "database_not_configured", message: "The game catalogue database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await listGames({
      status: statusValue && statuses.has(statusValue as GameDevelopmentStatus)
        ? statusValue as GameDevelopmentStatus
        : undefined,
      countryCode: countryValue,
      platformKey,
      query,
      page,
      pageSize,
    });

    return Response.json(
      {
        data: result.items,
        pagination: {
          page: result.page,
          pageSize: result.pageSize,
          total: result.total,
          totalPages: result.totalPages,
        },
        filters: {
          status: statusValue || null,
          country: countryValue ?? null,
          platform: platformKey ?? null,
          q: query ?? null,
        },
      },
      { status: 200, headers: responseHeaders },
    );
  } catch {
    return Response.json(
      { error: "catalogue_unavailable", message: "The game catalogue is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
