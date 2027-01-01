export function isSameOriginMutation(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");

  if (fetchSite && fetchSite !== "same-origin") return false;
  if (origin !== null) return origin === requestOrigin;
  return fetchSite === "same-origin";
}
