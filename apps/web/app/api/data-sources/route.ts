import { isDatabaseConfigured } from "@gia/database";
import { listDataSources } from "@gia/database/operations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "database_not_configured", message: "The data-source registry is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const data = await listDataSources();
    return Response.json({ data, count: data.length }, {
      status: 200,
      headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch {
    return Response.json(
      { error: "source_registry_unavailable", message: "The data-source registry is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
