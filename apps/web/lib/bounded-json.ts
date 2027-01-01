export type BoundedJsonErrorCode = "empty_response" | "response_too_large" | "invalid_json";

export class BoundedJsonError extends Error {
  readonly code: BoundedJsonErrorCode;

  constructor(code: BoundedJsonErrorCode, message: string) {
    super(message);
    this.name = "BoundedJsonError";
    this.code = code;
  }
}

export async function readBoundedJson(
  response: Response,
  maximumBytes: number,
  providerName: string,
): Promise<unknown> {
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1) {
    throw new RangeError("maximumBytes must be a positive safe integer");
  }

  const declaredLength = response.headers.get("content-length");
  if (
    declaredLength &&
    /^\d+$/.test(declaredLength.trim()) &&
    Number(declaredLength.trim()) > maximumBytes
  ) {
    try {
      await response.body?.cancel();
    } catch {}
    throw new BoundedJsonError(
      "response_too_large",
      `${providerName} returned a response larger than the configured safety limit.`,
    );
  }

  if (!response.body) {
    throw new BoundedJsonError(
      "empty_response",
      `${providerName} returned an empty response.`,
    );
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        try {
          await reader.cancel();
        } catch {}
        throw new BoundedJsonError(
          "response_too_large",
          `${providerName} returned a response larger than the configured safety limit.`,
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {}
    throw error;
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new BoundedJsonError(
      "invalid_json",
      `${providerName} returned invalid JSON or invalid UTF-8.`,
    );
  }
}
