import assert from "node:assert/strict";
import test from "node:test";
import {
  buildIgdbQuery,
  fetchIgdbAccessToken,
  fetchIgdbPage,
  IgdbApiError,
} from "../src/connectors/igdb/client.ts";

test("builds a bounded APICalypse game query with an ID cursor", () => {
  const query = buildIgdbQuery("games", 120, 45);
  assert.match(query, /^fields id,name,slug,url,first_release_date/);
  assert.match(query, /where id > 45 sort id asc; limit 120;/);
  assert.doesNotMatch(query, /OFFSET/i);
});

test("builds a company query without requesting images or long descriptions", () => {
  const query = buildIgdbQuery("companies", 50);
  assert.match(query, /fields id,name,slug,url,websites.url;/);
  assert.doesNotMatch(query, /logo|description|image/i);
});

test("rejects unsafe page limits and cursors", () => {
  assert.throws(() => buildIgdbQuery("games", 0), (error) => error instanceof IgdbApiError && error.safeCode === "invalid_request");
  assert.throws(() => buildIgdbQuery("companies", 251), (error) => error instanceof IgdbApiError && error.safeCode === "invalid_request");
  assert.throws(() => buildIgdbQuery("games", 10, Number.MAX_SAFE_INTEGER + 1), /safe integer/);
});

test("fetches a Twitch app token using form-encoded credentials", async () => {
  let requestUrl = "";
  let requestBody = "";
  const fakeFetch = async (input, init) => {
    requestUrl = String(input);
    requestBody = String(init.body);
    return new Response(JSON.stringify({ access_token: "mock-access-token-123", expires_in: 3600, token_type: "bearer" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const token = await fetchIgdbAccessToken("client-id", "client-secret", fakeFetch);
  assert.equal(requestUrl, "https://id.twitch.tv/oauth2/token");
  assert.equal(new URLSearchParams(requestBody).get("client_id"), "client-id");
  assert.equal(new URLSearchParams(requestBody).get("client_secret"), "client-secret");
  assert.equal(token.accessToken, "mock-access-token-123");
  assert.equal(token.expiresIn, 3600);
});

test("sends IGDB credentials in headers and parses an array response", async () => {
  let requestUrl = "";
  let requestInit;
  const fakeFetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify([{ id: 101, name: "Synthetic Game" }]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const records = await fetchIgdbPage("games", "client-id", "access-token", 10, 100, fakeFetch);
  assert.equal(requestUrl, "https://api.igdb.com/v4/games");
  assert.equal(requestInit.headers["Client-ID"], "client-id");
  assert.equal(requestInit.headers.Authorization, "Bearer access-token");
  assert.match(requestInit.body, /where id > 100/);
  assert.deepEqual(records, [{ id: 101, name: "Synthetic Game" }]);
});

test("does not expose provider response bodies in HTTP errors", async () => {
  const fakeFetch = async () => new Response("sensitive provider diagnostics", { status: 403 });
  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError &&
      error.safeCode === "http_error" &&
      !error.message.includes("sensitive"),
  );
});

test("rejects oversized and malformed JSON responses", async () => {
  const malformedFetch = async () => new Response("{not-json", { status: 200 });
  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, malformedFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "invalid_json",
  );
});
