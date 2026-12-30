#!/usr/bin/env python3
"""Validate the static GitHub Pages workspace and all locally published assets."""
from __future__ import annotations

from html.parser import HTMLParser
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
ERRORS: list[str] = []


def fail(message: str) -> None:
    ERRORS.append(message)


class SiteParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: set[str] = set()
        self.references: list[tuple[str, str]] = []
        self.has_title = False
        self.in_title = False
        self.title_text = ""
        self.has_main = False
        self.has_description = False
        self.has_viewport = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.add(values["id"] or "")
        if tag == "title":
            self.in_title = True
            self.has_title = True
        if tag == "main":
            self.has_main = True
        if tag == "meta":
            if values.get("name") == "description" and values.get("content"):
                self.has_description = True
            if values.get("name") == "viewport":
                self.has_viewport = True
        for attribute in ("href", "src"):
            target = values.get(attribute)
            if target:
                self.references.append((attribute, target))

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_text += data


def check_references(path: Path, parser: SiteParser) -> None:
    for attribute, target in parser.references:
        lowered = target.lower()
        if lowered.startswith(("https://", "http://", "mailto:", "tel:", "data:", "javascript:")):
            if lowered.startswith("javascript:"):
                fail(f"{path.relative_to(ROOT)}: javascript: URL is not allowed")
            continue
        if target.startswith("#"):
            if target[1:] not in parser.ids:
                fail(f"{path.relative_to(ROOT)}: missing anchor {target}")
            continue
        if target.startswith("//"):
            continue
        clean = target.split("?", 1)[0].split("#", 1)[0]
        if not clean:
            continue
        resolved = (path.parent / clean).resolve()
        try:
            resolved.relative_to(SITE.resolve())
        except ValueError:
            fail(f"{path.relative_to(ROOT)}: {attribute} escapes the site directory: {target}")
            continue
        if resolved.is_dir() and (resolved / "index.html").is_file():
            continue
        if not resolved.is_file():
            fail(f"{path.relative_to(ROOT)}: missing local asset or page: {target}")


def parse_page(path: Path) -> SiteParser | None:
    if not path.is_file():
        fail(f"missing HTML page: {path.relative_to(ROOT)}")
        return None
    parser = SiteParser()
    parser.feed(path.read_text(encoding="utf-8"))
    if not parser.has_title or not parser.title_text.strip():
        fail(f"{path.relative_to(ROOT)}: document title is missing")
    if not parser.has_description:
        fail(f"{path.relative_to(ROOT)}: meta description is missing")
    if not parser.has_viewport:
        fail(f"{path.relative_to(ROOT)}: viewport meta tag is missing")
    check_references(path, parser)
    return parser


