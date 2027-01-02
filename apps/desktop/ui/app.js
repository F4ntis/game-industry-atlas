import { buildBackendDiagnostics, buildCatalogueParams, buildCsv, buildPriceLookupParams, buildSavedRecordsExport, buildSecLookupParams, createRequestGateGroup, escapeHtml, formatMoney, normalizeBackendUrl, normalizePagination, normalizeSavedRecords, readBoundedJson, safeExternalUrl, safeGgDealsUrl, safeSecFilingUrl, toggleSavedRecord } from "./core.js";

const STORAGE_KEY = "gia.desktop.backendUrl";
const SAVED_RECORDS_KEY = "gia.desktop.savedRecords.v1";
const PRICE_REGIONS = [
  ["au","Australia"],["be","Belgium"],["br","Brazil"],["ca","Canada"],["ch","Switzerland"],
  ["de","Germany"],["dk","Denmark"],["es","Spain"],["eu","Europe"],["fi","Finland"],
  ["fr","France"],["gb","United Kingdom"],["ie","Ireland"],["it","Italy"],["nl","Netherlands"],
  ["no","Norway"],["pl","Poland"],["se","Sweden"],["us","United States"]
];
function priceRegionLabel(code) {
  return PRICE_REGIONS.find(([key])=>key===code)?.[1]||String(code||"").toUpperCase();
}
const requestGates = createRequestGateGroup([
  "connection","overview","directory","profile","price","sec"
]);
const main = document.getElementById("app-main");
const navButtons = [...document.querySelectorAll("[data-view]")];
const initialBackendUrl=readStoredUrl();
const state = {
  view:"overview", backendUrl:initialBackendUrl, backendUrlDraft:initialBackendUrl, savedRecords:readSavedRecords(), health:null, connectionError:null,
  healthCheckedAt:null, healthLatencyMs:null, healthStatusCode:null, healthChecking:false,
  games:{items:[],pagination:null}, developers:{items:[],pagination:null}, publishers:{items:[],pagination:null},
  platforms:[], selectedPriceGames:[], priceComparison:null, priceRegion:"pl", secTicker:"", secResult:null, secError:null, query:"", page:1, filters:{status:"",country:"",platform:""}
};

function changeBackendUrl(nextUrl) {
  if (state.backendUrl === nextUrl) return false;
  requestGates.invalidateAll();
  state.backendUrl = nextUrl;
  state.backendUrlDraft = nextUrl;
  state.health = null;
  state.connectionError = null;
  state.healthCheckedAt = null;
  state.healthLatencyMs = null;
  state.healthStatusCode = null;
  state.healthChecking = false;
  state.games = {items:[],pagination:null};
  state.developers = {items:[],pagination:null};
  state.publishers = {items:[],pagination:null};
  state.platforms = [];
  state.selectedPriceGames = [];
  state.priceComparison = null;
  state.secTicker = "";
  state.secResult = null;
  state.secError = null;
  return true;
}

function readStoredUrl() {
  try { return localStorage.getItem(STORAGE_KEY) || ""; } catch { return ""; }
}

function readSavedRecords() {
  try {
    const stored=localStorage.getItem(SAVED_RECORDS_KEY);
    return normalizeSavedRecords(stored?JSON.parse(stored):[]);
  } catch { return []; }
}
function persistSavedRecords(records) {
  try { localStorage.setItem(SAVED_RECORDS_KEY,JSON.stringify(records)); return true; }
  catch { return false; }
}
function exportSavedRecords() {
  if (!state.savedRecords.length) return;
  let objectUrl;
  try {
    const blob = new Blob([buildSavedRecordsExport(state.savedRecords)], {
      type:"application/json;charset=utf-8"
    });
    objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "gia-saved-records-" + new Date().toISOString().slice(0,10) + ".json";
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
  } catch {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const target = document.getElementById("profile-result");
    if (target) target.insertAdjacentHTML("afterbegin",
      '<div class="notice error">Could not export the saved-record list. Check the application download permissions and try again.</div>');
  }
}
function updateSavedRecord(record) {
  const candidate={...record,savedAt:record.savedAt||new Date().toISOString()};
  const result=toggleSavedRecord(state.savedRecords,candidate);
  if (!result.changed || !persistSavedRecords(result.records)) return null;
  state.savedRecords=result.records;
  return result.saved;
}
function showSavedStorageError() {
  const target=document.getElementById("profile-result");
  if (target) target.insertAdjacentHTML("afterbegin", '<div class="notice error">The saved-record list could not be updated. Check local application storage or remove older entries.</div>');
}
function apiUrl(path) { return state.backendUrl.replace(/\/+$/,"") + path; }

async function apiRequest(path,{signal:requestSignal}={}) {
  if (!state.backendUrl) throw new Error("Backend URL is not configured.");
  const controller = new AbortController();
  let timedOut = false;
  const abortFromOwner = () => controller.abort();
  if (requestSignal?.aborted) controller.abort();
  else requestSignal?.addEventListener("abort",abortFromOwner,{once:true});
  const timeout = setTimeout(()=>{timedOut=true;controller.abort();},12000);
  try {
    const response = await fetch(apiUrl(path),{
      method:"GET",headers:{Accept:"application/json"},cache:"no-store",mode:"cors",
      credentials:"omit",redirect:"error",signal:controller.signal
    });
    let payload = {};
    try {
      payload = await readBoundedJson(response);
    } catch (error) {
      if (error?.code === "RESPONSE_TOO_LARGE" || response.ok) throw error;
      // Non-JSON error pages still receive a safe HTTP-status message below.
    }
    if (!response.ok) {
      const message=response.status===503 && payload?.error==="gg_deals_not_configured"
        ? "GG.deals is not configured on the backend yet."
        : response.status===503 && payload?.error==="sec_edgar_not_configured"
          ? "SEC EDGAR is not configured. Set SEC_EDGAR_USER_AGENT on the GIA backend."
          : payload?.message || payload?.error || "The backend returned HTTP " + response.status + ".";
      const error=new Error(message);
      error.status=response.status;
      error.payload=payload;
      error.retryAfterSeconds=Number(response.headers.get("Retry-After"))||null;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error?.name === "AbortError" && timedOut) throw new Error("The backend did not respond within 12 seconds.");
    if (error?.name === "AbortError") throw error;
    if (error instanceof TypeError) throw new Error("Cannot reach the backend. Check the URL, HTTPS certificate and desktop CORS configuration. Redirect responses are blocked.");
    throw error;
  } finally {
    clearTimeout(timeout);
    requestSignal?.removeEventListener("abort",abortFromOwner);
  }
}

function setConnectionStatus(kind,label,detail) {
  const pill=document.getElementById("connection-pill");
  const dot=document.getElementById("sidebar-status-dot");
  pill.className="connection-pill "+kind;
  pill.innerHTML="<i></i><span>"+escapeHtml(label)+"</span>";
  dot.className="status-dot "+(kind==="online"?"online":kind==="warning"?"warning":"");
  document.getElementById("sidebar-status-title").textContent=label;
  document.getElementById("sidebar-status-detail").textContent=detail;
}
function heading(eyebrow,title,description) {
  return '<div class="page-heading"><div><p class="eyebrow">'+escapeHtml(eyebrow)+'</p><h1>'+
    escapeHtml(title)+'</h1><p class="page-description">'+escapeHtml(description)+'</p></div></div>';
}
function emptyState(title,description,button="") {
  return '<div class="empty-state"><div class="empty-mark">G/A</div><strong>'+escapeHtml(title)+
    '</strong><p>'+escapeHtml(description)+'</p>'+button+'</div>';
}
function connectionPrompt() {
  return '<section class="panel">'+emptyState(
    "Connect your GIA backend",
    "The desktop client is a separate application. It reads current catalogue, price and SEC research data from your hosted GIA API; it does not use the GitHub Pages snapshot. Configure the HTTPS backend address to continue.",
    '<button class="button primary" type="button" data-action="settings">Open connection settings</button>'
  )+'</section>';
}
function metric(label,value,detail) {
  return '<div class="metric-card"><span>'+escapeHtml(label)+'</span><strong>'+
    escapeHtml(value===undefined||value===null?"—":value)+'</strong><small>'+escapeHtml(detail)+'</small></div>';
}
function moduleRow(title,detail,view) {
  return '<a class="module-row" href="#" data-view="'+view+'"><span><strong>'+escapeHtml(title)+
    '</strong><small>'+escapeHtml(detail)+'</small></span><span class="module-arrow">→</span></a>';
}
function summaryLine(label,value) {
  return '<div class="summary-line"><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(value)+'</strong></div>';
}

