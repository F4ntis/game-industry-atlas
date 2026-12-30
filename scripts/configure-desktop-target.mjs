#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = resolve(root, "apps/desktop/src-tauri/tauri.conf.json");
const capabilityPath = resolve(root, "apps/desktop/src-tauri/capabilities/default.json");
const releaseBuild = process.argv.includes("--release");
const previewBuild = process.argv.includes("--preview");

if (releaseBuild === previewBuild) {
  throw new Error("Choose exactly one mode: --release or --preview.");
}

const rawUrl = releaseBuild
  ? process.env.GIA_DESKTOP_APP_URL?.trim()
  : "https://preview.invalid/";

if (!rawUrl) {
  throw new Error(
    "GIA_DESKTOP_APP_URL is required for a release build. Set it to the public HTTPS origin of the separately hosted apps/web application."
  );
}

let appUrl;
try {
  appUrl = new URL(rawUrl);
} catch {
  throw new Error("GIA_DESKTOP_APP_URL must be an absolute URL.");
}

if (
  appUrl.protocol !== "https:" ||
  !appUrl.hostname ||
  appUrl.username ||
  appUrl.password ||
  appUrl.search ||
  appUrl.hash ||
  (releaseBuild &&
    (appUrl.hostname === "localhost" ||
      appUrl.hostname.endsWith(".localhost") ||
      appUrl.hostname === "preview.invalid"))
) {
  throw new Error(
    "The desktop runtime must use a public HTTPS URL without credentials, query parameters or fragments."
  );
}

if (!appUrl.pathname.endsWith("/")) appUrl.pathname += "/";

const config = JSON.parse(await readFile(configPath, "utf8"));
config.build = {
  ...(config.build || {}),
  frontendDist: appUrl.toString(),
  devUrl: "http://localhost:3000",
  beforeDevCommand: {
    script: "npm run dev --workspace @gia/web",
    cwd: "../../.."
  }
};
config.app ||= {};
config.app.security ||= {};
config.app.security.csp = null;

const capability = JSON.parse(await readFile(capabilityPath, "utf8"));
if (releaseBuild) {
  capability.local = false;
  capability.remote = { urls: [appUrl.origin + "/*"] };
} else {
  capability.local = true;
  delete capability.remote;
}

await Promise.all([
  writeFile(configPath, JSON.stringify(config, null, 2) + "\n", "utf8"),
  writeFile(capabilityPath, JSON.stringify(capability, null, 2) + "\n", "utf8")
]);

console.log(JSON.stringify({
  mode: releaseBuild ? "release" : "preview",
  runtimeOrigin: appUrl.origin,
  runtimePath: appUrl.pathname,
  remotePermissions: releaseBuild ? ["core:default", "updater:default"] : []
}, null, 2));
