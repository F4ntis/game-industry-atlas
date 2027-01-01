import assert from "node:assert/strict";
import test from "node:test";
import {
  buildIgdbQuery,
  fetchIgdbAccessToken,
  fetchIgdbPage,
  IgdbApiError,
} from "../src/connectors/igdb/client.ts";

function cancelableResponse(status, headers = {}) {
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  return {
    response: new Response(body, { status, headers }),
    wasCancelled: () => cancelled,
  };
}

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

test("does not expose provider response bodies and cancels permanent HTTP errors", async () => {
  const discarded = cancelableResponse(403);
  const fakeFetch = async () => discarded.response;
  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError &&
      error.safeCode === "http_error" &&
      !error.message.includes("sensitive"),
  );
  assert.equal(discarded.wasCancelled(), true, "permanent HTTP error bodies must be discarded");
});

test("rejects oversized declared responses before reading their bodies", async () => {
  let pulled = false;
  let cancelled = false;
  const body = new ReadableStream({
    pull() {
      pulled = true;
      throw new Error("The declared oversized body must not be read");
    },
    cancel() {
      cancelled = true;
    },
  }, { highWaterMark: 0 });
  const fakeFetch = async () => new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/json",
      "content-length": String(2 * 1024 * 1024 + 1),
    },
  });

  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "response_too_large",
  );
  assert.equal(pulled, false);
  assert.equal(cancelled, true);
});

test("stops a streamed response at the 2 MiB cap and cancels the reader", async () => {
  let chunksPulled = 0;
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      chunksPulled += 1;
      controller.enqueue(new Uint8Array(64 * 1024));
    },
    cancel() {
      cancelled = true;
    },
  }, { highWaterMark: 0 });
  const fakeFetch = async () => new Response(body, {
    status: 200,
    headers: { "content-type": "application/json" },
  });

  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "response_too_large",
  );
  assert.equal(chunksPulled, 33, "the reader must stop at the first chunk crossing the 2 MiB cap");
  assert.equal(cancelled, true, "the oversized response stream must be cancelled");
});

test("rejects malformed UTF-8 rather than silently decoding replacement characters", async () => {
  const fakeFetch = async () => new Response(new Uint8Array([0xff, 0xfe, 0xfd]), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "invalid_encoding",
  );
});

test("cancels a transient 429 body before retrying and then succeeds", async () => {
  let requests = 0;
  const discarded = cancelableResponse(429, { "retry-after": "0" });
  const fakeFetch = async () => {
    requests += 1;
    if (requests === 1) return discarded.response;
    return new Response(JSON.stringify([{ id: 101, name: "Recovered Game" }]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const records = await fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch);
  assert.equal(requests, 2);
  assert.equal(discarded.wasCancelled(), true);
  assert.deepEqual(records, [{ id: 101, name: "Recovered Game" }]);
});

test("cancels every retryable 5xx body including the final failed attempt", async () => {
  let requests = 0;
  let cancellations = 0;
  const fakeFetch = async () => {
    requests += 1;
    return new Response(new ReadableStream({
      cancel() {
        cancellations += 1;
      },
    }), {
      status: 503,
      headers: { "retry-after": "0" },
    });
  };

  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, fakeFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "http_5xx",
  );
  assert.equal(requests, 3, "the retry policy must remain bounded to three total attempts");
  assert.equal(cancellations, 3, "all discarded response bodies must be cancelled");
});

test("rejects malformed JSON after bounded stream reading", async () => {
  const malformedFetch = async () => new Response("{not-json", {
    status: 200,
    headers: { "content-type": "application/json" },
  });
  await assert.rejects(
    () => fetchIgdbPage("games", "client-id", "access-token", 10, undefined, malformedFetch),
    (error) => error instanceof IgdbApiError && error.safeCode === "invalid_json",
  );
});
