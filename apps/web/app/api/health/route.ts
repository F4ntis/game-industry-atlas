import { getDatabaseHealth, isDatabaseConfigured } from "@gia/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        status: "ok",
        application: "game-industry-atlas",
        database: { status: "not_configured" },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const database = await getDatabaseHealth();
    return Response.json(
      {
        status: "ok",
        application: "game-industry-atlas",
        database: {
          status: "connected",
          postgresVersion: database.postgresVersion,
          postgisVersion: database.postgisVersion,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      {
        status: "degraded",
        application: "game-industry-atlas",
        database: { status: "unavailable" },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
