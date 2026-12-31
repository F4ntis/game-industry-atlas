import assert from "node:assert/strict";
import test from "node:test";
import { readBoundedJson, BoundedJsonError } from "../lib/bounded-json.ts";

test("parses a response within the byte limit", async () => {
  const result = await readBoundedJson(
    new Response('{"ok":true}', { headers: { "content-length": "11" } }),
    64,
    "Test provider",
  );
  assert.deepEqual(result, { ok: true });
});

test("rejects oversized declared Content-Length before reading the body", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("{}"));
      controller.close();
    },
  });
  const response = {
    headers: new Headers({ "content-length": "1025" }),
    body,
  };
  await assert.rejects(
    () => readBoundedJson(response, 1024, "Test provider"),
    (error) => error instanceof BoundedJsonError && error.code === "response_too_large",
  );
});

test("enforces the byte cap while streaming when Content-Length is absent", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1024));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  await assert.rejects(
    () => readBoundedJson(new Response(stream), 1024, "Test provider"),
    (error) => error instanceof BoundedJsonError && error.code === "response_too_large",
  );
});

test("rejects invalid JSON and missing bodies", async () => {
  await assert.rejects(
    () => readBoundedJson(new Response("{"), 64, "Test provider"),
    (error) => error instanceof BoundedJsonError && error.code === "invalid_json",
  );
  await assert.rejects(
    () => readBoundedJson(new Response(null), 64, "Test provider"),
    (error) => error instanceof BoundedJsonError && error.code === "empty_response",
  );
});

test("rejects a declared length larger than the cap even when leading zeros are present", async () => {
  const response = {
    headers: new Headers({ "content-length": "0001025" }),
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{}"));
        controller.close();
      },
    }),
  };
  await assert.rejects(
    () => readBoundedJson(response, 1024, "Test provider"),
    (error) => error instanceof BoundedJsonError && error.code === "response_too_large",
  );
});

test("rejects invalid byte limits before accessing a response stream", async () => {
  const response = new Response("{}");
  await assert.rejects(
    () => readBoundedJson(response, 0, "Test provider"),
    (error) => error instanceof RangeError && /positive safe integer/.test(error.message),
  );
  await assert.rejects(
    () => readBoundedJson(response, Number.MAX_SAFE_INTEGER + 1, "Test provider"),
    RangeError,
  );
});
