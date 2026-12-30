import test from "node:test";
import assert from "node:assert/strict";
import {buildBackendDiagnostics,buildCatalogueParams,buildCsv,buildPriceLookupParams,createRequestGate,escapeHtml,formatMoney,normalizeBackendUrl,safeExternalUrl,safeGgDealsUrl} from "../ui/core.js";

test("normalizes secure backend URLs and removes trailing slashes",()=>{
  assert.equal(normalizeBackendUrl(" https://api.example.com/ "),"https://api.example.com");
});
test("allows HTTP only for local development hosts",()=>{
  assert.equal(normalizeBackendUrl("http://localhost:3000/"),"http://localhost:3000");
  assert.throws(()=>normalizeBackendUrl("http://api.example.com"),/Use HTTPS/);
});
test("rejects backend credentials and query strings",()=>{
  assert.throws(()=>normalizeBackendUrl("https://user:pass@example.com"),/must not contain credentials/);
  assert.throws(()=>normalizeBackendUrl("https://example.com?token=abc"),/must not contain credentials/);
});
test("escapes untrusted text before inserting it into the interface",()=>{
  assert.equal(escapeHtml("<script>\"x\"</script>"),"&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
});
test("formats provider prices using the supplied currency",()=>{
  assert.match(formatMoney("49.99","PLN"),/49,99/);
  assert.equal(formatMoney(null,"PLN"),"Not available");
});
test("accepts only HTTPS links hosted by GG.deals",()=>{
  assert.equal(safeGgDealsUrl("https://gg.deals/game/example/"),"https://gg.deals/game/example/");
  assert.equal(safeGgDealsUrl("https://example.com/game/"),null);
  assert.equal(safeGgDealsUrl("http://gg.deals/game/example/"),null);
});

test("accepts HTTPS evidence links and rejects unsafe external URLs",()=>{
  assert.equal(safeExternalUrl("https://example.com/source"),"https://example.com/source");
  assert.equal(safeExternalUrl("javascript:alert(1)"),null);
  assert.equal(safeExternalUrl("http://example.com/source"),null);
  assert.equal(safeExternalUrl("https://user:pass@example.com"),null);
});

test("builds safe catalogue queries with supported game and country filters",()=>{
  const params=buildCatalogueParams("games","  Witcher  ",2,{status:"released",country:"pl",platform:"pc"});
  assert.equal(params.get("q"),"Witcher");
  assert.equal(params.get("page"),"2");
  assert.equal(params.get("status"),"released");
  assert.equal(params.get("country"),"PL");
  assert.equal(params.get("platform"),"pc");
});
test("does not apply game-only filters to organisation directories",()=>{
  const params=buildCatalogueParams("developers","CD Projekt",1,{status:"released",platform:"pc",country:"pl"});
  assert.equal(params.get("status"),null);
  assert.equal(params.get("platform"),null);
  assert.equal(params.get("country"),"PL");
});
test("ignores invalid country, status and platform query values",()=>{
  const params=buildCatalogueParams("games","",1,{country:"POL",status:"delete_all",platform:"not a key"});
  assert.equal(params.get("country"),null);
  assert.equal(params.get("status"),null);
  assert.equal(params.get("platform"),null);
});

test("latest request gate prevents stale responses from replacing newer results",()=>{
  const gate=createRequestGate();
  const first=gate.next();
  const second=gate.next();
  assert.equal(gate.isCurrent(first),false);
  assert.equal(gate.isCurrent(second),true);
  gate.invalidate();
  assert.equal(gate.isCurrent(second),false);
});

test("builds a deduplicated batch price lookup for up to ten catalogue games",()=>{
  const ids=[
    "123e4567-e89b-42d3-a456-426614174000",
    "123e4567-e89b-42d3-a456-426614174001",
    "123e4567-e89b-42d3-a456-426614174000"
  ];
  const params=buildPriceLookupParams(ids,"PL");
  assert.equal(params.get("gameIds"),"123e4567-e89b-42d3-a456-426614174000,123e4567-e89b-42d3-a456-426614174001");
  assert.equal(params.get("region"),"pl");
  assert.equal(buildPriceLookupParams([ids[0]],"DE").get("region"),"de");
});
test("rejects empty, invalid or over-limit batch price lookups",()=>{
  assert.throws(()=>buildPriceLookupParams([]),/between 1 and 10/);
  assert.throws(()=>buildPriceLookupParams(["not-a-uuid"]),/between 1 and 10/);
  const ids=Array.from({length:11},(_,i)=>"123e4567-e89b-42d3-a456-"+String(426614174000+i));
  assert.throws(()=>buildPriceLookupParams(ids),/between 1 and 10/);
});
test("rejects unsupported price regions",()=>{
  assert.throws(()=>buildPriceLookupParams(["123e4567-e89b-42d3-a456-426614174000"],"xx"),/region is not supported/);
});

test("exports CSV with quoted cells, escaped quotes and CRLF rows",()=>{
  const csv=buildCsv([["Game","Source"],['A "quoted" title',"https://example.com/a,b"]]);
  assert.equal(csv,'"Game","Source"\r\n"A ""quoted"" title","https://example.com/a,b"');
});
test("neutralizes spreadsheet formula prefixes in CSV text cells",()=>{
  const csv=buildCsv([["=1+1","+SUM(A1:A2)","-10","@command"]]);
  assert.equal(csv,'"\'=1+1","\'+SUM(A1:A2)","\'-10","\'@command"');
});
test("returns an empty CSV for an empty export and rejects malformed rows",()=>{
  assert.equal(buildCsv([]),"");
  assert.throws(()=>buildCsv([null]),/rows must be arrays/);
});

test("neutralizes formula prefixes after a byte-order mark",()=>{
  const value=String.fromCharCode(0xFEFF)+"=1+1";
  assert.equal(buildCsv([[value]]),'"'+ "'"+value +'"');
});

test("classifies a healthy API, connected database and configured price provider",()=>{
  assert.deepEqual(buildBackendDiagnostics({
    status:"ok",
    database:{status:"connected",postgresVersion:"18",postgisVersion:"3.7"},
    providers:{ggDeals:{configured:true}}
  }),{
    apiStatus:"connected",
    databaseStatus:"connected",
    ggDealsStatus:"configured"
  });
});
test("distinguishes a reachable API from missing database and provider configuration",()=>{
  assert.deepEqual(buildBackendDiagnostics({
    status:"ok",
    database:{status:"not_configured"},
    providers:{ggDeals:{configured:false}}
  }),{
    apiStatus:"connected",
    databaseStatus:"not_configured",
    ggDealsStatus:"not_configured"
  });
});
test("returns unknown diagnostic states when health data is unavailable",()=>{
  assert.deepEqual(buildBackendDiagnostics(null),{
    apiStatus:"unknown",
    databaseStatus:"unknown",
    ggDealsStatus:"unknown"
  });
  assert.deepEqual(buildBackendDiagnostics({
    status:"degraded",
    database:{status:"unavailable"},
    providers:{ggDeals:{configured:true}}
  }),{
    apiStatus:"degraded",
    databaseStatus:"unavailable",
    ggDealsStatus:"configured"
  });
});
