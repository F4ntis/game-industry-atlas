export function createRequestGate() {
  let sequence = 0;
  return {
    next() {
      sequence += 1;
      return sequence;
    },
    invalidate() {
      sequence += 1;
    },
    isCurrent(requestId) {
      return requestId === sequence;
    }
  };
}

export function normalizeBackendUrl(value) {
  const input = String(value ?? "").trim();
  if (!input) throw new Error("Enter the HTTPS address of your GIA backend.");
  let url;
  try { url = new URL(input); }
  catch { throw new Error("Enter a valid backend URL, for example https://api.example.com."); }
  const localHosts = new Set(["localhost","127.0.0.1","::1"]);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && localHosts.has(url.hostname))) {
    throw new Error("Use HTTPS. HTTP is allowed only for a local development server.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("The backend address must not contain credentials, query parameters or a fragment.");
  }
  return url.toString().replace(/\/+$/, "");
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g,(character)=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[character]);
}

export function formatMoney(value,currency="PLN") {
  if (value === null || value === undefined || value === "") return "Not available";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Not available";
  try { return new Intl.NumberFormat("pl-PL",{style:"currency",currency}).format(amount); }
  catch { return String(value) + " " + currency; }
}

export function safeGgDealsUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["gg.deals","www.gg.deals"].includes(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}

export function safeExternalUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function buildCatalogueParams(kind,query="",page=1,filters={}) {
  const params=new URLSearchParams({kind,page:String(page),pageSize:"25"});
  const normalizedQuery=String(query??"").trim();
  if (normalizedQuery) params.set("q",normalizedQuery);
  const country=String(filters.country??"").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(country)) params.set("country",country);
  if (kind==="games") {
    const status=String(filters.status??"");
    const statuses=new Set(["rumoured","announced","in_development","early_access","released","cancelled","unknown"]);
    if (statuses.has(status)) params.set("status",status);
    const platform=String(filters.platform??"").trim();
    if (/^[a-z0-9][a-z0-9._-]{1,79}$/.test(platform)) params.set("platform",platform);
  }
  return params;
}
