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
  assert.ok(count>=7);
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
  for(const size of [16,24,32,48,64,128,256]) assert.ok(sizes.has(size),"Missing "+size+"px icon");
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
