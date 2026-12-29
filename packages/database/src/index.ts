import { Pool, type QueryResultRow } from "pg";

export type DatabaseHealth = {
  postgresVersion: string;
  postgisVersion: string;
  databaseName: string;
};

type GiaGlobal = typeof globalThis & {
  __giaDatabasePool?: Pool;
};

const giaGlobal = globalThis as GiaGlobal;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDatabasePool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (!giaGlobal.__giaDatabasePool) {
    giaGlobal.__giaDatabasePool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
      max: 8,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
      statement_timeout: 5_000,
      application_name: "game-industry-atlas-web",
    });

    giaGlobal.__giaDatabasePool.on("error", (error: Error & { code?: string }) => {
      // Do not log connection strings, SQL values or full provider error payloads.
      console.error("[gia-db] idle pool error", error.code ?? "unknown");
    });
  }

  return giaGlobal.__giaDatabasePool;
}

export async function getDatabaseHealth(): Promise<DatabaseHealth> {
  const pool = getDatabasePool();
  const result = await pool.query<QueryResultRow>(
    "SELECT current_setting('server_version') AS postgres_version, " +
    "public.PostGIS_Full_Version() AS postgis_version, current_database() AS database_name",
  );
  const row = result.rows[0];

  return {
    postgresVersion: String(row.postgres_version),
    postgisVersion: String(row.postgis_version),
    databaseName: String(row.database_name),
  };
}

export async function closeDatabasePool(): Promise<void> {
  if (giaGlobal.__giaDatabasePool) {
    const pool = giaGlobal.__giaDatabasePool;
    giaGlobal.__giaDatabasePool = undefined;
    await pool.end();
  }
}
