import { isIP } from "node:net";

const ALLOWED_PROXY_HEADERS = new Set(["cf-connecting-ip", "x-real-ip"]);

export function trustedClientAddress(
  request: Request,
  configuredHeader: string | undefined,
): string {
  const header = configuredHeader?.trim().toLowerCase();
  if (!header || !ALLOWED_PROXY_HEADERS.has(header)) return "unknown";

  const value = request.headers.get(header)?.trim();
  if (!value || value.includes(",") || value.length > 64 || isIP(value) === 0) {
    return "unknown";
  }
  return value;
}
