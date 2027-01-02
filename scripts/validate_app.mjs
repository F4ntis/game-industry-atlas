import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import crypto from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "apps/web");
const database = path.join(root, "packages/database");
const worker = path.join(root, "apps/worker");
const desktop = path.join(root, "apps/desktop");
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
const requiredWebFiles = [
  "package.json",
  "tsconfig.json",
  "next.config.ts",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "app/layout.tsx",
  "app/globals.css",
  "auth.ts",
  "next-auth.d.ts",
  "lib/api-auth.ts",
  "app/login/page.tsx",
  "app/access-pending/page.tsx",
  "app/api/auth/[...nextauth]/route.ts",
  "app/api/access-control/route.ts",
  "app/api/health/route.ts",
  "app/api/organizations/route.ts",
  "app/api/review-candidates/route.ts",
  "app/api/candidate-publications/route.ts",
  "app/api/game-lineage/route.ts",
  "app/api/news-editorial/route.ts",
  "app/api/external-entity-review/route.ts",
  "app/api/external-entity-publication/route.ts",
  "app/api/data-sources/route.ts",
  "app/api/source-governance/route.ts",
  "app/api/official-page-review/route.ts",
  "app/api/official-field-proposals/route.ts",
  "app/api/countries/route.ts",
  "app/api/cities/route.ts",
  "app/api/data-activity/route.ts",
  "app/api/games/route.ts",
  "app/api/map/locations/route.ts",
  "app/(dashboard)/layout.tsx",
  "app/(dashboard)/page.tsx",
  "app/(dashboard)/[section]/page.tsx",
  "app/(dashboard)/[section]/[recordId]/page.tsx",
  "app/(dashboard)/lineage-review/page.tsx",
  "app/(dashboard)/newsroom-review/page.tsx",
  "app/(dashboard)/external-entity-review/page.tsx",
  "app/(dashboard)/canonical-publication/page.tsx",
  "app/(dashboard)/source-governance/page.tsx",
  "app/(dashboard)/official-page-review/page.tsx",
  "app/(dashboard)/field-proposals/page.tsx",
  "app/(dashboard)/access-control/page.tsx",
  "components/dashboard/dashboard-shell.tsx",
  "components/dashboard/sidebar.tsx",
  "components/dashboard/command-search.tsx",
  "components/dashboard/overview-dashboard.tsx",
  "components/dashboard/review-inbox.tsx",
  "components/dashboard/game-lineage-review.tsx",
  "components/dashboard/newsroom-review.tsx",
  "components/dashboard/external-entity-review.tsx",
  "components/dashboard/canonical-publication.tsx",
  "components/dashboard/source-governance.tsx",
  "components/dashboard/official-page-review.tsx",
  "components/dashboard/official-field-proposals.tsx",
  "components/dashboard/access-control.tsx",
  "components/dashboard/section-page.tsx",
  "components/dashboard/profile-page.tsx",
  "components/dashboard/world-map-preview.tsx",
  "components/dashboard/global-industry-map.tsx",
  "lib/navigation.ts",
  "lib/sections.ts",
  "public/brand/game-industry-atlas-logo.webp",
];
const requiredDatabaseFiles = [
  "package.json",
  "tsconfig.json",
  "src/index.ts",
  "src/directory.ts",
  "src/import-candidates.ts",
  "src/operations.ts",
  "src/profiles.ts",
  "src/api-usage.ts",
  "src/country-reference.ts",
  "src/game-lineage.ts",
  "src/newsroom-editorial.ts",
  "scripts/seed-countries.mjs",
  "scripts/migrate.mjs",
  "scripts/smoke-test.mjs",
  "scripts/check-igdb-source.mjs",
  "migrations/001_core.sql",
  "migrations/002_industry_intelligence.sql",
  "migrations/003_source_import_candidates.sql",
  "migrations/004_franchise_graph.sql",
  "migrations/005_candidate_publication.sql",
  "migrations/006_country_reference_evidence.sql",
  "migrations/007_game_lineage_relations.sql",
  "migrations/008_news_editorial_events.sql",
  "migrations/009_game_lineage_bulk_import.sql",
  "migrations/010_igdb_discovery_candidates.sql",
  "migrations/011_external_entity_candidate_review_audit.sql",
  "migrations/012_external_entity_candidate_canonical_links.sql",
  "migrations/013_external_entity_candidate_canonical_publication.sql",
  "migrations/014_data_source_policy_governance.sql",
  "migrations/015_official_page_discovery.sql",
  "migrations/016_official_field_proposals.sql",
  "migrations/017_user_accounts_and_roles.sql",
  "migrations/018_news_editorial_actor_identity.sql",
  "migrations/019_wikidata_candidate_review_identity.sql",
  "migrations/020_api_usage_buckets.sql",
  "src/external-candidates.ts",
  "src/external-publication.ts",
  "src/source-governance.ts",
  "src/official-pages.ts",
  "src/official-field-proposals.ts",
  "src/user-access.ts",
];
const requiredOperationExports = [
  "listAwardResults",
  "listAwardPrograms",
  "listStorefronts",
  "listFinancialObservations",
  "listMarketSecurities",
  "listPublishedNews",
  "listPublishedReports",
  "listGameReleaseCalendar",
  "listFranchises",
];
const operationsSourcePath = path.join(database, "src/operations.ts");
if (fs.existsSync(operationsSourcePath)) {
  const operationsSource = fs.readFileSync(operationsSourcePath, "utf8");
  for (const exportName of requiredOperationExports) {
    if (!operationsSource.includes("export async function " + exportName + "(")) {
      errors.push("Missing required industry query service: " + exportName);
    }
  }
  if (/safePublicUrl\([^)]*\)\s*\?\?\s*row\./.test(operationsSource)) {
    errors.push("Public read-model URLs must never fall back to an unsanitized database value");
  }
}

