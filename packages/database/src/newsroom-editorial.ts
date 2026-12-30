import type { Pool, PoolClient } from "pg";
import { getDatabasePool } from "./index.ts";

export type NewsEditorialStatus =
  | "pending_review"
  | "approved"
  | "published"
  | "rejected"
  | "withdrawn";

export type NewsEditorialAction = "approve" | "reject" | "publish" | "withdraw";

export type CreatePendingNewsInput = {
  actorUserId: string;
  evidenceRecordId: string;
  headline: string;
  summary?: string | null;
  eventDate?: string | null;
  sourcePublishedAt?: string | null;
  relatedGameId?: string | null;
};

export type NewsEditorialReviewInput = {
  actorUserId: string;
  newsItemId: string;
  action: NewsEditorialAction;
  reviewNote?: string | null;
};

export type NewsEditorialItem = {
  id: string;
  headline: string;
  summary: string | null;
  canonicalUrl: string;
  eventDate: string | null;
  sourcePublishedAt: string | null;
  detectedAt: string;
  editorialStatus: NewsEditorialStatus;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
  evidenceRecordId: string;
  evidenceUrl: string;
  evidenceRightsStatus: string;
  relatedGameId: string | null;
  relatedGameTitle: string | null;
  latestAction: string;
  latestReviewNote: string | null;
  latestReviewAt: string;
};

export type NewsEditorialEvidenceOption = {
  id: string;
  evidenceUrl: string;
  sourceExternalId: string | null;
  factualNote: string | null;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  redistributionStatus: string;
  sourcePolicyReviewed: boolean;
  observedAt: string;
};

export type NewsEditorialGameOption = {
  id: string;
  title: string;
  slug: string | null;
};

export class NewsEditorialError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "NewsEditorialError";
    this.code = code;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, field: string) {
  if (!UUID_PATTERN.test(value)) {
    throw new NewsEditorialError("invalid_request", field + " must be a UUID.");
  }
}

function normalizeText(value: string, field: string, maximum: number, allowEmpty = false): string {
  const text = value.trim();
  if ((!allowEmpty && text.length === 0) || text.length > maximum) {
    throw new NewsEditorialError("invalid_request", field + " must contain " + (allowEmpty ? "0" : "1") + "–" + maximum + " characters.");
  }
  return text;
}

function safeHttpUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Unsupported protocol");
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    throw new NewsEditorialError("invalid_request", "The evidence URL must be a valid HTTP(S) URL.");
  }
}

function normalizeEventDate(value: string | null | undefined): string | null {
  if (value == null || value.trim() === "") return null;
  const normalized = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new NewsEditorialError("invalid_request", "eventDate must use YYYY-MM-DD.");
  }
  const parsed = new Date(normalized + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
    throw new NewsEditorialError("invalid_request", "eventDate is not a valid calendar date.");
  }
  return normalized;
}

function normalizeSourcePublishedAt(value: string | null | undefined): Date | null {
  if (value == null || value.trim() === "") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new NewsEditorialError("invalid_request", "sourcePublishedAt must be a valid date/time.");
  }
  return parsed;
}

function normalizeReviewNote(value: string | null | undefined): string | null {
  const note = value?.trim() || null;
  if (note && note.length > 1000) {
    throw new NewsEditorialError("invalid_request", "Review note must not exceed 1,000 characters.");
  }
  return note;
}

