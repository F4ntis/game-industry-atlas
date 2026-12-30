import {createHash} from "node:crypto";
import {getDatabasePool} from "./index.ts";
import type {PoolClient} from "pg";

const GLOBAL_SUBJECT_HASH=createHash("sha256")
  .update("gia:gg-deals:global-usage-bucket")
  .digest("hex");

const LIMITS={
  "global-minute":80,
  "global-hour":900,
  "client-minute":10,
  "client-hour":100
} as const;

export type GgDealsUsageReservation={
  allowed:boolean;
  retryAfterSeconds:number;
  remaining:{
    globalMinute:number;
    globalHour:number;
    clientMinute:number;
    clientHour:number;
  };
};

/**
 * Atomically reserves provider record units in global and client windows.
 * Only a one-way hash of the client identifier is stored; raw IP addresses
 * are never written to the database.
 */
export async function reserveGgDealsUsage(
  units:number,
  clientHash:string,
  executor?:PoolClient
):Promise<GgDealsUsageReservation> {
  if (!Number.isSafeInteger(units)||units<1||units>10) {
    throw new Error("GG.deals usage reservation units must be between 1 and 10.");
  }
  if (!/^[0-9a-f]{64}$/.test(clientHash)) {
    throw new Error("GG.deals client hash must be a SHA-256 hex digest.");
  }

  const ownsConnection=!executor;
  const client=executor??await getDatabasePool().connect();
  let transactionOpen=false;
  try {
    if (ownsConnection) {
      await client.query("BEGIN");
      transactionOpen=true;
    }

    // Minute/hour windows expire quickly; bounded cleanup prevents the
    // accounting table from growing indefinitely on a high-traffic install.
    await client.query(
      "DELETE FROM gia.api_usage_buckets WHERE window_started_at < now() - interval '2 hours'"
    );

    const result=await client.query<{
      scope_key:keyof typeof LIMITS;
      units:number;
      window_ends_at:Date;
    }>(
      "WITH bumped AS ("+
      "  INSERT INTO gia.api_usage_buckets (scope_key,subject_hash,window_started_at,units) VALUES "+
      "    ('global-minute',$1::char(64),date_trunc('minute',now()),$3),"+
      "    ('global-hour',$1::char(64),date_trunc('hour',now()),$3),"+
      "    ('client-minute',$2::char(64),date_trunc('minute',now()),$3),"+
      "    ('client-hour',$2::char(64),date_trunc('hour',now()),$3) "+
      "  ON CONFLICT (scope_key,subject_hash,window_started_at) DO UPDATE "+
      "    SET units=gia.api_usage_buckets.units+EXCLUDED.units,updated_at=now() "+
      "  RETURNING scope_key,units,window_started_at"+
      ") "+
      "SELECT scope_key,units,CASE "+
      "  WHEN scope_key IN ('global-minute','client-minute') THEN window_started_at+interval '1 minute' "+
      "  ELSE window_started_at+interval '1 hour' END AS window_ends_at "+
      "FROM bumped",
      [GLOBAL_SUBJECT_HASH,clientHash,units]
    );

    if (ownsConnection) {
      await client.query("COMMIT");
      transactionOpen=false;
    }

    const counts=new Map(result.rows.map(row=>[row.scope_key,Number(row.units)]));
    const remaining={
      globalMinute:Math.max(0,LIMITS["global-minute"]-(counts.get("global-minute")??0)),
      globalHour:Math.max(0,LIMITS["global-hour"]-(counts.get("global-hour")??0)),
      clientMinute:Math.max(0,LIMITS["client-minute"]-(counts.get("client-minute")??0)),
      clientHour:Math.max(0,LIMITS["client-hour"]-(counts.get("client-hour")??0))
    };

    const blocked=result.rows.filter(row=>Number(row.units)>LIMITS[row.scope_key]);
    const now=Date.now();
    const retryAfterSeconds=blocked.length
      ? Math.max(1,...blocked.map(row=>Math.ceil((new Date(row.window_ends_at).getTime()-now)/1000)))
      : 0;

    return {allowed:blocked.length===0,retryAfterSeconds,remaining};
  } catch(error) {
    if (ownsConnection && transactionOpen) await client.query("ROLLBACK").catch(()=>undefined);
    throw error;
  } finally {
    if (ownsConnection) client.release();
  }
}
