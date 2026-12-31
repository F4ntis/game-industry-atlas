import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const desktopRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");

test("generated Windows ICO contains all required display resolutions",()=>{
  const bytes=fs.readFileSync(path.join(desktopRoot,"src-tauri/icons/icon.ico"));
  assert.ok(bytes.length>1000);
  assert.equal(bytes.readUInt16LE(0),0);
  assert.equal(bytes.readUInt16LE(2),1);
  const count=bytes.readUInt16LE(4);
  const sizes=new Set();
  assert.ok(count>=1,"ICO must include at least one image");
  for(let index=0;index<count;index+=1){
    const offset=6+index*16;
    const width=bytes.readUInt8(offset)||256;
    const height=bytes.readUInt8(offset+1)||256;
    const imageBytes=bytes.readUInt32LE(offset+8);
    const imageOffset=bytes.readUInt32LE(offset+12);
    assert.equal(width,height);
    assert.ok(imageBytes>0);
    assert.ok(imageOffset>=6+count*16);
    assert.ok(imageOffset+imageBytes<=bytes.length);
    sizes.add(width);
  }
  assert.ok([...sizes].some(size=>size>=128),"Windows ICO must contain a high-resolution icon");

  for(const [filename,expectedSize] of [
    ["32x32.png",32],
    ["128x128.png",128],
    ["128x128@2x.png",256]
  ]){
    const png=fs.readFileSync(path.join(desktopRoot,"src-tauri/icons",filename));
    assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(png.toString("ascii",12,16),"IHDR");
    assert.equal(png.readUInt32BE(16),expectedSize,filename+" width");
    assert.equal(png.readUInt32BE(20),expectedSize,filename+" height");
  }
});

test("desktop interface uses the shared GIA graphic",()=>{
  const html=fs.readFileSync(path.join(desktopRoot,"ui/index.html"),"utf8");
  const svg=fs.readFileSync(path.join(desktopRoot,"ui/app-icon.svg"),"utf8");
  assert.match(html,/<link rel="icon" href="\.\/app-icon\.svg"/);
  assert.match(html,/<img class="brand-icon" src="\.\/app-icon\.svg"/);
  assert.match(svg,/viewBox="0 0 512 512"/);
  assert.match(svg,/fill="#ef4444"/);
});

test("NSIS creates the desktop shortcut once and respects no-shortcut mode",()=>{
  const config=JSON.parse(fs.readFileSync(path.join(desktopRoot,"src-tauri/tauri.conf.json"),"utf8"));
  const hook=fs.readFileSync(path.join(desktopRoot,"src-tauri/windows/installer.nsh"),"utf8");
  assert.equal(config.bundle.windows.nsis.installerHooks,"windows/installer.nsh");
  assert.match(hook,/NSIS_HOOK_POSTINSTALL/);
  assert.match(hook,/Call CreateOrUpdateDesktopShortcut/);
  assert.match(hook,/\$NoShortcutMode != 1/);
  assert.match(hook,/DesktopShortcutInitialized/);
  assert.match(hook,/MUI_FINISHPAGE_SHOWREADME/);
});

test("desktop package generates native icons before dev, test and build",()=>{
  const pkg=JSON.parse(fs.readFileSync(path.join(desktopRoot,"package.json"),"utf8"));
  assert.equal(pkg.scripts.icons,"tauri icon ./ui/app-icon.svg --output ./src-tauri/icons");
  for(const key of ["dev","build","test"]) assert.ok(pkg.scripts[key].includes("npm run icons"),key+" does not generate icons");
});