export async function createPendingNewsItemOnClient(
  client: PoolClient,
  input: CreatePendingNewsInput,
): Promise<{ id: string; editorialStatus: "pending_review"; canonicalUrl: string }> {
  assertUuid(input.actorUserId, "actorUserId");
  assertUuid(input.evidenceRecordId, "evidenceRecordId");
  if (input.relatedGameId) assertUuid(input.relatedGameId, "relatedGameId");
  const actorResult = await client.query<{ github_login: string }>(
    "SELECT github_login FROM gia.app_users WHERE id = $1::uuid AND account_status = 'active' FOR SHARE",
    [input.actorUserId],
  );
  const actorLogin = actorResult.rows[0]?.github_login;
  if (!actorLogin) throw new NewsEditorialError("actor_not_active", "An active application account is required to create newsroom items.");

  const headline = normalizeText(input.headline, "headline", 300);
  const summary = input.summary == null || input.summary.trim() === ""
    ? null
    : normalizeText(input.summary, "summary", 1800, true);
  const eventDate = normalizeEventDate(input.eventDate);
  const sourcePublishedAt = normalizeSourcePublishedAt(input.sourcePublishedAt);

  const selected = await client.query<{
    evidence_id: string;
    source_id: string;
    evidence_url: string;
    evidence_rights_status: string;
  }>(
    "SELECT evidence.id AS evidence_id, evidence.source_id, evidence.evidence_url, " +
    "evidence.rights_status AS evidence_rights_status " +
    "FROM gia.evidence_records evidence " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.id = $1::uuid FOR SHARE OF evidence, source",
    [input.evidenceRecordId],
  );
  const evidence = selected.rows[0];
  if (!evidence) {
    throw new NewsEditorialError("evidence_not_found", "The source evidence record does not exist.");
  }

  const canonicalUrl = safeHttpUrl(evidence.evidence_url);
  if (input.relatedGameId) {
    const game = await client.query<{ id: string }>(
      "SELECT id FROM gia.games WHERE id = $1::uuid FOR KEY SHARE",
      [input.relatedGameId],
    );
    if (!game.rows[0]) {
      throw new NewsEditorialError("game_not_found", "The related game does not exist.");
    }
  }

  const inserted = await client.query<{ id: string }>(
    "INSERT INTO gia.news_items " +
    "(canonical_url, source_id, headline, summary, event_date, source_published_at, " +
    "editorial_status, rights_status, source_evidence_id) " +
    "VALUES ($1, $2::uuid, $3, $4, $5::date, $6::timestamptz, 'pending_review', $7, $8::uuid) " +
    "RETURNING id",
    [
      canonicalUrl,
      evidence.source_id,
      headline,
      summary,
      eventDate,
      sourcePublishedAt,
      evidence.evidence_rights_status,
      evidence.evidence_id,
    ],
  );
  const newsItemId = inserted.rows[0].id;

  if (input.relatedGameId) {
    await client.query(
      "INSERT INTO gia.news_entity_relations (news_item_id, entity_kind, entity_id, relation_kind) " +
      "VALUES ($1::uuid, 'game', $2::uuid, 'about') ON CONFLICT DO NOTHING",
      [newsItemId, input.relatedGameId],
    );
  }

  await client.query(
    "INSERT INTO gia.news_editorial_events " +
    "(news_item_id, action_kind, from_status, to_status, evidence_record_id, actor_kind, actor_user_id, actor_login) " +
    "VALUES ($1::uuid, 'created', NULL, 'pending_review', $2::uuid, 'human', $3::uuid, $4)",
    [newsItemId, evidence.evidence_id, input.actorUserId, actorLogin],
  );

  return { id: newsItemId, editorialStatus: "pending_review", canonicalUrl };
}

