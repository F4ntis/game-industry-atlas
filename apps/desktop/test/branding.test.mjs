import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
test("GIA app mark is shared by the desktop UI and native bundle",()=>{
  const svg=fs.readFileSync(path.join(root,"ui/app-icon.svg"),"utf8");
  const html=fs.readFileSync(path.join(root,"ui/index.html"),"utf8");
  const cfg=JSON.parse(fs.readFileSync(path.join(root,"src-tauri/tauri.conf.json"),"utf8"));
  const pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
  assert.ok(svg.includes('viewBox="0 0 512 512"'));
  assert.ok(svg.includes('fill="#ef4444"'));
  assert.ok(html.includes('<link rel="icon" href="./app-icon.svg"'));
  assert.ok(html.includes('<img class="brand-icon" src="./app-icon.svg"'));
  assert.deepEqual(cfg.bundle.icon,["icons/icon.ico"]);
  assert.equal(pkg.scripts.icons,"tauri icon ./ui/app-icon.svg --output ./src-tauri/icons");
  const ico=fs.readFileSync(path.join(root,"src-tauri/icons/icon.ico"));
  assert.equal(ico.readUInt16LE(0),0);
  assert.equal(ico.readUInt16LE(2),1);
  assert.ok(ico.readUInt16LE(4)>0);
  assert.ok(ico.length>1000);
  for(const [name,size] of [["32x32.png",32],["128x128.png",128],["128x128@2x.png",256]]) {
    const png=fs.readFileSync(path.join(root,"src-tauri/icons",name));
    assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
});
test("NSIS shortcut hook keeps the user's later shortcut preference",()=>{
  const cfg=JSON.parse(fs.readFileSync(path.join(root,"src-tauri/tauri.conf.json"),"utf8"));
  const hook=fs.readFileSync(path.join(root,"src-tauri/windows/installer.nsh"),"utf8");
  assert.equal(cfg.bundle.windows.nsis.installerHooks,"windows/installer.nsh");
  assert.ok(hook.includes("NSIS_HOOK_POSTINSTALL"));
  assert.ok(hook.includes("DesktopShortcutInitialized"));
  assert.ok(hook.includes("NoShortcutMode"));
  assert.ok(hook.includes("CreateOrUpdateDesktopShortcut"));
  assert.match(hook,/^!macro NSIS_HOOK_POSTINSTALL$/m);
  assert.match(hook,/^!macroend$/m);
  assert.match(hook,/^!macro NSIS_HOOK_PREFINISHPAGE$/m);
  assert.match(hook,/^!undef MUI_FINISHPAGE_SHOWREADME$/m);
  assert.match(hook,/^\\s*\\$\\{If\\} \\$NoShortcutMode != 1$/m);
  assert.doesNotMatch(hook,/^\\s*\\\\!(?:macro|macroend|insertmacro|undef)\\b/m);
  assert.doesNotMatch(hook,/\\\\\\$\\{(?:If|ElseIf|Else|EndIf|UNINSTKEY)\\}/);
});
