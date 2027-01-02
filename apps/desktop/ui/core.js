
const MAX_BACKEND_RESPONSE_BYTES = 2 * 1024 * 1024;

function responseLimitError() {
  const error = new Error("The backend response exceeds the 2 MiB safety limit.");
  error.code = "RESPONSE_TOO_LARGE";
  return error;
}

function invalidResponseError() {
  const error = new Error("The backend returned invalid JSON or invalid UTF-8.");
  error.code = "RESPONSE_INVALID_JSON";
  return error;
}

export async function readBoundedJson(response, maxBytes = MAX_BACKEND_RESPONSE_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error("The response size limit must be a positive safe integer.");
  }

  const contentLength = response?.headers?.get?.("content-length");
  if (typeof contentLength === "string" && /^\d+$/.test(contentLength)) {
    const declaredBytes = Number(contentLength);
    if (Number.isSafeInteger(declaredBytes) && declaredBytes > maxBytes) {
      try { await response.body?.cancel(); } catch {}
      throw responseLimitError();
    }
  }

  let bytes;
  if (response?.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (!(value instanceof Uint8Array)) {
          throw invalidResponseError();
        }
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          const error = responseLimitError();
          try { await reader.cancel(error); } catch {}
          throw error;
        }
        chunks.push(value);
      }
    } catch (error) {
      try { await reader.cancel(error); } catch {}
      throw error;
    } finally {
      try { reader.releaseLock(); } catch {}
    }
    bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    let text;
    try { text = await response.text(); }
    catch { throw invalidResponseError(); }
    bytes = new TextEncoder().encode(text);
    if (bytes.byteLength > maxBytes) throw responseLimitError();
  }

  let text;
  try { text = new TextDecoder("utf-8", {fatal:true}).decode(bytes); }
  catch { throw invalidResponseError(); }
  try { return JSON.parse(text); }
  catch { throw invalidResponseError(); }
}

export function createRequestGate() {
  let sequence = 0;
  let controller = new AbortController();
  return {
    next() {
      controller?.abort();
      sequence += 1;
      controller = new AbortController();
      return sequence;
    },
    invalidate() {
      sequence += 1;
      controller?.abort();
      controller = null;
    },
    signal(requestId) {
      return requestId === sequence ? controller?.signal : undefined;
    },
    isCurrent(requestId) {
      return requestId === sequence;
    }
  };
}

export function createRequestGateGroup(names) {
  if (!Array.isArray(names) || names.length === 0) {
    throw new Error("At least one request-gate name is required.");
  }
  const uniqueNames = [...new Set(names)];
  if (uniqueNames.some(name => typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9]*$/.test(name))) {
    throw new Error("Request-gate names must be simple identifiers.");
  }
  const gates = Object.fromEntries(uniqueNames.map(name => [name, createRequestGate()]));
  Object.defineProperty(gates, "invalidateAll", {
    enumerable: false,
    value() {
      for (const name of uniqueNames) gates[name].invalidate();
    }
  });
  return gates;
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
    if (url.protocol !== "https:" || url.username || url.password || !["gg.deals","www.gg.deals"].includes(url.hostname)) return null;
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


const SAVED_RECORD_KINDS = new Set(["games","developers","publishers"]);
const MAX_SAVED_RECORDS = 500;

export function normalizeSavedRecords(value) {
  if (!Array.isArray(value)) return [];
  const normalized = [];
  const seen = new Set();
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const kind = String(entry.kind ?? "");
    const identifier = String(entry.identifier ?? "").trim();
    if (!SAVED_RECORD_KINDS.has(kind) || !identifier || identifier.length > 200 || /[\u0000-\u001f\u007f]/.test(identifier)) continue;
    const key = kind + "\u0000" + identifier;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = String(entry.label ?? "").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0, 200) || identifier;
    const savedAt = typeof entry.savedAt === "string" && Number.isFinite(Date.parse(entry.savedAt)) ? entry.savedAt : null;
    normalized.push({kind, identifier, label, savedAt});
    if (normalized.length >= MAX_SAVED_RECORDS) break;
  }
  return normalized;
}

export function buildSavedRecordsExport(records) {
  return JSON.stringify(
    normalizeSavedRecords(records).map(({kind,identifier,label,savedAt})=>({
      kind,identifier,label,savedAt
    })),
    null,
    2
  );
}

export function toggleSavedRecord(records, record) {
  const current = normalizeSavedRecords(records);
  const candidate = normalizeSavedRecords([record])[0];
  if (!candidate) return {records: current, saved: false, changed: false};
  const index = current.findIndex(item => item.kind === candidate.kind && item.identifier === candidate.identifier);
  if (index >= 0) {
    current.splice(index, 1);
    return {records: current, saved: false, changed: true};
  }
  if (current.length >= MAX_SAVED_RECORDS) return {records: current, saved: false, changed: false};
  current.push(candidate);
  return {records: current, saved: true, changed: true};
}


export function normalizePagination(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const toSafeInteger=(input,fallback)=>{
    const number=typeof input==="number"?input:Number(input);
    return Number.isSafeInteger(number)?number:fallback;
  };
  const total=Math.max(0,Math.min(1_000_000_000,toSafeInteger(value.total,0)));
  const pageSize=Math.max(1,Math.min(50,toSafeInteger(value.pageSize,25)));
  const totalPages=Math.min(10_000,Math.ceil(total/pageSize));
  const requestedPage=toSafeInteger(value.page,1);
  const page=Math.max(1,Math.min(requestedPage,Math.max(1,totalPages)));
  return {page,pageSize,total,totalPages};
}

export function normalizeSecTicker(value) {
  const ticker=String(value??"").trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.-]{0,9}$/.test(ticker)) throw new Error("Enter a valid SEC-listed ticker (1–10 letters, numbers, dots or hyphens).");
  return ticker;
}
export function buildSecLookupParams(ticker) { return new URLSearchParams({ticker:normalizeSecTicker(ticker)}); }
export function safeSecFilingUrl(value) {
  if (typeof value!=="string") return null;
  try {
    const url=new URL(value);
    if (url.protocol!=="https:" || !["sec.gov","www.sec.gov"].includes(url.hostname) || url.username || url.password) return null;
    return url.toString();
  } catch { return null; }
}
