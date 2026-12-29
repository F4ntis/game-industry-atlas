import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import crypto from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "apps/web");
const errors = [];
const webRequire = createRequire(path.join(web, "package.json"));
const rootRequire = createRequire(path.join(root, "package.json"));
let ts;

try {
  ts = webRequire("typescript");
} catch {
  try {
    ts = rootRequire("typescript");
  } catch {
    console.error("TypeScript is not installed. Run npm install before validate:app.");
    process.exit(2);
  }
}

let parsedSourceFiles = 0;
const requiredFiles = [
  "package.json",
  "tsconfig.json",
  "next.config.ts",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "app/layout.tsx",
  "app/globals.css",
  "app/(dashboard)/layout.tsx",
  "app/(dashboard)/page.tsx",
  "app/(dashboard)/[section]/page.tsx",
  "components/dashboard/dashboard-shell.tsx",
  "components/dashboard/sidebar.tsx",
  "components/dashboard/command-search.tsx",
  "components/dashboard/overview-dashboard.tsx",
  "components/dashboard/section-page.tsx",
  "components/dashboard/world-map-preview.tsx",
  "lib/navigation.ts",
  "lib/sections.ts",
  "public/brand/game-industry-atlas-logo.webp",
];

for (const relative of requiredFiles) {
  if (!fs.existsSync(path.join(web, relative))) errors.push(`Missing required web file: ${relative}`);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const webPackage = JSON.parse(fs.readFileSync(path.join(web, "package.json"), "utf8"));
if (!packageJson.workspaces?.includes("apps/*")) errors.push("Root npm workspaces do not include apps/*");
if (webPackage.dependencies?.next !== "16.5.2") errors.push("Next.js must remain pinned to the audited 16.5.2 release");
if (webPackage.dependencies?.react !== "19.3.1" || webPackage.dependencies?.["react-dom"] !== "19.3.1") errors.push("React and react-dom versions must be pinned and aligned");
if (!webPackage.scripts?.build || !webPackage.scripts?.typecheck || !webPackage.scripts?.lint) errors.push("Required web scripts are missing");

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx?|mts|cts)$/.test(entry.name)) {
      const source = fs.readFileSync(full, "utf8");
      parsedSourceFiles += 1;
      const scriptKind = entry.name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const sourceFile = ts.createSourceFile(full, source, ts.ScriptTarget.Latest, true, scriptKind);
      for (const diagnostic of sourceFile.parseDiagnostics) {
        if (diagnostic.category === ts.DiagnosticCategory.Error) {
          errors.push(`${path.relative(root, full)}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`);
        }
      }
    }
  }
}

walk(web);

const logoPath = path.join(web, "public/brand/game-industry-atlas-logo.webp");
if (fs.existsSync(logoPath)) {
  const bytes = fs.readFileSync(logoPath);
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (bytes.subarray(0, 4).toString("ascii") !== "RIFF" || bytes.subarray(8, 12).toString("ascii") !== "WEBP") {
    errors.push("Project logo is not a valid RIFF/WEBP file");
  }
  if (hash !== "0ef0d26d234ed1b087b1d5d2f7620b597eed4517dad23b05e5601a8ac45dee11") {
    errors.push(`Project logo SHA-256 mismatch: ${hash}`);
  }
}

const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
if (!readme.includes("docs/product/assets/game-industry-atlas-logo.webp")) errors.push("Root README does not reference the documentation logo path");

const navigationSource = fs.readFileSync(path.join(web, "lib/navigation.ts"), "utf8");
const sectionSource = fs.readFileSync(path.join(web, "lib/sections.ts"), "utf8");
const knownSections = new Set([
  "explore", "developers", "publishers", "countries", "cities", "games", "releases",
  "updates", "awards", "franchises", "financials", "markets", "stores", "newsroom",
  "reports", "data-sources", "data-activity", "recognition",
]);
for (const match of navigationSource.matchAll(/href:\s*"\/([^"]*)"/g)) {
  const slug = match[1];
  if (slug && !knownSections.has(slug)) errors.push(`Navigation target has no page configuration: /${slug}`);
  if (!slug && !navigationSource.includes('label: "Overview"')) errors.push("Root overview navigation item is missing");
}
for (const slug of knownSections) {
  const hasUnquotedKey = sectionSource.includes(`${slug}: {`);
  const hasQuotedKey = sectionSource.includes(`"${slug}": {`) || sectionSource.includes(`'${slug}': {`);
  if (!hasUnquotedKey && !hasQuotedKey) errors.push(`Section configuration is missing: ${slug}`);
}

if (errors.length) {
  console.error("Application scaffold validation FAILED:");
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log("Application scaffold validation PASSED");
console.log(`Required files: ${requiredFiles.length}`);
console.log(`TypeScript / TSX files parsed: ${parsedSourceFiles}`);
console.log(`Logo SHA-256: ${crypto.createHash("sha256").update(fs.readFileSync(logoPath)).digest("hex")}`);