export async function createPendingNewsItem(
  input: CreatePendingNewsInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await createPendingNewsItemOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((error as { code?: string })?.code === "23505") {
      throw new NewsEditorialError("duplicate_url", "A newsroom item already uses this canonical URL.");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function reviewNewsItemOnClient(
  client: PoolClient,
  input: NewsEditorialReviewInput,
): Promise<{ id: string; editorialStatus: NewsEditorialStatus; reviewedAt: string }> {
  assertUuid(input.actorUserId, "actorUserId");
  assertUuid(input.newsItemId, "newsItemId");
  const actorResult = await client.query<{ github_login: string }>(
    "SELECT github_login FROM gia.app_users WHERE id = $1::uuid AND account_status = 'active' FOR SHARE",
    [input.actorUserId],
  );
  const actorLogin = actorResult.rows[0]?.github_login;
  if (!actorLogin) throw new NewsEditorialError("actor_not_active", "An active application account is required to decide newsroom items.");
  const reviewNote = normalizeReviewNote(input.reviewNote);

  const selected = await client.query<{
    id: string;
    editorial_status: NewsEditorialStatus;
    rights_status: string;
    evidence_record_id: string;
    evidence_rights_status: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
  }>(
    "SELECT news.id, news.editorial_status, news.rights_status, " +
    "evidence.id AS evidence_record_id, evidence.rights_status AS evidence_rights_status, " +
    "source.enabled AS source_enabled, source.redistribution_status AS source_redistribution_status, " +
    "source.policy_reviewed_at AS source_policy_reviewed_at " +
    "FROM gia.news_items news " +
    "JOIN gia.evidence_records evidence ON evidence.id = news.source_evidence_id AND evidence.source_id = news.source_id " +
    "JOIN gia.data_sources source ON source.id = news.source_id " +
    "WHERE news.id = $1::uuid FOR UPDATE OF news, evidence, source",
    [input.newsItemId],
  );
  const item = selected.rows[0];
  if (!item) {
    throw new NewsEditorialError("news_not_found", "The newsroom item or its evidence does not exist.");
  }

  const targetStatus: NewsEditorialStatus =
    input.action === "approve" ? "approved"
      : input.action === "reject" ? "rejected"
        : input.action === "publish" ? "published"
          : "withdrawn";

  const allowedTransitions: Record<NewsEditorialStatus, NewsEditorialAction[]> = {
    pending_review: ["approve", "reject"],
    approved: ["publish", "reject"],
    published: ["withdraw"],
    rejected: [],
    withdrawn: [],
  };
  if (!allowedTransitions[item.editorial_status].includes(input.action)) {
    throw new NewsEditorialError(
      "invalid_transition",
      "The requested newsroom action is not valid for the current editorial status.",
    );
  }

  if (input.action === "approve" || input.action === "publish") {
    const policyAllowed =
      item.rights_status === "allowed" &&
      item.evidence_rights_status === "allowed" &&
      item.source_enabled &&
      item.source_redistribution_status === "allowed" &&
      item.source_policy_reviewed_at !== null;
    if (!policyAllowed) {
      throw new NewsEditorialError(
        "source_policy_blocked",
        "Approval/publication requires allowed item and evidence rights plus an enabled, reviewed source that permits redistribution.",
      );
    }
  }

  const updated = await client.query<{ updated_at: Date }>(
    "UPDATE gia.news_items SET editorial_status = $2, " +
    "rights_status = $3, updated_at = now() " +
    "WHERE id = $1::uuid AND editorial_status = $4 RETURNING updated_at",
    [input.newsItemId, targetStatus, item.evidence_rights_status, item.editorial_status],
  );
  if (!updated.rows[0]) {
    throw new NewsEditorialError("already_reviewed", "The newsroom item was changed by another request.");
  }

  await client.query(
    "INSERT INTO gia.news_editorial_events " +
    "(news_item_id, action_kind, from_status, to_status, evidence_record_id, review_note, actor_kind, actor_user_id, actor_login) " +
    "VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6, 'human', $7::uuid, $8)",
    [
      input.newsItemId,
      input.action === "approve" ? "approved"
        : input.action === "reject" ? "rejected"
          : input.action === "publish" ? "published" : "withdrawn",
      item.editorial_status,
      targetStatus,
      item.evidence_record_id,
      reviewNote,
      input.actorUserId,
      actorLogin,
    ],
  );

  return {
    id: input.newsItemId,
    editorialStatus: targetStatus,
    reviewedAt: updated.rows[0].updated_at.toISOString(),
  };
}

export async function reviewNewsItem(
  input: NewsEditorialReviewInput,
  pool: Pool = getDatabasePool(),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await reviewNewsItemOnClient(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function listNewsForEditorial(
  status: NewsEditorialStatus | "all" = "pending_review",
  pool: Pool = getDatabasePool(),
): Promise<NewsEditorialItem[]> {
  const result = await pool.query<{
    id: string;
    headline: string;
    summary: string | null;
    canonical_url: string;
    event_date: Date | string | null;
    source_published_at: Date | null;
    detected_at: Date;
    editorial_status: NewsEditorialStatus;
    rights_status: string;
    source_name: string;
    source_enabled: boolean;
    source_redistribution_status: string;
    source_policy_reviewed_at: Date | null;
    evidence_record_id: string;
    evidence_url: string;
    evidence_rights_status: string;
    related_game_id: string | null;
    related_game_title: string | null;
    latest_action: string;
    latest_review_note: string | null;
    latest_review_at: Date;
  }>(
    "SELECT news.id, news.headline, news.summary, news.canonical_url, news.event_date, " +
    "news.source_published_at, news.detected_at, news.editorial_status, news.rights_status, " +
    "source.display_name AS source_name, source.enabled AS source_enabled, " +
    "source.redistribution_status AS source_redistribution_status, source.policy_reviewed_at AS source_policy_reviewed_at, " +
    "evidence.id AS evidence_record_id, evidence.evidence_url, evidence.rights_status AS evidence_rights_status, " +
    "(SELECT relation.entity_id::text FROM gia.news_entity_relations relation " +
    "WHERE relation.news_item_id = news.id AND relation.entity_kind = 'game' ORDER BY relation.entity_id LIMIT 1) AS related_game_id, " +
    "(SELECT game.canonical_title FROM gia.news_entity_relations relation " +
    "JOIN gia.games game ON relation.entity_kind = 'game' AND game.id::text = relation.entity_id::text " +
    "WHERE relation.news_item_id = news.id ORDER BY lower(game.canonical_title) LIMIT 1) AS related_game_title, " +
    "audit.action_kind AS latest_action, audit.review_note AS latest_review_note, audit.created_at AS latest_review_at " +
    "FROM gia.news_items news " +
    "JOIN gia.evidence_records evidence ON evidence.id = news.source_evidence_id AND evidence.source_id = news.source_id " +
    "JOIN gia.data_sources source ON source.id = news.source_id " +
    "JOIN LATERAL (" +
    "SELECT action_kind, review_note, created_at FROM gia.news_editorial_events " +
    "WHERE news_item_id = news.id ORDER BY created_at DESC, id DESC LIMIT 1" +
    ") audit ON true " +
    "WHERE ($1 = 'all' OR news.editorial_status = $1) " +
    "ORDER BY CASE news.editorial_status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 WHEN 'published' THEN 2 ELSE 3 END, news.detected_at DESC " +
    "LIMIT 200",
    [status],
  );

  return result.rows.map((row) => ({
    id: row.id,
    headline: row.headline,
    summary: row.summary,
    canonicalUrl: row.canonical_url,
    eventDate: row.event_date instanceof Date ? row.event_date.toISOString().slice(0, 10) : row.event_date,
    sourcePublishedAt: row.source_published_at?.toISOString() ?? null,
    detectedAt: row.detected_at.toISOString(),
    editorialStatus: row.editorial_status,
    rightsStatus: row.rights_status,
    sourceName: row.source_name,
    sourceEnabled: row.source_enabled,
    sourceRedistributionStatus: row.source_redistribution_status,
    sourcePolicyReviewed: row.source_policy_reviewed_at !== null,
    evidenceRecordId: row.evidence_record_id,
    evidenceUrl: row.evidence_url,
    evidenceRightsStatus: row.evidence_rights_status,
    relatedGameId: row.related_game_id,
    relatedGameTitle: row.related_game_title,
    latestAction: row.latest_action,
    latestReviewNote: row.latest_review_note,
    latestReviewAt: row.latest_review_at.toISOString(),
  }));
}

export async function searchNewsEditorialEvidence(
  query: string,
  pool: Pool = getDatabasePool(),
): Promise<NewsEditorialEvidenceOption[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 200) {
    throw new NewsEditorialError("invalid_request", "Evidence search requires 2–200 characters.");
  }
  const result = await pool.query<{
    id: string;
    evidence_url: string;
    source_external_id: string | null;
    factual_note: string | null;
    rights_status: string;
    source_name: string;
    source_enabled: boolean;
    redistribution_status: string;
    policy_reviewed_at: Date | null;
    observed_at: Date;
  }>(
    "SELECT evidence.id, evidence.evidence_url, evidence.source_external_id, evidence.factual_note, " +
    "evidence.rights_status, source.display_name AS source_name, source.enabled AS source_enabled, " +
    "source.redistribution_status, source.policy_reviewed_at, evidence.observed_at " +
    "FROM gia.evidence_records evidence " +
    "JOIN gia.data_sources source ON source.id = evidence.source_id " +
    "WHERE evidence.evidence_url ILIKE '%' || $1 || '%' " +
    "OR COALESCE(evidence.source_external_id, '') ILIKE '%' || $1 || '%' " +
    "OR COALESCE(evidence.factual_note, '') ILIKE '%' || $1 || '%' " +
    "ORDER BY evidence.observed_at DESC, evidence.id LIMIT 15",
    [normalized],
  );
  return result.rows.map((row) => ({
    id: row.id,
    evidenceUrl: row.evidence_url,
    sourceExternalId: row.source_external_id,
    factualNote: row.factual_note,
    rightsStatus: row.rights_status,
    sourceName: row.source_name,
    sourceEnabled: row.source_enabled,
    redistributionStatus: row.redistribution_status,
    sourcePolicyReviewed: row.policy_reviewed_at !== null,
    observedAt: row.observed_at.toISOString(),
  }));
}

export async function searchNewsEditorialGames(
  query: string,
  pool: Pool = getDatabasePool(),
): Promise<NewsEditorialGameOption[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 100) {
    throw new NewsEditorialError("invalid_request", "Game search requires 2–100 characters.");
  }
  const result = await pool.query<{ id: string; canonical_title: string; canonical_slug: string | null }>(
    "SELECT id, canonical_title, canonical_slug FROM gia.games " +
    "WHERE canonical_title ILIKE '%' || $1 || '%' OR COALESCE(canonical_slug, '') ILIKE '%' || $1 || '%' " +
    "ORDER BY canonical_title, id LIMIT 15",
    [normalized],
  );
  return result.rows.map((row) => ({ id: row.id, title: row.canonical_title, slug: row.canonical_slug }));
}
