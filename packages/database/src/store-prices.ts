import {getDatabasePool} from "./index.ts";
import type {Pool} from "pg";
type Queryable=Pick<Pool,"query">;

export type VerifiedSteamAppId={gameId:string;steamAppId:string};

/**
 * Resolve Steam app IDs only when an approved, currently valid field-evidence
 * record is backed by evidence and a source that permits redistribution.
 */
export async function listVerifiedSteamAppIds(
  gameIds:readonly string[],
  executor:Queryable=getDatabasePool()
):Promise<VerifiedSteamAppId[]> {
  const normalized=[...new Set(gameIds.map(value=>value.trim().toLowerCase()))]
    .filter(value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value))
    .slice(0,10);
  if (!normalized.length) return [];
  const result=await executor.query<{game_id:string;steam_app_id:string}>(
    "SELECT identifier.entity_id::text AS game_id, identifier.external_id AS steam_app_id "+
    "FROM gia.external_identifiers identifier "+
    "WHERE identifier.entity_kind='game' AND identifier.namespace='steam.app' "+
    "AND identifier.entity_id=ANY($1::uuid[]) AND identifier.external_id ~ '^[0-9]{1,12}$' "+
    "AND EXISTS (SELECT 1 FROM gia.field_evidence field "+
    "JOIN gia.evidence_records evidence ON evidence.id=field.evidence_record_id "+
    "JOIN gia.data_sources source ON source.id=evidence.source_id "+
    "WHERE field.entity_kind='game' AND field.entity_id=identifier.entity_id "+
    "AND field.field_path='external_identifiers.steam.app' AND field.review_status='approved' "+
    "AND field.reviewed_at IS NOT NULL AND (field.valid_from IS NULL OR field.valid_from<=now()) "+
    "AND (field.valid_until IS NULL OR field.valid_until>=now()) "+
    "AND evidence.rights_status='allowed' AND source.redistribution_status='allowed') "+
    "ORDER BY identifier.entity_id",
    [normalized]
  );
  return result.rows.map(row=>({gameId:row.game_id,steamAppId:row.steam_app_id}));
}