const lineageSourcePath = path.join(database, "src/game-lineage.ts");
if (fs.existsSync(lineageSourcePath)) {
  const lineageSource = fs.readFileSync(lineageSourcePath, "utf8");
  for (const exportName of ["previewGameLineageImport", "importGameLineageBatchOnClient"]) {
    if (!lineageSource.includes("export async function " + exportName + "(")) {
      errors.push("Missing required game-lineage bulk import service: " + exportName);
    }
  }
}

const profileSourcePath = path.join(database, "src/profiles.ts");
if (fs.existsSync(profileSourcePath)) {
  const profileSource = fs.readFileSync(profileSourcePath, "utf8");
  for (const exportName of ["getOrganizationProfile", "getGameProfile"]) {
    if (!profileSource.includes("export async function " + exportName + "(")) {
      errors.push("Missing required profile query service: " + exportName);
    }
  }
}

const requiredDesktopFiles = [
  "package.json",
  "src-tauri/tauri.conf.json",
  "src-tauri/Cargo.toml",
  "src-tauri/build.rs",
  "src-tauri/src/main.rs",
  "src-tauri/icons/icon.ico",
  "src-tauri/windows/installer.nsh",
  "ui/app-icon.png",
  "ui/app-icon.svg",
  "test/branding.test.mjs",
  "ui/index.html",
  "ui/app.css",
  "ui/core.js",
  "ui/app.js",
  "test/core.test.mjs",
];
const requiredWorkerFiles = [
  "package.json",
  "tsconfig.json",
  "src/commands/wikidata-discovery.ts",
  "src/connectors/wikidata/query.ts",
  "src/connectors/wikidata/normalize.ts",
  "src/connectors/igdb/client.ts",
  "src/connectors/igdb/normalize.ts",
  "src/commands/igdb-discovery.ts",
  "src/commands/official-site-discovery.ts",
  "src/connectors/official-sites/client.ts",
  "src/connectors/official-sites/normalize.ts",
  "test/wikidata-query.test.mjs",
  "test/wikidata-normalize.test.mjs",
  "test/igdb-client.test.mjs",
  "test/igdb-normalize.test.mjs",
  "test/official-sites.test.mjs",
];

