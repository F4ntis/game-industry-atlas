#!/usr/bin/env node
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const entry = resolve(root, "scripts/desktop-updater.entry.ts");
const output = resolve(root, "apps/web/public/desktop/desktop-updater.bundle.js");

await mkdir(dirname(output), { recursive: true });
await build({
  entryPoints: [entry],
  outfile: output,
  bundle: true,
  platform: "browser",
  format: "iife",
  target: ["es2022"],
  legalComments: "none",
  sourcemap: false,
  minify: false,
});

console.log("Built signed Tauri updater bundle: apps/web/public/desktop/desktop-updater.bundle.js");