function overviewView() {
  if (!state.backendUrl) {
    return heading("DESKTOP WORKSPACE","Industry intelligence","A dedicated desktop workspace for exploring the global video game industry.")+
      '<div class="hero"><div class="hero-copy"><p class="eyebrow">GAME INDUSTRY ATLAS / DESKTOP</p><h1>Research the games industry from one workspace.</h1><p>Browse source-backed game and company records, explore price intelligence from official stores and connect directly to the live GIA backend.</p></div><div class="hero-aside"><span>Backend connection</span><strong>Not configured</strong><small>One-time setup required</small></div></div>'+connectionPrompt();
  }
  const database=state.health?.database?.status||"unknown";
  return '<div class="hero"><div class="hero-copy"><p class="eyebrow">GAME INDUSTRY ATLAS / DESKTOP</p><h1>Industry intelligence, without the noise.</h1><p>Explore the live catalogue through a purpose-built desktop interface. Every published record is expected to retain its source and evidence trail.</p></div><div class="hero-aside"><span>Backend status</span><strong>'+
    (database==="connected"?"Connected":"Available")+'</strong><small>'+escapeHtml(state.backendUrl)+'</small></div></div>'+
    '<section class="metric-grid">'+
      metric("Games",state.games.pagination?.total,"Catalogue records")+
      metric("Developers",state.developers.pagination?.total,"Studio directory")+
      metric("Publishers",state.publishers.pagination?.total,"Publisher directory")+
      metric("Database",database==="connected"?"ONLINE":"OFFLINE","Backend database status")+
    '</section><div class="section-grid">'+
      '<section class="panel"><div class="panel-header"><h2>Explore the platform</h2><span>LIVE MODULES</span></div><div class="panel-body module-list">'+
        moduleRow("Games database","Search game records, platforms and release information.","games")+
        moduleRow("Developer directory","Browse game studios and development teams.","developers")+
        moduleRow("Publisher directory","Explore publishers and their verified company records.","publishers")+
        moduleRow("Price intelligence","Check the lowest available official-store price.","prices")+
        moduleRow("Financial data","Review annual public-company facts and source filings.","financials")+
      '</div></section><section class="panel"><div class="panel-header"><h2>System status</h2><span>CONNECTION</span></div><div class="panel-body connection-summary">'+
        summaryLine("API endpoint",state.backendUrl)+
        summaryLine("Database",database==="connected"?"Connected":database.replaceAll("_"," "))+
        summaryLine("GG.deals provider",state.health?.providers?.ggDeals?.configured?"Configured":"Not configured")+
        summaryLine("Client mode","Remote API · no embedded database")+
      '</div></section></div>';
}

function directoryView(kind) {
  const config={
    games:{title:"Games",eyebrow:"GAMES DATABASE",description:"Search the canonical game catalogue and review current release and platform metadata.",label:"GAME RECORDS"},
    developers:{title:"Developers",eyebrow:"COMPANY DIRECTORY",description:"Browse verified game studios, development teams and co-development companies.",label:"DEVELOPER RECORDS"},
    publishers:{title:"Publishers",eyebrow:"COMPANY DIRECTORY",description:"Browse publishers and their source-backed organisation records.",label:"PUBLISHER RECORDS"}
  }[kind];
  const statusOptions=[
    ["rumoured","Rumoured"],["announced","Announced"],["in_development","In development"],
    ["early_access","Early access"],["released","Released"],["cancelled","Cancelled"],["unknown","Unknown"]
  ].map(([value,label])=>'<option value="'+value+'"'+(state.filters.status===value?" selected":"")+'>'+label+'</option>').join("");
  const statusControl=kind==="games"
    ? '<label class="filter-field"><span>Development status</span><select class="input" name="status"><option value="">All statuses</option>'+statusOptions+'</select></label>'
    : "";
  const platformOptions=state.platforms.map(platform=>'<option value="'+escapeHtml(platform.platformKey)+'"'+
    (state.filters.platform===platform.platformKey?" selected":"")+'>'+escapeHtml(platform.displayName)+
    ' · '+escapeHtml(platform.platformFamily)+'</option>').join("");
  const platformControl=kind==="games"
    ? '<label class="filter-field"><span>Platform</span><select class="input" name="platform"><option value="">All platforms</option>'+platformOptions+'</select></label>'
    : "";
  const filterForm='<form class="directory-filters" id="directory-search"><div class="directory-search-row">'+
    '<input class="input search-main" name="q" value="'+escapeHtml(state.query)+'" maxlength="100" placeholder="Search '+config.title.toLowerCase()+'" aria-label="Search '+config.title+'">'+
    '<button class="button primary" type="submit">Apply filters</button></div><div class="directory-filter-row">'+statusControl+
    platformControl+'<label class="filter-field"><span>Country code</span><input class="input" name="country" value="'+escapeHtml(state.filters.country)+'" maxlength="2" placeholder="PL" aria-label="Filter by ISO country code"></label>'+
    '<button class="button subtle filter-reset" type="button" data-action="reset-filters">Reset</button></div></form>';
  return heading(config.eyebrow,config.title,config.description)+
    '<div class="toolbar"><div class="directory-filter-wrap">'+filterForm+'</div><span class="tag">'+config.label+'</span></div>'+
    '<section class="panel" id="directory-panel"><div class="loading-state"><span class="loader"></span><p>Loading catalogue records</p></div></section>'+
    '<div id="profile-result" aria-live="polite"></div>';
}

function updatePriceSelectionUi() {
  const count=state.selectedPriceGames.length;
  const label=document.getElementById("price-selection-count");
  const button=document.getElementById("compare-selected-prices");
  const clearButton=document.getElementById("clear-price-selection");
  if (label) label.textContent=count+" of 10 games selected";
  if (clearButton) clearButton.disabled=count===0;
  if (button) {
    button.disabled=count===0 || count>10;
    button.textContent=count?"Compare "+count+" selected "+(count===1?"game":"games"):"Compare selected prices";
  }
  document.querySelectorAll("[data-price-select]").forEach(input=>{
    input.disabled=!input.checked && count>=10;
  });
}

function renderPriceComparison(selected,response,region) {
  const results=Array.isArray(response.data)?response.data:[];
  const byGameId=new Map(results.map(item=>[item.gameId,item]));
  const rows=selected.map(game=>{
    const item=byGameId.get(game.id);
    if (!item) {
      return '<tr><td>'+escapeHtml(game.title)+'</td><td><span class="tag">NO PRICE DATA</span></td><td>—</td><td>—</td><td>—</td></tr>';
    }
    const url=safeGgDealsUrl(item.ggDealsUrl);
    const link=url?'<a class="inline-link" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">GG.deals ↗</a>':"—";
    return '<tr><td>'+escapeHtml(item.title||game.title)+'</td><td><span class="tag">OFFICIAL RETAIL</span></td>'+
      '<td><strong class="price-value">'+escapeHtml(formatMoney(item.currentRetailPrice,item.currency))+'</strong></td>'+
      '<td>'+escapeHtml(formatMoney(item.historicalRetailPrice,item.currency))+'</td><td>'+link+'</td></tr>';
  }).join("");
  const found=results.length;
  const market=priceRegionLabel(region);
  return '<section class="price-comparison"><div class="price-comparison-heading"><div><p class="eyebrow">GG.DEALS / '+escapeHtml(market.toUpperCase())+'</p><h2>Official-retail price comparison</h2><p>'+found+' of '+selected.length+' selected games returned price records. A missing result is not treated as a zero price.</p></div><div class="price-comparison-header-actions"><span class="tag">AGGREGATED RETAIL</span><button class="button subtle" type="button" data-action="export-price-comparison">Export CSV</button></div></div>'+
    '<div class="table-wrap"><table class="data-table"><thead><tr><th>Game</th><th>Availability</th><th>Current lowest retail</th><th>Historical retail low</th><th>Source</th></tr></thead><tbody>'+
    rows+'</tbody></table></div><p class="price-comparison-note">Prices represent GG.deals’ aggregated lowest official-retail offer for '+escapeHtml(market)+'. They do not identify separate Steam, GOG or Epic prices, and keyshop offers are excluded.</p></section>';
}