for (const relative of requiredWebFiles) {
  if (!fs.existsSync(path.join(web, relative))) errors.push("Missing required web file: " + relative);
}
for (const relative of requiredDatabaseFiles) {
  if (!fs.existsSync(path.join(database, relative))) errors.push("Missing required database file: " + relative);
}
for (const relative of requiredDesktopFiles) {
  if (!fs.existsSync(path.join(desktop, relative))) errors.push("Missing required desktop file: " + relative);
}
for (const relative of requiredWorkerFiles) {
  if (!fs.existsSync(path.join(worker, relative))) errors.push("Missing required worker file: " + relative);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const webPackage = JSON.parse(fs.readFileSync(path.join(web, "package.json"), "utf8"));
const databasePackage = JSON.parse(fs.readFileSync(path.join(database, "package.json"), "utf8"));
const workerPackage = JSON.parse(fs.readFileSync(path.join(worker, "package.json"), "utf8"));
const desktopPackage = JSON.parse(fs.readFileSync(path.join(desktop, "package.json"), "utf8"));
const desktopConfig = JSON.parse(fs.readFileSync(path.join(desktop, "src-tauri/tauri.conf.json"), "utf8"));
const desktopCargo = fs.readFileSync(path.join(desktop, "src-tauri/Cargo.toml"), "utf8");
const desktopHtml = fs.readFileSync(path.join(desktop, "ui/index.html"), "utf8");
const desktopCargoLockPath = path.join(desktop, "src-tauri/Cargo.lock");
const desktopCargoLock = fs.existsSync(desktopCargoLockPath)
  ? fs.readFileSync(desktopCargoLockPath, "utf8")
  : null;
if (!packageJson.workspaces?.includes("apps/*") || !packageJson.workspaces?.includes("packages/*")) {
  errors.push("Root npm workspaces must include apps/* and packages/*");
}
if (webPackage.dependencies?.next !== "16.5.2") errors.push("Next.js must remain pinned to the audited 16.5.2 release");
if (webPackage.dependencies?.react !== "19.3.1" || webPackage.dependencies?.["react-dom"] !== "19.3.1") {
  errors.push("React and react-dom versions must be pinned and aligned");
}
if (webPackage.dependencies?.["@gia/database"] !== "0.1.0") errors.push("Web workspace must depend on @gia/database 0.1.0");
if (webPackage.dependencies?.["maplibre-gl"] !== "6.23.1") {
  errors.push("MapLibre GL JS must remain pinned to the audited 6.23.1 release");
}
if (!databasePackage.exports?.["./directory"]?.types || !databasePackage.exports?.["./directory"]?.default) {
  errors.push("Database directory subpath exports are missing");
}
if (!databasePackage.exports?.["./imports"]?.types || !databasePackage.exports?.["./imports"]?.default) {
  errors.push("Database import-candidate subpath exports are missing");
}
if (!databasePackage.exports?.["./official-pages"]?.types || !databasePackage.exports?.["./official-pages"]?.default) {
  errors.push("Database official page subpath exports are missing");
}
if (!databasePackage.exports?.["./operations"]?.types || !databasePackage.exports?.["./operations"]?.default) {
  errors.push("Database operations subpath exports are missing");
}
if (!databasePackage.exports?.["./game-lineage"]?.types || !databasePackage.exports?.["./game-lineage"]?.default) {
  errors.push("Database game-lineage subpath exports are missing");
}
if (!databasePackage.exports?.["./external-candidates"]?.types || !databasePackage.exports?.["./external-candidates"]?.default) {
  errors.push("Database external-candidates subpath exports are missing");
}
if (!databasePackage.exports?.["./external-publication"]?.types || !databasePackage.exports?.["./external-publication"]?.default) {
  errors.push("Database external-publication subpath exports are missing");
}
if (workerPackage.name !== "@gia/worker" || workerPackage.dependencies?.["@gia/database"] !== "0.1.0") {
  errors.push("Worker workspace package name or database dependency is incorrect");
}
if (!workerPackage.scripts?.typecheck || !workerPackage.scripts?.test || !workerPackage.scripts?.["wikidata:stage"]) {
  errors.push("Worker typecheck, test or Wikidata staging scripts are missing");
}
if (databasePackage.name !== "@gia/database" || databasePackage.dependencies?.pg !== "8.23.1") {
  errors.push("Database workspace package name or pg driver version is incorrect");
}
if (desktopPackage.name !== "@gia/desktop" || !/^\d+\.\d+\.\d+$/.test(desktopPackage.version || "")) {
  errors.push("Desktop workspace package name or semantic version is incorrect");
}
const desktopCargoVersion = desktopCargo.match(/^\[package\]\r?\n[\s\S]*?^version = "([^"]+)"/m)?.[1];
if (desktopCargoVersion !== desktopPackage.version) {
  errors.push("Cargo and desktop npm package versions must match");
}
if (!desktopHtml.includes("<span>v" + desktopPackage.version + "</span>")) {
  errors.push("Desktop UI must display the desktop package version");
}
if (!desktopPackage.scripts?.test) errors.push("Desktop workspace must define a test script");
if (desktopPackage.devDependencies?.["@tauri-apps/cli"] !== "2.13.1") {
  errors.push("Desktop workspace must pin @tauri-apps/cli 2.13.1");
}
if (desktopConfig.version !== desktopPackage.version || desktopConfig.productName !== "GAME INDUSTRY ATLAS") {
  errors.push("Tauri product metadata and desktop package version must match");
}
if (desktopConfig.identifier !== "com.f4ntis.gameindustryatlas" || desktopConfig.build?.frontendDist !== "../ui") {
  errors.push("Tauri identifier or bundled static frontend path is incorrect");
}
if (!desktopConfig.bundle?.targets?.includes("nsis")) {
  errors.push("Windows desktop bundle must include the NSIS installer target");
}
if (desktopConfig.bundle?.windows?.nsis?.installMode !== "currentUser") {
  errors.push("Windows desktop installer must default to current-user installation");
}
if (desktopConfig.bundle?.windows?.webviewInstallMode?.type !== "downloadBootstrapper") {
  errors.push("Windows desktop installer must configure WebView2 bootstrapper installation");
}
if (!desktopCargo.includes('tauri = { version = "2.13.1" }') || !desktopCargo.includes('tauri-build = { version = "2.8.1" }')) {
  errors.push("Tauri Rust dependencies must remain pinned to the audited 2.13.1 / 2.8.1 versions");
}
if (desktopCargoLock && (!desktopCargoLock.includes('name = "tauri"') || !desktopCargoLock.includes('name = "tauri-build"'))) {
  errors.push("Desktop Cargo.lock must pin both Tauri runtime and build dependencies");
}
if (desktopPackage.scripts?.tauri !== "tauri" || !desktopPackage.scripts?.build || !desktopPackage.scripts?.dev) {
  errors.push("Desktop Tauri, build or dev scripts are missing");
}
if (!packageJson.scripts?.["desktop:dev"] || !packageJson.scripts?.["desktop:build"]) {
  errors.push("Root desktop development and build commands are missing");
}
const iconBytes = fs.readFileSync(path.join(desktop, "src-tauri/icons/icon.ico"));
if (iconBytes.length < 100 || iconBytes.readUInt16LE(0) !== 0 || iconBytes.readUInt16LE(2) !== 1 || iconBytes.readUInt16LE(4) === 0) errors.push("Desktop app icon is not a valid Windows ICO file");
const desktopIconPng = fs.readFileSync(path.join(desktop, "ui/app-icon.png"));
if (desktopIconPng.length < 100 || desktopIconPng.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || desktopIconPng.readUInt32BE(16) !== 128 || desktopIconPng.readUInt32BE(20) !== 128) errors.push("Native Rust app icon source must be a 128x128 PNG asset");
const desktopIconSvg = fs.readFileSync(path.join(desktop, "ui/app-icon.svg"), "utf8");
if (!desktopIconSvg.includes('viewBox="0 0 128 128"') || !desktopIconSvg.includes("<path ") || !desktopIconSvg.includes('fill="#ffffff"') || desktopIconSvg.includes("<image ")) errors.push("Desktop app-icon.svg must contain the supplied GIA logo as vector paths");
const nativeBrandIcon = fs.readFileSync(path.join(desktop, "native-rust/src/brand_icon.rs"), "utf8");
if (!nativeBrandIcon.includes('include_bytes!("../../ui/app-icon.png")') || !nativeBrandIcon.includes("Transformations::EXPAND")) errors.push("Native Rust app icon must decode the supplied 128x128 PNG source");
if (!desktopHtml.includes('<link rel="icon" href="./app-icon.svg"') || !desktopHtml.includes('<img class="brand-icon" src="./app-icon.svg"')) errors.push("Desktop UI must display the supplied vector SVG app icon");
if (desktopPackage.scripts?.icons !== "tauri icon ./ui/app-icon.svg --output ./src-tauri/icons") errors.push("Tauri builds and tests must generate application, installer and uninstaller icons from app-icon.svg");
const installerHook = fs.readFileSync(path.join(desktop, "src-tauri/windows/installer.nsh"), "utf8");
if (desktopConfig.bundle?.windows?.nsis?.installerHooks !== "windows/installer.nsh" || !installerHook.includes("!macro NSIS_HOOK_POSTINSTALL") || !installerHook.includes("Call CreateOrUpdateDesktopShortcut")) errors.push("NSIS must create a desktop shortcut after installation and preserve user preference on upgrades");
const escapedNsisDirective = /^\s*\\!(?:macro|macroend|insertmacro|undef)\b/m.test(installerHook);
const escapedLogicLibMacro = /\\\$\{(?:If|ElseIf|Else|EndIf|UNINSTKEY)\}/.test(installerHook);
if (escapedNsisDirective || escapedLogicLibMacro) {
  errors.push("NSIS hook directives and LogicLib macros must not be prefixed with a backslash; this creates invalid makensis commands");
}
if (!/^\s*!macroend\s*$/m.test(installerHook) ||
    !/^\s*!undef MUI_FINISHPAGE_SHOWREADME\s*$/m.test(installerHook)) {
  errors.push("NSIS installer hook macro boundaries or finish-page override are invalid");
}
if (!packageJson.scripts?.["db:migrate"] || !packageJson.scripts?.["db:test"]) {
  errors.push("Root database migration and smoke-test scripts are missing");
}
if (!packageJson.scripts?.["wikidata:preview"] || !packageJson.scripts?.["wikidata:stage"] || !packageJson.scripts?.["wikidata:test"]) {
  errors.push("Root Wikidata preview, stage and test scripts are missing");
}
if (!packageJson.scripts?.["igdb:preview"] || !packageJson.scripts?.["igdb:stage"] || !packageJson.scripts?.["igdb:test"]) {
  errors.push("Root IGDB preview, stage and test scripts are missing");
}
if (!workerPackage.scripts?.["igdb:preview"] || !workerPackage.scripts?.["igdb:stage"]) {
  errors.push("Worker IGDB preview or stage command is missing");
}
if (!packageJson.scripts?.typecheck?.includes("--workspace @gia/worker")) {
  errors.push("Root typecheck must include the worker workspace");
}
if (!databasePackage.scripts?.["smoke-test"]?.includes("--experimental-strip-types")) {
  errors.push("Database smoke test must use the Node.js 22.18+ native TypeScript strip-types runtime");
}
if (!webPackage.scripts?.build || !webPackage.scripts?.typecheck || !webPackage.scripts?.lint) {
  errors.push("Required web scripts are missing");
}

