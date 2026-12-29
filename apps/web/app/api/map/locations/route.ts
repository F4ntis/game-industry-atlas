import { isDatabaseConfigured } from "@gia/database";
import { listMapLocations, type OrganizationDirectoryRole } from "@gia/database/directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roles = new Set<OrganizationDirectoryRole>(["developer", "publisher"]);
const responseHeaders = {
  "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120",
};

function badRequest(message: string) {
  return Response.json({ error: "invalid_query", message }, { status: 400, headers: responseHeaders });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const roleValue = url.searchParams.get("role") ?? "all";
  if (roleValue !== "all" && !roles.has(roleValue as OrganizationDirectoryRole)) {
    return badRequest("role must be all, developer or publisher");
  }

  const countryValue = url.searchParams.get("country")?.trim().toUpperCase() || undefined;
  if (countryValue && !/^[A-Z]{2}$/.test(countryValue)) {
    return badRequest("country must be an ISO 3166-1 alpha-2 code");
  }

  const query = url.searchParams.get("q")?.trim();
  if (query && query.length > 100) return badRequest("q must be 100 characters or fewer");

  const limit = Number(url.searchParams.get("limit") ?? "250");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
    return badRequest("limit must be an integer between 1 and 500");
  }

  let bounds: { west: number; south: number; east: number; north: number } | undefined;
  const bboxValue = url.searchParams.get("bbox");
  if (bboxValue) {
    const parts = bboxValue.split(",").map(Number);
    if (
      parts.length !== 4 ||
      !parts.every(Number.isFinite) ||
      parts[0] < -180 || parts[0] > 180 ||
      parts[2] < -180 || parts[2] > 180 ||
      parts[1] < -90 || parts[1] > 90 ||
      parts[3] < -90 || parts[3] > 90 ||
      parts[0] >= parts[2] ||
      parts[1] >= parts[3]
    ) {
      return badRequest("bbox must be west,south,east,north in valid WGS84 bounds");
    }
    bounds = {
      west: parts[0],
      south: parts[1],
      east: parts[2],
      north: parts[3],
    };
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "Map location data is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await listMapLocations({
      role: roleValue === "all" ? undefined : roleValue as OrganizationDirectoryRole,
      countryCode: countryValue,
      query,
      bounds,
      limit,
    });

    return Response.json(
      {
        data: result.items,
        pagination: {
          returned: result.items.length,
          limit,
          truncated: result.truncated,
        },
        filters: {
          role: roleValue,
          country: countryValue ?? null,
          q: query ?? null,
          bbox: bounds ?? null,
        },
      },
      { status: 200, headers: responseHeaders },
    );
  } catch {
    return Response.json(
      { error: "map_data_unavailable", message: "Public map locations are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
