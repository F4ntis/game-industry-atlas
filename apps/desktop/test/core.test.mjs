import test from "node:test";
import assert from "node:assert/strict";
import {escapeHtml,formatMoney,normalizeBackendUrl,safeExternalUrl,safeGgDealsUrl} from "../ui/core.js";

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