function walkSourceTree(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walkSourceTree(full);
    else if (/\.(tsx?|mts|cts)$/.test(entry.name)) {
      const source = fs.readFileSync(full, "utf8");
      parsedSourceFiles += 1;
      const scriptKind = entry.name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const sourceFile = ts.createSourceFile(full, source, ts.ScriptTarget.Latest, true, scriptKind);
      for (const diagnostic of sourceFile.parseDiagnostics) {
        if (diagnostic.category === ts.DiagnosticCategory.Error) {
          errors.push(path.relative(root, full) + ": " + ts.flattenDiagnosticMessageText(diagnostic.messageText, " "));
        }
      }
    }
  }
}

walkSourceTree(web);
walkSourceTree(path.join(database, "src"));
walkSourceTree(path.join(worker, "src"));

const logoPath = path.join(web, "public/brand/game-industry-atlas-logo.webp");
if (fs.existsSync(logoPath)) {
  const bytes = fs.readFileSync(logoPath);
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (bytes.subarray(0, 4).toString("ascii") !== "RIFF" || bytes.subarray(8, 12).toString("ascii") !== "WEBP") {
    errors.push("Project logo is not a valid RIFF/WEBP file");
  }
  if (hash !== "0ef0d26d234ed1b087b1d5d2f7620b597eed4517dad23b05e5601a8ac45dee11") {
    errors.push("Project logo SHA-256 mismatch: " + hash);
  }
}

