import test from "node:test";
import assert from "node:assert/strict";
import {buildBackendDiagnostics,buildCatalogueParams,buildCsv,buildPriceLookupParams,createRequestGate,createRequestGateGroup,escapeHtml,formatMoney,normalizeBackendUrl,normalizePagination,normalizeSavedRecords,buildSavedRecordsExport,readBoundedJson,safeExternalUrl,safeGgDealsUrl,safeSecFilingUrl,buildSecLookupParams,normalizeSecTicker,toggleSavedRecord} from "../ui/core.js";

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


test("normalizes saved records, removes invalid entries and deduplicates by type and identifier",()=>{
  const records=normalizeSavedRecords([
    {kind:"games",identifier:"witcher-3",label:"The Witcher 3",savedAt:"2026-12-30T10:00:00.000Z"},
    {kind:"games",identifier:"witcher-3",label:"Duplicate"},
    {kind:"developers",identifier:"cd-projekt",label:"CD Projekt"},
    {kind:"unknown",identifier:"ignored",label:"Ignored"},
    {kind:"publishers",identifier:"",label:"Missing identifier"},null
  ]);
  assert.equal(records.length,2);
  assert.deepEqual(records.map(item=>item.kind),["games","developers"]);
  assert.equal(records[0].label,"The Witcher 3");
  assert.equal(records[0].savedAt,"2026-12-30T10:00:00.000Z");
  assert.equal(records[1].savedAt,null);
});

test("saved records reject control characters and oversized identifiers",()=>{
  assert.deepEqual(normalizeSavedRecords([{kind:"games",identifier:"bad"+String.fromCharCode(10)+"identifier"},{kind:"games",identifier:"x".repeat(201)}]),[]);
});

test("exports normalized legacy saved records for the native Rust importer",()=>{
  const exported=buildSavedRecordsExport([
    {kind:"games",identifier:" game-001 ",label:" Example Game ",savedAt:"2026-12-31T12:00:00.000Z"},
    {kind:"developers",identifier:"studio-001",label:"Studio",savedAt:null},
    {kind:"unsupported",identifier:"ignored",label:"Ignored"}
  ]);
  assert.deepEqual(JSON.parse(exported),[
    {kind:"games",identifier:"game-001",label:"Example Game",savedAt:"2026-12-31T12:00:00.000Z"},
    {kind:"developers",identifier:"studio-001",label:"Studio",savedAt:null}
  ]);
});

test("toggleSavedRecord adds and removes a record without changing other saved entries",()=>{
  const existing=[{kind:"games",identifier:"witcher-3",label:"The Witcher 3"}];
  const added=toggleSavedRecord(existing,{kind:"developers",identifier:"cd-projekt",label:"CD Projekt"});
  assert.equal(added.saved,true);
  assert.equal(added.changed,true);
  assert.equal(added.records.length,2);
  const removed=toggleSavedRecord(added.records,{kind:"games",identifier:"witcher-3",label:"The Witcher 3"});
  assert.equal(removed.saved,false);
  assert.equal(removed.changed,true);
  assert.deepEqual(removed.records,[{kind:"developers",identifier:"cd-projekt",label:"CD Projekt",savedAt:null}]);
});

test("toggleSavedRecord rejects unsupported record kinds without mutating state",()=>{
  const existing=[{kind:"games",identifier:"witcher-3",label:"The Witcher 3"}];
  const result=toggleSavedRecord(existing,{kind:"settings",identifier:"backend"});
  assert.equal(result.changed,false);
  assert.deepEqual(result.records,normalizeSavedRecords(existing));
});


test("saved record storage is bounded to 500 records",()=>{
  const records=Array.from({length:500},(_,index)=>({kind:"games",identifier:"game-"+index,label:"Game "+index}));
  assert.equal(normalizeSavedRecords(records).length,500);
  const result=toggleSavedRecord(records,{kind:"publishers",identifier:"new-publisher",label:"New Publisher"});
  assert.equal(result.changed,false);
  assert.equal(result.records.length,500);
});


