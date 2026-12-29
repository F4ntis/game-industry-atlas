import { isDatabaseConfigured } from "@gia/database";
import { listOrganizations, type OrganizationDirectoryRole } from "@gia/database/directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roles = new Set<OrganizationDirectoryRole>(["developer", "publisher"]);
const responseHeaders = {
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
};

function badRequest(message: string) {
  return Response.json({ error: "invalid_query", message }, { status: 400, headers: responseHeaders });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const roleValue = url.searchParams.get("role") ?? "developer";
  if (!roles.has(roleValue as OrganizationDirectoryRole)) {
    return badRequest("role must be developer or publisher");
  }

  const countryValue = url.searchParams.get("country")?.trim().toUpperCase() || undefined;
  if (countryValue && !/^[A-Z]{2}$/.test(countryValue)) {
    return badRequest("country must be an ISO 3166-1 alpha-2 code");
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
      { error: "database_not_configured", message: "The directory database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await listOrganizations({
      role: roleValue as OrganizationDirectoryRole,
      countryCode: countryValue,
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
        filters: { role: roleValue, country: countryValue ?? null, q: query ?? null },
      },
      { status: 200, headers: responseHeaders },
    );
  } catch {
    return Response.json(
      { error: "directory_unavailable", message: "The organization directory is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