const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
if (!readme.includes("docs/product/assets/game-industry-atlas-logo.webp")) {
  errors.push("Root README does not reference the documentation logo path");
}

const navigationSource = fs.readFileSync(path.join(web, "lib/navigation.ts"), "utf8");
const sectionSource = fs.readFileSync(path.join(web, "lib/sections.ts"), "utf8");
const knownSections = new Set([
  "explore", "developers", "publishers", "countries", "cities", "games", "releases",
  "updates", "awards", "franchises", "financials", "markets", "stores", "newsroom",
  "reports", "data-sources", "data-activity", "source-governance", "official-page-review", "field-proposals", "review-inbox", "external-entity-review", "canonical-publication", "lineage-review", "newsroom-review", "recognition", "access-control",
]);
for (const match of navigationSource.matchAll(/href:\s*"\/([^"]*)"/g)) {
  const slug = match[1];
  if (slug && !knownSections.has(slug)) errors.push("Navigation target has no page configuration: /" + slug);
  if (!slug && !navigationSource.includes('label: "Overview"')) errors.push("Root overview navigation item is missing");
}
for (const slug of knownSections) {
  const hasUnquotedKey = sectionSource.includes(slug + ": {");
  const hasQuotedKey = sectionSource.includes('"' + slug + '": {') || sectionSource.includes("'" + slug + "': {");
  if (!hasUnquotedKey && !hasQuotedKey) errors.push("Section configuration is missing: " + slug);
}