test("normalizes long labels and invalid saved timestamps safely",()=>{
  const [record]=normalizeSavedRecords([{
    kind:"games",
    identifier:"game-with-long-name",
    label:"x".repeat(250),
    savedAt:"not-a-date"
  }]);
  assert.equal(record.label.length,200);
  assert.equal(record.savedAt,null);
});

test("can remove a saved record when the local list is at its maximum size",()=>{
  const records=Array.from({length:500},(_,index)=>({
    kind:"games",identifier:"game-"+index,label:"Game "+index
  }));
  const result=toggleSavedRecord(records,{kind:"games",identifier:"game-250",label:"Game 250"});
  assert.equal(result.changed,true);
  assert.equal(result.saved,false);
  assert.equal(result.records.length,499);
  assert.equal(result.records.some(item=>item.identifier==="game-250"),false);
});


test("normalizes pagination using bounded integer values",()=>{
  assert.deepEqual(normalizePagination({page:2,pageSize:25,total:51}),{
    page:2,pageSize:25,total:51,totalPages:3
  });
  assert.deepEqual(normalizePagination({page:20,pageSize:25,total:51}),{
    page:3,pageSize:25,total:51,totalPages:3
  });
});

test("rejects malformed pagination values instead of reflecting them into HTML",()=>{
  assert.deepEqual(normalizePagination({
    page:'1" onclick="alert(1)',
    pageSize:"<script>",
    total:"<img src=x>",
    totalPages:"999999999999999999999999"
  }),{
    page:1,pageSize:25,total:0,totalPages:0
  });
  assert.equal(normalizePagination(null),null);
  assert.equal(normalizePagination([]),null);
});

test("pagination bounds reject negative and excessive counts",()=>{
  assert.deepEqual(normalizePagination({page:-4,pageSize:50000,total:-10}),{
    page:1,pageSize:50,total:0,totalPages:0
  });
  assert.equal(normalizePagination({page:1,pageSize:25,total:9_000_000_000}).total,1_000_000_000);
});


test("rejects GG.deals URLs that contain user information",()=>{
  assert.equal(safeGgDealsUrl("https://user:password@gg.deals/game/example/"),null);
  assert.equal(safeGgDealsUrl("https://attacker@www.gg.deals/game/example/"),null);
});

test("normalizes control characters and repeated whitespace in saved labels",()=>{
  const [record]=normalizeSavedRecords([{
    kind:"games",
    identifier:"game-1",
    label:"  A\n\t Game\u0000 Title  "
  }]);
  assert.equal(record.label,"A Game Title");
});


test("pagination follows the desktop API maximum page and page-size limits",()=>{
  assert.deepEqual(normalizePagination({
    page:50000,pageSize:25,total:1_000_000
  }),{
    page:10000,pageSize:25,total:1_000_000,totalPages:10000
  });
  assert.equal(normalizePagination({page:2,pageSize:100,total:200}).pageSize,50);
});


test("builds safe SEC ticker lookups and normalizes user input",()=>{
  assert.equal(normalizeSecTicker(" ea "),"EA");
  assert.equal(buildSecLookupParams("msft").get("ticker"),"MSFT");
  assert.throws(()=>buildSecLookupParams("MSFT/../../"),/valid SEC-listed ticker/);
});
test("opens only HTTPS SEC filing links",()=>{
  assert.equal(safeSecFilingUrl("https://www.sec.gov/Archives/edgar/data/example"),"https://www.sec.gov/Archives/edgar/data/example");
  assert.equal(safeSecFilingUrl("https://example.com/filing"),null);
  assert.equal(safeSecFilingUrl("http://www.sec.gov/filing"),null);
  assert.equal(safeSecFilingUrl("https://sec.gov.evil.example/filing"),null);
  assert.equal(safeSecFilingUrl("https://user:pass@sec.gov/filing"),null);
});


test("reads valid JSON when a response body is split across stream chunks",async()=>{
  const encoder=new TextEncoder();
  const response=new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"status":'));
      controller.enqueue(encoder.encode('"ok","count":2}'));
      controller.close();
    }
  }),{headers:{"content-type":"application/json"}});
  assert.deepEqual(await readBoundedJson(response),{status:"ok",count:2});
});

