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

export function buildPriceLookupParams(gameIds,region="pl") {
  const ids=[...new Set((Array.isArray(gameIds)?gameIds:[])
    .map(id=>String(id??"").trim().toLowerCase()).filter(Boolean))];
  const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!ids.length || ids.length>10 || ids.some(id=>!uuidPattern.test(id))) {
    throw new Error("Select between 1 and 10 valid catalogue games.");
  }
  const normalizedRegion=String(region??"").trim().toLowerCase();
  const regions=new Set(["au","be","br","ca","ch","de","dk","es","eu","fi","fr","gb","ie","it","nl","no","pl","se","us"]);
  if (!regions.has(normalizedRegion)) throw new Error("The selected price region is not supported.");
  return new URLSearchParams({gameIds:ids.join(","),region:normalizedRegion});
}

export function buildCsv(rows) {
  if (!Array.isArray(rows) || rows.length===0) return "";
  return rows.map(row=>{
    if (!Array.isArray(row)) throw new Error("CSV rows must be arrays.");
    return row.map(value=>{
      let cell=String(value??"");
      if (/^[\s\uFEFF]*[=+\-@]/.test(cell)) cell="'"+cell;
      return '"'+cell.replace(/"/g,'""')+'"';
    }).join(",");
  }).join("\r\n");
}

export function buildBackendDiagnostics(health) {
  const apiStatus=health?.status==="ok"?"connected":health?.status==="degraded"?"degraded":"unknown";
  const databaseStatus=["connected","not_configured","unavailable"].includes(health?.database?.status)
    ? health.database.status
    : "unknown";
  const ggDealsStatus=health?.providers?.ggDeals?.configured===true
    ? "configured"
    : health?.providers?.ggDeals?.configured===false
      ? "not_configured"
      : "unknown";
  return {apiStatus,databaseStatus,ggDealsStatus};
}