const migrationDirectory = path.join(database, "migrations");
if (fs.existsSync(migrationDirectory)) {
  const migrations = fs.readdirSync(migrationDirectory).filter((name) => name.endsWith(".sql")).sort();
  if (
    migrations.length !== 20 ||
    migrations[0] !== "001_core.sql" ||
    migrations[1] !== "002_industry_intelligence.sql" ||
    migrations[2] !== "003_source_import_candidates.sql" ||
    migrations[3] !== "004_franchise_graph.sql" ||
    migrations[4] !== "005_candidate_publication.sql" ||
    migrations[5] !== "006_country_reference_evidence.sql" ||
    migrations[6] !== "007_game_lineage_relations.sql" ||
    migrations[7] !== "008_news_editorial_events.sql" ||
    migrations[8] !== "009_game_lineage_bulk_import.sql" ||
    migrations[9] !== "010_igdb_discovery_candidates.sql" ||
    migrations[10] !== "011_external_entity_candidate_review_audit.sql" ||
    migrations[11] !== "012_external_entity_candidate_canonical_links.sql" ||
    migrations[12] !== "013_external_entity_candidate_canonical_publication.sql" ||
    migrations[13] !== "014_data_source_policy_governance.sql" ||
    migrations[14] !== "015_official_page_discovery.sql" ||
    migrations[15] !== "016_official_field_proposals.sql" ||
    migrations[16] !== "017_user_accounts_and_roles.sql" ||
    migrations[17] !== "018_news_editorial_actor_identity.sql" ||
    migrations[18] !== "019_wikidata_candidate_review_identity.sql" ||
    migrations[19] !== "020_api_usage_buckets.sql"
  ) {
    errors.push("Expected exactly twenty ordered foundation SQL migrations");
  }
  for (const name of migrations) {
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(name)) errors.push("Invalid migration filename: " + name);
    const sql = fs.readFileSync(path.join(migrationDirectory, name), "utf8");
    if (!/\b(?:CREATE TABLE|ALTER TABLE) gia\./i.test(sql)) errors.push("Migration contains no gia schema changes: " + name);
  }
}

if (errors.length) {
  console.error("Application scaffold validation FAILED:");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}

console.log("Application scaffold validation PASSED");
console.log("Web required files: " + requiredWebFiles.length);
console.log("Database required files: " + requiredDatabaseFiles.length);
console.log("Worker required files: " + requiredWorkerFiles.length);
console.log("Desktop required files: " + requiredDesktopFiles.length);
console.log("Dedicated API-backed desktop frontend, tests, Windows Tauri installer metadata and ICO: validated");
console.log("Wikidata discovery connector and candidate inbox: validated");
console.log("IGDB game/company discovery and rights-gated research staging: validated");
console.log("Read-only directory API routes: 2");
console.log("Source review, publication, source governance, official-page discovery, field proposals, country reference import and game lineage: validated");
console.log("Read-only data source registry and ingestion activity APIs: validated");
console.log("Country and city directory APIs: validated");
console.log("Map location API and MapLibre component: validated");
console.log("TypeScript / TSX files parsed: " + parsedSourceFiles);
console.log("Logo SHA-256: " + crypto.createHash("sha256").update(fs.readFileSync(logoPath)).digest("hex"));