function exportPriceComparison() {
  const comparison=state.priceComparison;
  if (!comparison) return;
  const byGameId=new Map((comparison.response.data||[]).map(item=>[item.gameId,item]));
  const market=priceRegionLabel(comparison.region);
  const rows=[
    ["Game","Availability","Current lowest official retail","Historical official retail low","Currency","Market","Source"],
    ...comparison.selected.map(game=>{
      const item=byGameId.get(game.id);
      if (!item) return [game.title,"No price data","","","",market,""];
      return [
        item.title||game.title,"Official retail",
        item.currentRetailPrice??"",item.historicalRetailPrice??"",
        item.currency||"",market,safeGgDealsUrl(item.ggDealsUrl)||""
      ];
    })
  ];
  const csv=buildCsv(rows);
  if (!csv) return;
  const blob=new Blob([String.fromCharCode(0xFEFF),csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download="gia-price-comparison-"+comparison.region+"-"+new Date().toISOString().slice(0,10)+".csv";
  link.hidden=true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function compareSelectedPrices() {
  const selected=state.selectedPriceGames.slice(0,10);
  const target=document.getElementById("price-result");
  const button=document.getElementById("compare-selected-prices");
  if (!target || !selected.length) return;
  state.priceComparison=null;
  const requestId=requestGates.price.next();
  const requestedView=state.view;
  if (button) button.disabled=true;
  target.innerHTML='<div class="loading-state"><span class="loader"></span><p>Comparing official-retail prices for '+selected.length+' games…</p></div>';
  try {
    const params=buildPriceLookupParams(selected.map(game=>game.id),state.priceRegion);
    const response=await apiRequest("/api/desktop/prices?"+params.toString(),{signal:requestGates.price.signal(requestId)});
    if (!requestGates.price.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    state.priceComparison={selected,response,region:state.priceRegion};
    target.innerHTML=renderPriceComparison(selected,response,state.priceRegion);
  } catch(error) {
    if (!requestGates.price.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    const retry=Number(error?.retryAfterSeconds);
    const retryNote=Number.isFinite(retry)&&retry>0?" Retry after approximately "+retry+" seconds.":"";
    target.innerHTML='<div class="notice error">'+escapeHtml((error.message||"Price comparison failed.")+retryNote)+' <button class="button subtle" type="button" data-action="retry-price-comparison">Retry comparison</button></div>';
  } finally {
    if (button && state.view==="prices") updatePriceSelectionUi();
  }
}

function renderPager(pagination) {
  const safe=normalizePagination(pagination);
  if (!safe || safe.totalPages <= 1) return "";
  const first = safe.total === 0 ? 0 : (safe.page - 1) * safe.pageSize + 1;
  const last = Math.min(safe.page * safe.pageSize, safe.total);
  return '<div class="pager"><span>Showing ' + first + '–' + last + ' of ' + safe.total + '</span>' +
    '<div class="pager-actions"><button class="button subtle" type="button" data-page="' + (safe.page - 1) +
    '"' + (safe.page <= 1 ? ' disabled' : '') + '>Previous</button><span>Page ' + safe.page +
    ' of ' + safe.totalPages + '</span><button class="button subtle" type="button" data-page="' +
    (safe.page + 1) + '"' + (safe.page >= safe.totalPages ? ' disabled' : '') +
    '>Next</button></div></div>';
}

function directoryRows(kind,items) {
  if (!items.length) return emptyState("No published records found","The live API returned no records for this query. The database is intentionally not filled with generated or unverified entries.");
  let columns,rows;
  if (kind==="games") {
    columns=["Game","Development status","Platforms","Developers","First release"];
    rows=items.map(item=>'<tr><td><button class="record-open" type="button" data-profile-kind="games" data-profile-id="'+escapeHtml(item.slug||item.id)+'">'+escapeHtml(item.title)+'</button>'+(item.slug?'<span class="sub-cell">'+escapeHtml(item.slug)+'</span>': '')+
      '</td><td><span class="tag">'+escapeHtml(String(item.developmentStatus||"unknown").replaceAll("_"," "))+'</span></td><td>'+
      escapeHtml((item.platforms||[]).slice(0,4).join(", ")||"—")+'</td><td>'+
      escapeHtml((item.developers||[]).slice(0,2).map(person=>person.name).join(", ")||"—")+'</td><td>'+
      escapeHtml(item.firstReleaseDate||"—")+'</td></tr>').join("");
  } else {
    columns=["Organisation","Location","Type","Operating status","Roles"];
    const profileKind=kind==="developers"?"developers":"publishers";
    rows=items.map(item=>'<tr><td><button class="record-open" type="button" data-profile-kind="'+profileKind+'" data-profile-id="'+escapeHtml(item.slug||item.id)+'">'+escapeHtml(item.displayName)+'</button>'+(item.legalName?'<span class="sub-cell">'+escapeHtml(item.legalName)+'</span>':'')+
      '</td><td>'+escapeHtml([item.cityName,item.countryName].filter(Boolean).join(", ")||"—")+'</td><td>'+
      escapeHtml(item.unitType||"—")+'</td><td><span class="tag">'+escapeHtml(String(item.operatingStatus||"unknown").replaceAll("_"," "))+
      '</span></td><td>'+escapeHtml((item.roles||[]).join(", ")||"—")+'</td></tr>').join("");
  }
  return '<div class="table-wrap"><table class="data-table"><thead><tr>'+columns.map(c=>'<th>'+escapeHtml(c)+'</th>').join("")+
    '</tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function pricesView() {
  const regionOptions=PRICE_REGIONS.map(([code,label])=>'<option value="'+code+'"'+(state.priceRegion===code?" selected":"")+'>'+escapeHtml(label)+" ("+code.toUpperCase()+")</option>").join("");
  return heading("INDUSTRY INTELLIGENCE","Price intelligence","Compare the lowest available official-store price for catalogue games. Keyshop prices are excluded.")+
    '<div class="notice">The standard GG.deals API returns an aggregated lowest official-retail price, not separate Steam, GOG or Epic price rows. The client never requests or displays keyshop prices.</div>'+
    '<div class="toolbar" style="margin-top:16px"><form class="search-form" id="directory-search"><input class="input" name="q" value="'+
    escapeHtml(state.query)+'" maxlength="100" placeholder="Search games for a price check" aria-label="Search games for a price check"><button class="button" type="submit">Search</button></form><label class="price-region-label"><span>Market</span><select class="input" id="price-region">'+regionOptions+'</select></label></div>'+
    '<div class="price-selection-toolbar"><div><strong id="price-selection-count">0 of 10 games selected</strong><span>Select several games to compare official-retail prices in one request.</span></div><div class="price-selection-actions"><button class="button subtle" id="clear-price-selection" data-action="clear-price-selection" type="button" disabled>Clear selection</button><button class="button primary" id="compare-selected-prices" type="button" disabled>Compare selected prices</button></div></div>'+
    '<section class="panel" id="directory-panel"><div class="loading-state"><span class="loader"></span><p>Loading games</p></div></section>'+
    '<div id="profile-result" aria-live="polite"></div><div id="price-result" aria-live="polite"></div><div class="price-attribution"><span>Price data provided by GG.deals. Values are refreshed by the provider; check the linked source for the current offer.</span><a class="inline-link" href="https://gg.deals/" target="_blank" rel="noopener noreferrer">GG.deals — data source ↗</a></div>';
}


function formatSecValue(value,unit) {
  const number=Number(value);
  if (!Number.isFinite(number)) return "Not available";
  try {
    if (/^[A-Z]{3}$/.test(String(unit||""))) {
      return new Intl.NumberFormat("en-US",{style:"currency",currency:unit,maximumFractionDigits:0}).format(number);
    }
  } catch {}
  return new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(number)+" "+String(unit||"");
}

function renderSecFinancials(data) {
  if (!data || !data.company) return '<div class="notice">SEC returned no company data.</div>';
  const metrics=Array.isArray(data.metrics)?data.metrics:[];
  const rows=metrics.flatMap(metric=>(Array.isArray(metric.observations)?metric.observations:[]).map(item=>({
    label:metric.label,periodStart:item.periodStart,periodEnd:item.periodEnd,
    value:item.value,unit:item.unit,form:item.form,filedAt:item.filedAt,filingUrl:item.filingUrl
  })));
  const tableRows=rows.map(item=>{
    const filing=safeSecFilingUrl(item.filingUrl);
    const link=filing?'<a class="inline-link" href="'+escapeHtml(filing)+'" target="_blank" rel="noopener noreferrer">Open filing ↗</a>':'—';
    const period=item.periodStart?item.periodStart+" — "+item.periodEnd:item.periodEnd;
    return '<tr><td>'+escapeHtml(item.label)+'</td><td>'+escapeHtml(period)+'</td><td class="sec-value">'+escapeHtml(formatSecValue(item.value,item.unit))+'</td><td>'+escapeHtml(item.form)+'</td><td>'+escapeHtml(item.filedAt)+'</td><td>'+link+'</td></tr>';
  }).join("");
  const companyUrl=safeSecFilingUrl(data.company.url);
  const companyLink=companyUrl?'<a class="inline-link" href="'+escapeHtml(companyUrl)+'" target="_blank" rel="noopener noreferrer">SEC issuer page ↗</a>':"";
  return '<section class="sec-result-card"><div class="sec-result-heading"><div><p class="eyebrow">SEC EDGAR / ISSUER</p><h2>'+escapeHtml(data.company.name)+'</h2><p>'+escapeHtml(data.company.ticker)+' · CIK '+escapeHtml(data.company.cik)+'</p></div><span class="tag">RESEARCH PREVIEW</span></div>'+
    (rows.length?'<div class="table-wrap"><table class="data-table sec-data-table"><thead><tr><th>Metric</th><th>Fiscal period</th><th>Reported value</th><th>Form</th><th>Filed</th><th>Source</th></tr></thead><tbody>'+tableRows+'</tbody></table></div>':'<div class="notice">No supported annual US-GAAP facts were found for this issuer. This does not mean the company reported zero values.</div>')+
    '<div class="sec-result-footer">'+companyLink+'<span>Retrieved '+escapeHtml(new Date(data.observedAt).toLocaleString("en-GB"))+'</span></div></section>';
}

function secFinancialsView() {
  const existing=state.secResult?renderSecFinancials(state.secResult):state.secError?'<div class="notice error">'+escapeHtml(state.secError)+'</div>':"";
  return heading("INDUSTRY INTELLIGENCE","Financial data","Read annual public-company facts from SEC EDGAR filings. This research view does not publish records into the GIA catalogue.")+
    '<div class="notice">SEC data is available without an API key. The backend must declare a contact email in SEC_EDGAR_USER_AGENT. Values are annual US-GAAP facts only; check each filing for accounting context. Non-US-GAAP and private-company data are not included.</div>'+
    '<form class="search-form sec-lookup-form" id="sec-lookup-form"><input class="input" id="sec-ticker" name="ticker" value="'+escapeHtml(state.secTicker)+'" maxlength="10" autocomplete="off" autocapitalize="characters" placeholder="Company ticker (e.g. EA, MSFT, TTWO)" aria-label="SEC-listed company ticker" required><button class="button primary" type="submit">Load filing data</button></form>'+
    '<div id="sec-result" aria-live="polite">'+existing+'</div>'+
    '<div class="sec-attribution"><span>Financial facts supplied by the U.S. Securities and Exchange Commission (SEC) EDGAR. Figures retain their reported currency and fiscal period.</span><a class="inline-link" href="https://www.sec.gov/edgar" target="_blank" rel="noopener noreferrer">SEC EDGAR ↗</a></div>';
}

async function lookupSecFinancials(ticker) {
  const target=document.getElementById("sec-result");
  if (!target) return;
  let params;
  try { params=buildSecLookupParams(ticker); }
  catch(error) {
    state.secError=error.message||"Enter a valid ticker.";
    target.innerHTML='<div class="notice error">'+escapeHtml(state.secError)+'</div>';
    return;
  }
  state.secTicker=params.get("ticker")||"";
  state.secResult=null;
  state.secError=null;
  const requestId=requestGates.sec.next();
  const requestedView=state.view;
  target.innerHTML='<div class="loading-state"><span class="loader"></span><p>Retrieving annual SEC filing facts…</p></div>';
  try {
    const response=await apiRequest("/api/desktop/sec-financials?"+params.toString(),{signal:requestGates.sec.signal(requestId)});
    if (!requestGates.sec.isCurrent(requestId)||state.view!==requestedView||!target.isConnected) return;
    state.secResult=response.data||null;
    target.innerHTML=renderSecFinancials(state.secResult);
  } catch(error) {
    if (!requestGates.sec.isCurrent(requestId)||state.view!==requestedView||!target.isConnected) return;
    state.secError=error.message||"SEC financial data could not be loaded.";
    target.innerHTML='<div class="notice error">'+escapeHtml(state.secError)+' <button class="button subtle" type="button" data-action="retry-sec-lookup">Retry lookup</button></div>';
  }
}

function savedView() {
  const rows=state.savedRecords.map(record=>{
    const kindLabel=record.kind==="games"?"GAME":record.kind==="developers"?"DEVELOPER":"PUBLISHER";
    const savedAt=record.savedAt?new Date(record.savedAt).toLocaleDateString("en-GB"):"Date unavailable";
    const openButton=state.backendUrl
      ? '<button class="button subtle" type="button" data-profile-kind="'+escapeHtml(record.kind)+'" data-profile-id="'+escapeHtml(record.identifier)+'">Open profile</button>'
      : '<button class="button subtle" type="button" disabled title="Connect to the backend to open live profiles">Backend required</button>';
    return '<article class="saved-record"><div class="saved-record-copy"><span>'+kindLabel+'</span><strong>'+escapeHtml(record.label)+'</strong><small>Saved '+escapeHtml(savedAt)+'</small></div><div class="saved-record-actions">'+openButton+'<button class="button subtle" type="button" data-action="remove-saved-record" data-saved-kind="'+escapeHtml(record.kind)+'" data-saved-id="'+escapeHtml(record.identifier)+'">Remove</button></div></article>';
  }).join("");
  const content=rows
    ? '<section class="saved-record-list">'+rows+'</section>'
    : '<section class="panel">'+emptyState("No saved records yet","Save a game, developer or publisher from its profile. Your list stays on this device and is not sent to the backend.")+'</section>';
  const offlineNote=!state.backendUrl
    ? '<div class="notice">Saved records are available offline. Connect to the GIA backend in Connection settings to open their live profiles.</div>'
    : "";
  return heading("PERSONAL WORKSPACE","Saved records","A personal, device-local shortlist of games, developers and publishers")+
    '<div class="saved-record-summary"><strong>'+state.savedRecords.length+' saved '+(state.savedRecords.length===1?"record":"records")+'</strong><span>Stored locally on this device · not synchronized to the backend</span>'+
      (state.savedRecords.length
        ? '<button class="button subtle" type="button" data-action="export-saved-records">Export JSON for native app</button>'
        : '')+'</div>'+
    offlineNote+content+'<div id="profile-result" aria-live="polite"></div>';
}

function settingsItem(title,detail) {
  return '<div><strong>'+escapeHtml(title)+'</strong><span>'+escapeHtml(detail)+'</span></div>';
}
function diagnosticItem(title,status,detail) {
  const labels={
    connected:"Connected",configured:"Configured",not_configured:"Not configured",
    unavailable:"Unavailable",degraded:"Degraded",checking:"Checking",unknown:"Not checked"
  };
  const color=status==="connected"||status==="configured"?"online":
    status==="unavailable"||status==="degraded"?"offline":
    status==="not_configured"?"warning":"unknown";
  return '<div class="diagnostic-row"><div><strong>'+escapeHtml(title)+'</strong><small>'+escapeHtml(detail)+'</small></div><span class="diagnostic-state '+color+'">'+escapeHtml(labels[status]||"Unknown")+'</span></div>';
}
function settingsView() {
  const diagnostics=buildBackendDiagnostics(state.health);
  const apiStatus=state.healthChecking?"checking":
    state.connectionError?"unavailable":
    !state.backendUrl?"not_configured":
    state.health?diagnostics.apiStatus:"unknown";
  const apiDetail=(state.backendUrlDraft||state.backendUrl||"No backend address has been saved.")+
    (state.healthStatusCode?" · HTTP "+state.healthStatusCode:"");
  const databaseDetail=diagnostics.databaseStatus==="connected"
    ? [state.health?.database?.postgresVersion,state.health?.database?.postgisVersion].filter(Boolean).join(" · ")||"PostgreSQL and PostGIS are responding."
    : diagnostics.databaseStatus==="unavailable"
      ? "The backend responded but could not connect to PostgreSQL."
      : diagnostics.databaseStatus==="not_configured"
        ? "DATABASE_URL is not configured in the backend environment."
        : "Connect to the backend to retrieve database status.";
  const providerDetail=diagnostics.ggDealsStatus==="configured"
    ? "The server reports the GG.deals provider key is present. The key is not shared with this client."
    : diagnostics.ggDealsStatus==="not_configured"
      ? "GG_DEALS_API_KEY is missing from the backend environment."
      : "Provider status is unknown until the backend health endpoint responds.";
  const checkedAt=state.healthCheckedAt
    ? new Date(state.healthCheckedAt).toLocaleString()
    : "Never";
  const secEdgarStatus=state.health?.providers?.secEdgar?.configured===true?"configured":state.health?.providers?.secEdgar?.configured===false?"not_configured":"unknown";
  const secEdgarDetail=secEdgarStatus==="configured"
    ? "SEC EDGAR User-Agent is configured on the backend; the contact email is not shared with this client."
    : secEdgarStatus==="not_configured"
      ? "SEC_EDGAR_USER_AGENT is missing or does not include a valid contact email."
      : "SEC EDGAR readiness is unknown until the backend health endpoint responds.";
  const latency=state.healthLatencyMs===null?"Not measured":state.healthLatencyMs+" ms";
  return heading("SYSTEM","Connection settings","Connect this desktop client to your separately hosted GIA backend. The API address is stored locally on this device.")+
    '<div class="settings-layout"><section class="settings-card"><h2>Backend API</h2><p>Use the HTTPS base URL of the deployed GIA Next.js backend, for example <code>https://api.example.com</code>. For local development, use <code>http://localhost:3000</code>.</p>'+
    '<form id="settings-form"><label class="input-label" for="backend-url">API base URL</label><input class="input" id="backend-url" name="backendUrl" type="url" autocomplete="url" spellcheck="false" placeholder="https://api.example.com" value="'+escapeHtml(state.backendUrlDraft)+'">'+
    '<p class="field-help">Do not paste provider API keys, passwords or other secrets here. The GG.deals key belongs only in the backend hosting environment.</p>'+
    '<div class="settings-actions"><button class="button primary" type="submit"'+
      (state.healthChecking?" disabled":"")+'>'+"Save and connect"+'</button><button class="button subtle" type="button" data-action="test-connection"'+
      (state.healthChecking?" disabled":"")+'>'+
      (state.healthChecking?"Checking…":"Test connection")+
      '</button><button class="button subtle" type="button" data-action="disconnect">Disconnect</button></div></form><div id="settings-message" style="margin-top:14px"></div></section>'+
    '<section class="settings-card"><div class="diagnostics-heading"><div><h2>Backend diagnostics</h2><p>Independent checks for the API, database and price provider.</p></div><button class="button subtle" type="button" data-action="run-diagnostics"'+(state.healthChecking?" disabled":"")+'>'+(state.healthChecking?"Checking…":"Run diagnostics")+'</button></div>'+
      '<div class="diagnostics-list">'+
        diagnosticItem("GIA API",apiStatus,apiDetail)+
        diagnosticItem("PostgreSQL / PostGIS",diagnostics.databaseStatus,databaseDetail)+
        diagnosticItem("GG.deals provider",diagnostics.ggDealsStatus,providerDetail)+
         diagnosticItem("SEC EDGAR",secEdgarStatus,secEdgarDetail)+
      '</div><div class="diagnostics-meta"><div><span>Last checked</span><strong>'+escapeHtml(checkedAt)+'</strong></div><div><span>Response time</span><strong>'+escapeHtml(latency)+'</strong></div></div>'+
      (state.connectionError?'<div class="notice error diagnostics-error">'+escapeHtml(state.connectionError)+'</div>':'')+
    '</section><section class="settings-card requirements-card"><h2>Connection requirements</h2><div class="settings-list">'+
      settingsItem("Separate backend","The desktop product does not read the GitHub Pages snapshot or ship a private database.")+
      settingsItem("HTTPS and CORS","The backend must allow the Tauri desktop origins. Configure DESKTOP_ALLOWED_ORIGINS if your deployment uses a custom origin.")+
      settingsItem("Provider credentials","GG_DEALS_API_KEY must be configured on the server. It is never included in the desktop bundle or browser storage.")+
      settingsItem("SEC EDGAR","No API key is needed. The backend must set SEC_EDGAR_USER_AGENT with a monitored contact email.")+
      settingsItem("Public catalogue","The client reads only published records. Protected review and publishing actions remain server-side.")+
    '</div></section></div>';
}

function pageContent() {
  if (!state.backendUrl && !["settings","saved"].includes(state.view)) return overviewView();
  if (state.view==="overview") return overviewView();
  if (state.view==="saved") return savedView();
  if (["games","developers","publishers"].includes(state.view)) return directoryView(state.view);
  if (state.view==="prices") return pricesView();
  if (state.view==="financials") return secFinancialsView();
  if (state.view==="settings") return settingsView();
  return overviewView();
}
function render() {
  const names={overview:"Overview",games:"Games",developers:"Developers",publishers:"Publishers",saved:"Saved records",prices:"Price intelligence",financials:"Financial data",settings:"Connection settings"};
  document.getElementById("current-section").textContent=names[state.view]||"Overview";
  navButtons.forEach(button=>button.classList.toggle("active",button.dataset.view===state.view));
  main.innerHTML=pageContent();
  if (state.view==="settings") {
    const target=document.getElementById("settings-message");
    if (target && state.connectionError) target.innerHTML='<div class="notice error">'+escapeHtml(state.connectionError)+'</div>';
  }
  if (["games","developers","publishers"].includes(state.view)) loadDirectory(state.view);
  if (state.view==="prices") loadDirectory("prices");
}

async function checkConnection() {
  const requestId=requestGates.connection.next();
  const backendUrl=state.backendUrl;
  state.healthChecking=true;
  state.health=null;
  state.connectionError=null;
  state.healthLatencyMs=null;
  state.healthStatusCode=null;
  setConnectionStatus("warning","Checking backend","Requesting health status");
  const startedAt=performance.now();
  if (!backendUrl) {
    state.health=null;
    state.connectionError="No backend address has been saved.";
    state.healthCheckedAt=null;
    state.healthLatencyMs=null;
    state.healthChecking=false;
    setConnectionStatus("offline","Not connected","Configure API address");
    return false;
  }
  try {
    const health=await apiRequest("/api/desktop/health",{signal:requestGates.connection.signal(requestId)});
    if (!requestGates.connection.isCurrent(requestId) || state.backendUrl!==backendUrl) return false;
    state.health=health;
    state.connectionError=null;
    state.healthCheckedAt=new Date().toISOString();
    state.healthLatencyMs=Math.max(0,Math.round(performance.now()-startedAt));
    state.healthStatusCode=200;
    const diagnostics=buildBackendDiagnostics(health);
    const db=diagnostics.databaseStatus;
    setConnectionStatus(db==="connected"?"online":"warning",db==="connected"?"Connected":"API reachable",db||"Backend available");
    return true;
  } catch(error) {
    if (!requestGates.connection.isCurrent(requestId) || state.backendUrl!==backendUrl) return false;
    state.health=error?.payload?.application==="game-industry-atlas"?error.payload:null;
    state.healthStatusCode=Number(error?.status)||null;
    state.connectionError=error.message||"Connection failed.";
    state.healthCheckedAt=new Date().toISOString();
    state.healthLatencyMs=Math.max(0,Math.round(performance.now()-startedAt));
    const degraded=state.health?.status==="degraded";
    setConnectionStatus(degraded?"warning":"offline",degraded?"Backend degraded":"Connection failed",degraded?"Database unavailable":"Check backend settings");
    return false;
  } finally {
    if (requestGates.connection.isCurrent(requestId)) state.healthChecking=false;
  }
}



function markConnectionInputError(error) {
  requestGates.connection.invalidate();
  state.health=null;
  state.connectionError=error?.message||"Invalid backend address.";
  state.healthCheckedAt=null;
  state.healthLatencyMs=null;
  state.healthStatusCode=null;
  state.healthChecking=false;
  setConnectionStatus("offline","Connection failed","Check backend settings");
}

async function fetchCatalogue(kind,query,page=1,filters=state.filters,signal) {
  const params=buildCatalogueParams(kind,query,page,filters);
  return apiRequest("/api/desktop/catalogue?"+params.toString(),{signal});
}
async function loadOverviewData() {
  if (!state.backendUrl) return;
  const requestId=requestGates.overview.next();
  const backendUrl=state.backendUrl;
  const kinds=["games","developers","publishers"];
  const allRecords={status:"",country:"",platform:""};
  const [results,platformResponse]=await Promise.all([
    Promise.all(kinds.map(kind=>fetchCatalogue(kind,"",1,allRecords,requestGates.overview.signal(requestId)).catch(()=>null))),
    apiRequest("/api/desktop/platforms",{signal:requestGates.overview.signal(requestId)}).catch(()=>({data:[]}))
  ]);
  if (!requestGates.overview.isCurrent(requestId) || state.backendUrl!==backendUrl) return;
  for (let i=0;i<kinds.length;i++) if (results[i]) state[kinds[i]]=results[i];
  state.platforms=Array.isArray(platformResponse.data)?platformResponse.data:[];
}
async function loadDirectory(kind,page=state.page) {
  const panel=document.getElementById("directory-panel");
  if (!panel) return;
  const requestId=requestGates.directory.next();
  const requestedView=state.view;
  requestGates.profile.invalidate();
  requestGates.price.invalidate();
  if (!state.backendUrl) {
    panel.innerHTML=emptyState("Backend not connected","Open connection settings and enter your GIA backend address.");
    return;
  }
  panel.innerHTML='<div class="loading-state"><span class="loader"></span><p>Loading catalogue records</p></div>';
  const profileTarget=document.getElementById("profile-result");
  if (profileTarget) profileTarget.innerHTML="";
  document.querySelectorAll("[data-profile-id]").forEach(node=>node.classList.remove("selected"));
  try {
    const lookupKind=kind==="prices"?"games":kind;
    state.page=Math.max(1,Math.trunc(Number(page)||1));
    const data=await fetchCatalogue(lookupKind,state.query,state.page,undefined,requestGates.directory.signal(requestId));
    if (!requestGates.directory.isCurrent(requestId) || state.view!==requestedView || !panel.isConnected) return;
    state[lookupKind]=data;
    panel.innerHTML=directoryRows(lookupKind,data.data||[]);
    if (kind==="prices") {
      const result=document.getElementById("price-result");
      if (result) result.innerHTML="";
      panel.querySelectorAll("tbody tr").forEach((row,index)=>{
        const game=(data.data||[])[index];
        if (!game) return;
        const selected=state.selectedPriceGames.some(item=>item.id===game.id);
        const cell=document.createElement("td");
        cell.innerHTML='<div class="price-row-actions"><label class="price-select-label"><input type="checkbox" data-price-select data-price-gameid="'+escapeHtml(game.id)+'" data-price-title="'+escapeHtml(game.title)+'"'+(selected?" checked":"")+'><span>Select</span></label>'+
          '<button class="table-action" type="button" data-price-gameid="'+escapeHtml(game.id)+'" data-price-title="'+escapeHtml(game.title)+'">Check price</button></div>';
        row.appendChild(cell);
      });
      const head=panel.querySelector("thead tr");
      if (head) head.insertAdjacentHTML("beforeend","<th>Price actions</th>");
      updatePriceSelectionUi();
    }
    panel.insertAdjacentHTML("beforeend",renderPager(data.pagination));
  } catch(error) {
    if (!requestGates.directory.isCurrent(requestId) || state.view!==requestedView || !panel.isConnected) return;
    panel.innerHTML=emptyState("Catalogue unavailable",error.message||"The backend could not return catalogue data.",'<button class="button subtle" type="button" data-action="retry-directory">Retry request</button>');
  }
}


function evidenceLink(source) {
  if (!source) return "";
  const name=escapeHtml(source.sourceName||"Source");
  const url=safeExternalUrl(source.evidenceUrl);
  return url
    ? '<a class="profile-source" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">'+name+' ↗</a>'
    : '<span class="profile-source muted">'+name+'</span>';
}

function profileSection(title,content) {
  if (!content) return "";
  return '<section class="profile-section"><h3>'+escapeHtml(title)+'</h3>'+content+'</section>';
}

function profileTable(headers,rows) {
  if (!rows.length) return '<p class="profile-empty">No verified records are available.</p>';
  return '<div class="table-wrap profile-table-wrap"><table class="data-table"><thead><tr>'+
    headers.map(header=>'<th>'+escapeHtml(header)+'</th>').join("")+
    '</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
}


function savedProfileButton(kind,identifier,label) {
  const saved=state.savedRecords.some(record=>record.kind===kind&&record.identifier===identifier);
  return '<button class="button subtle saved-record-toggle'+(saved?" is-saved":"")+'" type="button" data-action="toggle-saved-record" data-profile-kind="'+escapeHtml(kind)+'" data-profile-id="'+escapeHtml(identifier)+'" data-profile-label="'+escapeHtml(label)+'" aria-pressed="'+(saved?"true":"false")+'">'+(saved?"Saved":"Save record")+'</button>';
}

function renderGameProfile(profile,identifier) {
  const website=safeExternalUrl(profile.officialWebsiteUrl);
  const genres=(profile.genres||[]).map(item=>'<span class="profile-chip">'+escapeHtml(item.name)+'</span>').join("");
  const aliases=(profile.aliases||[]).map(item=>'<div class="profile-list-item"><div><strong>'+escapeHtml(item.alias)+'</strong><small>'+
    escapeHtml([item.languageTag,item.aliasKind].filter(Boolean).join(" · ")||"Alternative title")+
    '</small></div>'+evidenceLink(item.source)+'</div>').join("");
  const credits=(profile.developersAndPublishers||[]).map(item=>'<tr><td>'+escapeHtml(item.organizationName)+
    '</td><td>'+escapeHtml(item.role.replaceAll("_"," "))+'</td><td>'+escapeHtml(item.validFrom||"—")+
    '</td><td>'+evidenceLink(item.source)+'</td></tr>');
  const releases=(profile.releases||[]).map(item=>'<tr><td>'+escapeHtml(item.platformName)+
    '</td><td>'+escapeHtml(item.countryName||"—")+'</td><td>'+escapeHtml(item.releaseDate||"—")+
    '</td><td>'+escapeHtml(item.editionName||"—")+'</td><td><span class="tag">'+escapeHtml(item.releaseStatus.replaceAll("_"," "))+
    '</span></td><td>'+evidenceLink(item.source)+'</td></tr>');
  const franchises=(profile.franchises||[]).map(item=>'<div class="profile-list-item"><div><strong>'+escapeHtml(item.franchiseName)+
    '</strong><small>'+escapeHtml([item.franchiseKind,item.relationKind,item.sequenceOrder===null?"":("Entry "+item.sequenceOrder)].filter(Boolean).join(" · "))+
    '</small></div>'+evidenceLink(item.source)+'</div>').join("");
  const lineage=(profile.lineage||[]).map(item=>'<div class="profile-list-item"><div><strong>'+escapeHtml(item.relatedGameTitle)+
    '</strong><small>'+escapeHtml(item.direction+" · "+item.relationKind.replaceAll("_"," "))+
    '</small></div>'+evidenceLink(item.source)+'</div>').join("");
  return '<section class="profile-panel"><div class="profile-header"><div><p class="eyebrow">VERIFIED GAME PROFILE</p><h2>'+
    escapeHtml(profile.title)+'</h2><p>'+escapeHtml([profile.gameType.replaceAll("_"," "),profile.developmentStatus.replaceAll("_"," "),profile.slug].filter(Boolean).join(" · "))+
    '</p></div><div class="profile-header-actions">'+(website?'<a class="button subtle" href="'+escapeHtml(website)+'" target="_blank" rel="noopener noreferrer">Official website ↗</a>':'')+
    '<button class="icon-button" type="button" data-action="close-profile" aria-label="Close profile">×</button>'+savedProfileButton("games",identifier,profile.title)+'</div></div>'+
    '<div class="profile-body">'+
      (profile.description?'<p class="profile-description">'+escapeHtml(profile.description)+'</p>':'<p class="profile-empty">No approved public description is available.</p>')+
      '<div class="profile-facts">'+
        '<div><span>First announced</span><strong>'+escapeHtml(profile.firstAnnouncedOn||"Not verified")+'</strong></div>'+
        '<div><span>Identity verified</span><strong>'+escapeHtml(profile.identityVerifiedAt?new Date(profile.identityVerifiedAt).toLocaleDateString():"Not verified")+'</strong></div>'+
        '<div><span>Game type</span><strong>'+escapeHtml(profile.gameType.replaceAll("_"," "))+'</strong></div>'+
      '</div>'+
      profileSection("Genres",genres?'<div class="profile-chips">'+genres+'</div>':"")+
      profileSection("Development and publishing credits",profileTable(["Organisation","Role","From","Evidence"],credits))+
      profileSection("Release history",profileTable(["Platform","Country","Release date","Edition","Status","Evidence"],releases))+
      profileSection("Franchises",franchises)+
      profileSection("Related games",lineage)+
      profileSection("Alternative titles",aliases)+
    '</div></section>';
}

function renderOrganizationProfile(profile,kind,identifier) {
  const website=safeExternalUrl(profile.websiteUrl);
  const locations=(profile.locations||[]).map(item=>'<div class="profile-list-item"><div><strong>'+
    escapeHtml([item.cityName,item.countryName].filter(Boolean).join(", ")||item.locationKind.replaceAll("_"," "))+
    '</strong><small>'+escapeHtml(item.locationKind.replaceAll("_"," ")+" · "+item.coordinatePrecision.replaceAll("_"," "))+
    '</small></div>'+evidenceLink(item.source)+'</div>').join("");
  const credits=(profile.gameCredits||[]).map(item=>'<tr><td>'+escapeHtml(item.gameTitle)+
    '</td><td>'+escapeHtml(item.role.replaceAll("_"," "))+'</td><td>'+escapeHtml(item.validFrom||"—")+
    '</td><td>'+escapeHtml(item.validUntil||"—")+'</td><td>'+evidenceLink(item.source)+'</td></tr>');
  const relationships=(profile.relationships||[]).map(item=>'<div class="profile-list-item"><div><strong>'+
    escapeHtml(item.organizationName)+'</strong><small>'+escapeHtml(item.direction+" · "+item.relationshipType.replaceAll("_"," "))+
    '</small></div>'+evidenceLink(item.source)+'</div>').join("");
  return '<section class="profile-panel"><div class="profile-header"><div><p class="eyebrow">'+
    (kind==="developers"?"DEVELOPER PROFILE":"PUBLISHER PROFILE")+'</p><h2>'+escapeHtml(profile.displayName)+'</h2><p>'+
    escapeHtml([profile.unitType.replaceAll("_"," "),profile.operatingStatus.replaceAll("_"," "),profile.slug].filter(Boolean).join(" · "))+
    '</p></div><div class="profile-header-actions">'+(website?'<a class="button subtle" href="'+escapeHtml(website)+'" target="_blank" rel="noopener noreferrer">Official website ↗</a>':'')+
    '<button class="icon-button" type="button" data-action="close-profile" aria-label="Close profile">×</button>'+savedProfileButton(kind,identifier,profile.displayName)+'</div></div>'+
    '<div class="profile-body">'+
      (profile.description?'<p class="profile-description">'+escapeHtml(profile.description)+'</p>':'<p class="profile-empty">No approved public description is available.</p>')+
      '<div class="profile-facts">'+
        '<div><span>Founded</span><strong>'+escapeHtml(profile.foundedOn||"Not verified")+'</strong></div>'+
        '<div><span>Legal entity</span><strong>'+escapeHtml(profile.legalName||"Not linked")+'</strong></div>'+
        '<div><span>Jurisdiction</span><strong>'+escapeHtml(profile.jurisdictionCountry||"Not verified")+'</strong></div>'+
        '<div><span>Roles</span><strong>'+escapeHtml((profile.roles||[]).join(", ")||"Not specified")+'</strong></div>'+
      '</div>'+
      profileSection("Public locations",locations)+
      profileSection("Game credits",profileTable(["Game","Role","From","Until","Evidence"],credits))+
      profileSection("Company relationships",relationships)+
      '<p class="profile-verification">Last verified: '+escapeHtml(profile.lastVerifiedAt?new Date(profile.lastVerifiedAt).toLocaleDateString():"Not available")+'</p>'+
    '</div></section>';
}

async function showProfile(kind,identifier,button) {
  const target=document.getElementById("profile-result");
  if (!target || !identifier) return;
  const requestId=requestGates.profile.next();
  const requestedView=state.view;
  document.querySelectorAll("[data-profile-id]").forEach(node=>node.classList.remove("selected"));
  if (button) button.classList.add("selected");
  target.innerHTML='<div class="profile-loading"><span class="loader"></span><span>Loading verified profile…</span></div>';
  target.scrollIntoView({behavior:"smooth",block:"nearest"});
  try {
    const params=new URLSearchParams({kind,id:identifier});
    const response=await apiRequest("/api/desktop/profile?"+params.toString(),{signal:requestGates.profile.signal(requestId)});
    if (!requestGates.profile.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    const profile=response.data;
    if (!profile) {
      target.innerHTML='<div class="notice">No public profile is available for this record.</div>';
      return;
    }
    target.innerHTML=kind==="games"?renderGameProfile(profile,identifier):renderOrganizationProfile(profile,kind,identifier);
  } catch(error) {
    if (!requestGates.profile.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    target.innerHTML='<div class="notice error">'+escapeHtml(error.message||"The profile could not be loaded.")+' <button class="button subtle" type="button" data-profile-kind="'+escapeHtml(kind)+'" data-profile-id="'+escapeHtml(identifier)+'">Retry profile</button></div>';
  }
}

async function showPrice(gameId,title,button) {
  const target=document.getElementById("price-result");
  if (!target) return;
  state.priceComparison=null;
  const requestId=requestGates.price.next();
  const requestedView=state.view;
  if (button) button.disabled=true;
  target.innerHTML='<div class="loading-state"><span class="loader"></span><p>Checking official-store data for '+escapeHtml(title)+'</p></div>';
  try {
    const params=buildPriceLookupParams([gameId],state.priceRegion);
    const response=await apiRequest("/api/desktop/prices?"+params.toString(),{signal:requestGates.price.signal(requestId)});
    if (!requestGates.price.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    const item=response.data?.[0];
    if (!item) {
      target.innerHTML='<div class="notice" style="margin-top:15px">No price record is available for this catalogue entry. A verified <code>steam.app</code> identifier may not yet be linked, or GG.deals may not have a matching record. No keyshop price is shown.</div>';
      return;
    }
    const url=safeGgDealsUrl(item.ggDealsUrl);
    const link=url?'<a class="inline-link" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">Open GG.deals game page ↗</a>':"";
    target.innerHTML='<section class="price-detail"><div class="price-detail-header"><strong>'+escapeHtml(item.title||title)+'</strong><span class="tag">OFFICIAL RETAIL</span></div>'+
      '<div class="price-detail-grid"><div><span>Lowest official-store price</span><strong>'+escapeHtml(formatMoney(item.currentRetailPrice,item.currency))+'</strong></div>'+
      '<div><span>Historical retail low</span><strong>'+escapeHtml(formatMoney(item.historicalRetailPrice,item.currency))+'</strong></div>'+
      '<div><span>Market</span><strong>'+escapeHtml(priceRegionLabel(state.priceRegion))+'</strong></div></div>'+
      '<div class="price-detail-note">'+link+' · Price data from GG.deals. Store-level breakdown is not included in the standard API response.</div></section>';
  } catch(error) {
    if (!requestGates.price.isCurrent(requestId) || state.view!==requestedView || !target.isConnected) return;
    target.innerHTML='<div class="notice error" style="margin-top:15px">'+escapeHtml(error.message||"Price lookup failed.")+' <button class="button subtle" type="button" data-price-gameid="'+escapeHtml(gameId)+'" data-price-title="'+escapeHtml(title)+'">Retry price check</button></div>';
  } finally { if (button) button.disabled=false; }
}

function setView(view) {
  if (!["overview","games","developers","publishers","saved","prices","financials","settings"].includes(view)) return;
  state.selectedPriceGames=[];
  state.priceComparison=null;
  requestGates.overview.invalidate();
  requestGates.directory.invalidate();
  requestGates.profile.invalidate();
  requestGates.price.invalidate();
  requestGates.sec.invalidate();
  state.view=view; state.query=""; state.page=1; state.filters={status:"",country:"",platform:""};
  render(); main.focus({preventScroll:true});
}
async function connectFromSettings() {
  try {
    const enteredUrl=document.getElementById("backend-url")?.value??"";
    state.backendUrlDraft=enteredUrl;
    const nextBackendUrl=normalizeBackendUrl(enteredUrl);
    changeBackendUrl(nextBackendUrl);
    localStorage.setItem(STORAGE_KEY,state.backendUrl);
    const requestedUrl=state.backendUrl;
    const pending=checkConnection();
    render();
    const ok=await pending;
    if (ok && state.view==="settings" && state.backendUrl===requestedUrl) {
      await loadOverviewData();
      if (state.view==="settings" && state.backendUrl===requestedUrl) state.view="overview";
    }
    render();
  } catch(error) {
    markConnectionInputError(error);
    render();
  }
}

document.addEventListener("click",async event=>{
  const viewButton=event.target.closest("[data-view]");
  if (viewButton) { event.preventDefault(); setView(viewButton.dataset.view); return; }
  const pageButton=event.target.closest("[data-page]");
  if (pageButton && !pageButton.disabled) {
    const nextPage=Number(pageButton.dataset.page);
    if (Number.isSafeInteger(nextPage) && nextPage>=1) {
      loadDirectory(state.view==="prices"?"prices":state.view,nextPage);
    }
    return;
  }
  const saveAction=event.target.closest('[data-action="toggle-saved-record"]');
  if (saveAction) {
    const saved=updateSavedRecord({kind:saveAction.dataset.profileKind,identifier:saveAction.dataset.profileId,label:saveAction.dataset.profileLabel});
    if (saved===null) { showSavedStorageError(); return; }
    if (state.view==="saved") { render(); return; }
    saveAction.textContent=saved?"Saved":"Save record";
    saveAction.setAttribute("aria-pressed",saved?"true":"false");
    saveAction.classList.toggle("is-saved",saved);
    return;
  }
  const profileButton=event.target.closest("[data-profile-id]");
  if (profileButton) {
    showProfile(profileButton.dataset.profileKind,profileButton.dataset.profileId,profileButton);
    return;
  }
  const action=event.target.closest("[data-action]");
  if (action && action.dataset.action==="remove-saved-record") {
    const record=state.savedRecords.find(item=>item.kind===action.dataset.savedKind&&item.identifier===action.dataset.savedId);
    if (!record) return;
    const saved=updateSavedRecord(record);
    if (saved===null) { showSavedStorageError(); return; }
    render();
    return;
  }
  if (action && action.dataset.action==="export-saved-records") {
    exportSavedRecords();
    return;
  }
  if (action && action.dataset.action==="close-profile") {
    requestGates.profile.invalidate();
    const target=document.getElementById("profile-result");
    if (target) target.innerHTML="";
    document.querySelectorAll("[data-profile-id]").forEach(node=>node.classList.remove("selected"));
    return;
  }
  if (action) {
    if (action.dataset.action==="settings") setView("settings");
    if (action.dataset.action==="retry-directory") loadDirectory(state.view==="prices"?"prices":state.view, state.page);
    if (action.dataset.action==="retry-price-comparison") compareSelectedPrices();
    if (action.dataset.action==="retry-sec-lookup") lookupSecFinancials(state.secTicker);
    if (action.dataset.action==="export-price-comparison") exportPriceComparison();
    if (action.dataset.action==="clear-price-selection") {
      state.selectedPriceGames=[];
      state.priceComparison=null;
      requestGates.price.invalidate();
      const result=document.getElementById("price-result");
      if (result) result.innerHTML="";
      document.querySelectorAll("[data-price-select]").forEach(input=>{input.checked=false;input.disabled=false;});
      updatePriceSelectionUi();
    }
    if (action.dataset.action==="reset-filters") {
      state.query="";
      state.page=1;
      state.filters={status:"",country:"",platform:""};
      render();
    }
    if (action.dataset.action==="disconnect") {
      changeBackendUrl("");
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      setConnectionStatus("offline","Not connected","Configure API address");
      setView("overview");
    }
    if (action.dataset.action==="run-diagnostics") {
      try {
        const enteredUrl=document.getElementById("backend-url")?.value??"";
        state.backendUrlDraft=enteredUrl;
        const nextBackendUrl=normalizeBackendUrl(enteredUrl);
        changeBackendUrl(nextBackendUrl);
        const pending=checkConnection();
        render();
        await pending;
      } catch(error) {
        markConnectionInputError(error);
      }
      render();
    }
    if (action.dataset.action==="test-connection") {
      try {
        const enteredUrl=document.getElementById("backend-url")?.value??"";
        state.backendUrlDraft=enteredUrl;
        const nextBackendUrl=normalizeBackendUrl(enteredUrl);
        changeBackendUrl(nextBackendUrl);
        const pending=checkConnection();
        render();
        const ok=await pending;
        render();
        const target=document.getElementById("settings-message");
        if (target) target.innerHTML=ok
          ? '<div class="notice success">Backend responded successfully. Save the address to keep this connection.</div>'
          : '<div class="notice error">'+escapeHtml(state.connectionError||"Connection failed.")+'</div>';
      } catch(error) {
        markConnectionInputError(error);
        render();
        const target=document.getElementById("settings-message");
        if (target) target.innerHTML='<div class="notice error">'+escapeHtml(error.message||"Invalid backend address.")+'</div>';
      }
    }
  }
  if (event.target.closest("#compare-selected-prices")) compareSelectedPrices();
  const priceButton=event.target.closest("[data-price-gameid]");
  if (priceButton && priceButton.tagName!=="INPUT") showPrice(priceButton.dataset.priceGameid,priceButton.dataset.priceTitle,priceButton);
});

document.addEventListener("input",event=>{
  if (event.target.id==="backend-url") state.backendUrlDraft=event.target.value;
  if (event.target.id==="sec-ticker") state.secTicker=event.target.value;
});

document.addEventListener("change",event=>{
  const regionSelect=event.target.closest("#price-region");
  if (regionSelect) {
    if (PRICE_REGIONS.some(([code])=>code===regionSelect.value)) {
      state.priceRegion=regionSelect.value;
      state.priceComparison=null;
      requestGates.price.invalidate();
      const result=document.getElementById("price-result");
      if (result) result.innerHTML="";
    } else {
      regionSelect.value=state.priceRegion;
    }
    return;
  }
  const checkbox=event.target.closest("[data-price-select]");
  if (!checkbox) return;
  const game={id:checkbox.dataset.priceGameid,title:checkbox.dataset.priceTitle||"Untitled game"};
  const existing=state.selectedPriceGames.findIndex(item=>item.id===game.id);
  if (checkbox.checked && existing<0) {
    if (state.selectedPriceGames.length>=10) {
      checkbox.checked=false;
      updatePriceSelectionUi();
      return;
    }
    state.selectedPriceGames.push(game);
  } else if (!checkbox.checked && existing>=0) {
    state.selectedPriceGames.splice(existing,1);
  }
  state.priceComparison=null;
  requestGates.price.invalidate();
  const result=document.getElementById("price-result");
  if (result) result.innerHTML="";
  updatePriceSelectionUi();
});

document.addEventListener("submit",event=>{
  if (event.target.id==="sec-lookup-form") {
    event.preventDefault();
    const formData=new FormData(event.target);
    lookupSecFinancials(String(formData.get("ticker")||""));
  }
  if (event.target.id==="settings-form") { event.preventDefault(); connectFromSettings(); }
  if (event.target.id==="directory-search") {
    event.preventDefault();
    const formData=new FormData(event.target);
    state.query=String(formData.get("q")||"").trim();
    if (state.view==="prices") {
      state.selectedPriceGames=[];
      state.priceComparison=null;
      const result=document.getElementById("price-result");
      if (result) result.innerHTML="";
    }
    state.filters={
      status:String(formData.get("status")||""),
      country:String(formData.get("country")||"").trim().toUpperCase(),
      platform:String(formData.get("platform")||"").trim()
    };
    state.page=1;
    loadDirectory(state.view==="prices"?"prices":state.view,1);
  }
});
document.getElementById("refresh-button").addEventListener("click",async()=>{
  const ok=await checkConnection();
  if (ok) await loadOverviewData();
  render();
});
document.getElementById("today-label").textContent=new Intl.DateTimeFormat("en-GB",{dateStyle:"medium"}).format(new Date());

if (state.backendUrl) {
  const ok=await checkConnection();
  if (ok) await loadOverviewData();
}
render();