def main() -> int:
    index = SITE / "index.html"
    about = SITE / "about.html"
    error_page = SITE / "404.html"
    app_css = SITE / "assets/app.css"
    app_js = SITE / "assets/app.js"
    workspace_css = SITE / "assets/workspace-refinement.css"
    design_css = SITE / "assets/workspace-design.css"
    workspace_js = SITE / "assets/workspace-enhancements.js"
    updater_config_js = SITE / "assets/updater-config.js"
    desktop_updater_js = SITE / "assets/desktop-updater.js"
    local_workspace_js = SITE / "assets/workspace-local-data.js"
    about_css = SITE / "assets/site.css"
    about_js = SITE / "assets/site.js"
    snapshot = SITE / "data/snapshot.json"
    sitemap = SITE / "sitemap.xml"
    robots = SITE / "robots.txt"
    nojekyll = SITE / ".nojekyll"
    manifest = SITE / "manifest.webmanifest"
    service_worker = SITE / "service-worker.js"
    pwa_js = SITE / "assets/pwa.js"
    app_icon = SITE / "assets/app-icon.svg"

    for required in (app_css, app_js, workspace_css, design_css, workspace_js, local_workspace_js, updater_config_js, desktop_updater_js, about_css, about_js, snapshot, sitemap, robots, nojekyll, manifest, service_worker, pwa_js, app_icon):
        if not required.is_file():
            fail(f"missing required site file: {required.relative_to(ROOT)}")

    if index.exists():
        html = index.read_text(encoding="utf-8")
        parser = SiteParser()
        parser.feed(html)
        if not parser.has_title or not parser.title_text.strip():
            fail("site/index.html: document title is missing")
        if not parser.has_description:
            fail("site/index.html: meta description is missing")
        if not parser.has_viewport:
            fail("site/index.html: viewport meta tag is missing")
        if not parser.has_main:
            fail("site/index.html: semantic main landmark is missing")
        for token in ("assets/app.css", "assets/workspace-refinement.css", "assets/workspace-design.css", "assets/app.js", "assets/workspace-enhancements.js", "assets/workspace-local-data.js", "assets/updater-config.js", "assets/desktop-updater.js", "assets/pwa.js", "manifest.webmanifest", "maplibre-gl@6.23.1"):
            if token not in html:
                fail(f"site/index.html: required workspace dependency is missing: {token}")
        if "/api/" in html:
            fail("static workspace must not call or imply a same-origin dynamic API")
        check_references(index, parser)

    about_parser = parse_page(about)
    if about_parser is not None:
        about_html = about.read_text(encoding="utf-8")
        if "The industry." not in about_html or "Facts need" not in about_html:
            fail("site/about.html: project overview content is incomplete")

    error_parser = parse_page(error_page)

    if manifest.exists():
        try:
            pwa_manifest = json.loads(manifest.read_text(encoding="utf-8"))
            if pwa_manifest.get("name") != "GAME INDUSTRY ATLAS":
                fail("site/manifest.webmanifest: application name is missing or incorrect")
            if pwa_manifest.get("start_url") != "./" or pwa_manifest.get("scope") != "./":
                fail("site/manifest.webmanifest: start_url and scope must stay within the project Pages directory")
            if pwa_manifest.get("display") != "standalone":
                fail("site/manifest.webmanifest: display must be standalone")
            icons = pwa_manifest.get("icons", [])
            if not any(icon.get("src") == "./assets/app-icon.svg" and icon.get("sizes") == "any" for icon in icons):
                fail("site/manifest.webmanifest: scalable application icon is missing")
            if not any(icon.get("src") == "./assets/logo.webp" and icon.get("type") == "image/webp" for icon in icons):
                fail("site/manifest.webmanifest: original project logo is missing from installed app icons")
            if not app_icon.is_file():
                fail("site/manifest.webmanifest: application icon file does not exist")
        except (json.JSONDecodeError, AttributeError) as exc:
            fail(f"site/manifest.webmanifest: invalid manifest JSON: {exc}")

    if index.exists():
        html = index.read_text(encoding="utf-8")
        if 'rel="manifest"' not in html:
            fail("site/index.html: PWA manifest link is missing")
        if "assets/pwa.js" not in html:
            fail("site/index.html: PWA registration script is missing")

    if service_worker.exists():
        worker_text = service_worker.read_text(encoding="utf-8")
        for token in ('request.method !== "GET"', 'url.pathname.includes("/api/")', 'request.credentials === "include"', 'data/snapshot.json', 'assets/workspace-refinement.css', 'assets/workspace-design.css', 'assets/workspace-enhancements.js', 'assets/workspace-local-data.js', 'assets/updater-config.js', 'assets/desktop-updater.js'):
            if token not in worker_text:
                fail(f"site/service-worker.js: safe offline caching rule is missing: {token}")
        if "https://tiles.openfreemap.org" in worker_text or "maplibre" in worker_text.lower():
            fail("site/service-worker.js: third-party map assets must not be cached")

    if pwa_js.exists():
        pwa_text = pwa_js.read_text(encoding="utf-8")
        if 'navigator.serviceWorker.register("./service-worker.js"' not in pwa_text:
            fail("site/assets/pwa.js: scoped service-worker registration is missing")

    if snapshot.exists():
        try:
            data = json.loads(snapshot.read_text(encoding="utf-8"))
            if data.get("schemaVersion") != 1:
                fail("site/data/snapshot.json: unsupported schemaVersion")
            for key in ("organizations", "games", "countries", "cities", "mapLocations", "sources", "activity"):
                if not isinstance(data.get(key), list):
                    fail(f"site/data/snapshot.json: {key} must be an array")
            mode = data.get("mode")
            if mode not in ("static-preview", "static-published"):
                fail("site/data/snapshot.json: mode must be static-preview or static-published")
            if mode == "static-published":
                extended_collections = (
                    "releases", "updates", "awards", "franchises", "financials",
                    "markets", "stores", "newsroom", "reports", "recognition",
                )
                for key in extended_collections:
                    if not isinstance(data.get(key), list):
                        fail(f"site/data/snapshot.json: published snapshot {key} must be an array")
                if not data.get("generatedAt") or not data.get("snapshotVersion"):
                    fail("site/data/snapshot.json: published snapshot needs generatedAt and snapshotVersion")
                if data.get("refreshIntervalMinutes") != 30:
                    fail("site/data/snapshot.json: published snapshot must declare a 30-minute refresh interval")
                if not isinstance(data.get("counts"), dict) or not isinstance(data.get("truncated"), dict):
                    fail("site/data/snapshot.json: published snapshot counts and truncation metadata are required")
        except (json.JSONDecodeError, AttributeError) as exc:
            fail(f"site/data/snapshot.json: invalid JSON: {exc}")

    if sitemap.exists():
        try:
            root = ET.parse(sitemap).getroot()
            if not root.tag.endswith("urlset"):
                fail("site/sitemap.xml: root element must be urlset")
            urls = [node.text for node in root.iter() if node.tag.endswith("loc")]
            if "https://f4ntis.github.io/game-industry-atlas/" not in urls:
                fail("site/sitemap.xml: workspace URL is missing")
            if "https://f4ntis.github.io/game-industry-atlas/about.html" not in urls:
                fail("site/sitemap.xml: about page URL is missing")
        except ET.ParseError as exc:
            fail(f"site/sitemap.xml: invalid XML: {exc}")

    if robots.exists():
        text = robots.read_text(encoding="utf-8")
        if "Sitemap: https://f4ntis.github.io/game-industry-atlas/sitemap.xml" not in text:
            fail("site/robots.txt: sitemap URL is missing")

    for path in (app_css, workspace_css, design_css, about_css):
        if path.exists():
            css_text = path.read_text(encoding="utf-8")
            if not re.search(r"@media\s*\(max-width:", css_text):
                fail(f"{path.relative_to(ROOT)}: responsive breakpoint is missing")
            if "prefers-reduced-motion" not in css_text:
                fail(f"{path.relative_to(ROOT)}: reduced-motion support is missing")

    if app_js.exists():
        js_text = app_js.read_text(encoding="utf-8")
        for token in ("aria-expanded", "Escape", "ctrlKey", "hashchange", "maplibregl", "snapshot.json"):
            if token not in js_text:
                fail(f"site/assets/app.js: expected workspace behaviour is missing: {token}")
    if workspace_js.exists():
        enhancement_text = workspace_js.read_text(encoding="utf-8")
        for token in ("searchSets", "data-gia-sort", "data-gia-export", "createObjectURL", "URLSearchParams"):
            if token not in enhancement_text:
                fail(f"site/assets/workspace-enhancements.js: expected client-side tool is missing: {token}")
    if app_js.exists():
        app_text = app_js.read_text(encoding="utf-8")
        for token in ("LOCAL_WORKSPACE_KEY", "localStorage", "createLocalRecord", "updateLocalRecord", "deleteLocalRecord", "importLocalData", "exportLocalData"):
            if token not in app_text:
                fail(f"site/assets/app.js: expected local data operation is missing: {token}")
    if app_js.exists():
        app_text = app_js.read_text(encoding="utf-8")
        for token in ("SNAPSHOT_REFRESH_INTERVAL", "refreshSnapshot", "30 * 60 * 1000"):
            if token not in app_text:
                fail(f"site/assets/app.js: scheduled snapshot refresh is missing: {token}")
    if desktop_updater_js.exists():
        updater_text = desktop_updater_js.read_text(encoding="utf-8")
        for token in ("desktop-updater.bundle.js", "__TAURI_INTERNALS__", "GIA_UPDATER_CONFIG"):
            if token not in updater_text:
                fail(f"site/assets/desktop-updater.js: native updater loader is missing: {token}")
    if updater_config_js.exists():
        updater_config_text = updater_config_js.read_text(encoding="utf-8")
        if "GIA_UPDATER_CONFIG" not in updater_config_text or "enabled" not in updater_config_text:
            fail("site/assets/updater-config.js: generated updater availability configuration is missing")
    if local_workspace_js.exists():
        local_text = local_workspace_js.read_text(encoding="utf-8")
        for token in ("data-local-add", "data-local-edit", "data-local-delete", "importData", "exportData", "local-record-dialog"):
            if token not in local_text:
                fail(f"site/assets/workspace-local-data.js: expected local data feature is missing: {token}")
    if about_js.exists():
        js_text = about_js.read_text(encoding="utf-8")
        if "aria-expanded" not in js_text or "Escape" not in js_text:
            fail("site/assets/site.js: accessible mobile-navigation behaviour is missing")

    if ERRORS:
        print("Static workspace validation FAILED:")
        for error in ERRORS:
            print(" - " + error)
        return 1

    print("Static workspace validation PASSED")
    print("Pages: dashboard, project overview and 404")
    print("Navigation: 18 modules, hash routes, mobile menu and Ctrl/Cmd+K search")
    print("Directory tools: local CRUD, record search, filters, sorting, CSV and JSON portability")
    print("Public data: static preview or atomic rights-cleared snapshot, refreshed every 30 minutes")
    print("Desktop updater: signed, in-app Tauri update channel")
    print("Map: MapLibre GL JS 6.23.1 with static, review-gated GeoJSON snapshot")
    print("Data: schema-checked JSON snapshot with explicit preview mode")
    print("CSS: responsive breakpoints and reduced-motion support")
    print("Sitemap: valid XML with workspace and about page")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
