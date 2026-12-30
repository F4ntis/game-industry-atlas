import { isDatabaseConfigured } from "@gia/database";
import { listCountries } from "@gia/database/directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function badRequest(message: string) {
  return Response.json({ error: "invalid_query", message }, { status: 400, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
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
      { error: "database_not_configured", message: "The country reference database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await listCountries({ query: query || undefined, page, pageSize });
    return Response.json({ data: result.items, pagination: {
      page: result.page, pageSize: result.pageSize, total: result.total, totalPages: result.totalPages,
    } }, { status: 200, headers: { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" } });
  } catch {
    return Response.json(
      { error: "country_directory_unavailable", message: "The country directory is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