test("rejects a response whose declared Content-Length exceeds the 2 MiB limit",async()=>{
  const response=new Response('{"ok":true}',{
    headers:{"content-length":String(2*1024*1024+1)}
  });
  await assert.rejects(readBoundedJson(response),error=>error.code==="RESPONSE_TOO_LARGE");
});

test("enforces the response limit while streaming even without Content-Length",async()=>{
  const encoder=new TextEncoder();
  let cancelled=false;
  const response=new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"payload":"123456789'));
      controller.enqueue(encoder.encode('012345678901234567890"}'));
    },
    cancel() { cancelled=true; }
  }));
  await assert.rejects(readBoundedJson(response,24),error=>error.code==="RESPONSE_TOO_LARGE");
  assert.equal(cancelled,true);
});

test("rejects malformed JSON and invalid UTF-8 instead of returning an empty payload",async()=>{
  await assert.rejects(
    readBoundedJson(new Response('{"unterminated":')),
    error=>error.code==="RESPONSE_INVALID_JSON"
  );
  await assert.rejects(
    readBoundedJson(new Response(new Uint8Array([0xC3,0x28]))),
    error=>error.code==="RESPONSE_INVALID_JSON"
  );
});

test("rejects invalid response limits",async()=>{
  await assert.rejects(readBoundedJson(new Response("{}"),0),/positive safe integer/);
  await assert.rejects(readBoundedJson(new Response("{}"),Number.MAX_SAFE_INTEGER+1),/positive safe integer/);
});

test("request gate aborts the previous request when a newer request starts",()=>{
  const gate=createRequestGate();
  const first=gate.next();
  const firstSignal=gate.signal(first);
  assert.ok(firstSignal);
  assert.equal(firstSignal.aborted,false);
  const second=gate.next();
  const secondSignal=gate.signal(second);
  assert.equal(firstSignal.aborted,true);
  assert.equal(gate.isCurrent(first),false);
  assert.equal(gate.isCurrent(second),true);
  assert.equal(secondSignal.aborted,false);
});

test("request gate aborts active work when invalidated",()=>{
  const gate=createRequestGate();
  const request=gate.next();
  const signal=gate.signal(request);
  gate.invalidate();
  assert.equal(signal.aborted,true);
  assert.equal(gate.isCurrent(request),false);
  assert.equal(gate.signal(request),undefined);
});

test("request gate can restart cleanly after invalidation",()=>{
  const gate=createRequestGate();
  const first=gate.next();
  const firstSignal=gate.signal(first);
  gate.invalidate();
  const second=gate.next();
  const secondSignal=gate.signal(second);
  assert.equal(firstSignal.aborted,true);
  assert.equal(secondSignal.aborted,false);
  assert.equal(gate.isCurrent(second),true);
});


test("request gate group aborts every active backend request on origin change",()=>{
  const gates=createRequestGateGroup(["connection","overview","directory","profile","price","sec"]);
  const active=Object.fromEntries(
    ["connection","overview","directory","profile","price","sec"].map(name=>{
      const id=gates[name].next();
      return [name,{id,signal:gates[name].signal(id)}];
    })
  );
  for (const entry of Object.values(active)) {
    assert.equal(entry.signal.aborted,false);
  }
  gates.invalidateAll();
  for (const [name,entry] of Object.entries(active)) {
    assert.equal(entry.signal.aborted,true,name+" request should be aborted");
    assert.equal(gates[name].isCurrent(entry.id),false,name+" request should be invalidated");
  }
});

test("request gate group can start fresh requests after global invalidation",()=>{
  const gates=createRequestGateGroup(["catalogue","profile"]);
  const previous=gates.catalogue.next();
  const previousSignal=gates.catalogue.signal(previous);
  gates.profile.next();
  gates.invalidateAll();
  const current=gates.catalogue.next();
  assert.equal(previousSignal.aborted,true);
  assert.equal(gates.catalogue.signal(current).aborted,false);
  assert.equal(gates.catalogue.isCurrent(current),true);
});

test("request gate group rejects empty or unsafe gate names",()=>{
  assert.throws(()=>createRequestGateGroup([]),/At least one/);
  assert.throws(()=>createRequestGateGroup(["valid","bad-name"]),/simple identifiers/);
});
