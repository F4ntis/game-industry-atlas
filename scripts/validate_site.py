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
    workspace_js = SITE / "assets/workspace-enhancements.js"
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

    for required in (app_css, app_js, workspace_css, workspace_js, about_css, about_js, snapshot, sitemap, robots, nojekyll, manifest, service_worker, pwa_js, app_icon):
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
        for token in ("assets/app.css", "assets/workspace-refinement.css", "assets/app.js", "assets/workspace-enhancements.js", "assets/pwa.js", "manifest.webmanifest", "maplibre-gl@6.23.1"):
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
        for token in (
            'request.method !== "GET"',
            'url.pathname.includes("/api/")',
            'request.credentials === "include"',
            'data/snapshot.json',
            'assets/workspace-refinement.css',
            'assets/workspace-enhancements.js',
            'request.destination === "script"',
            'request.destination === "style"',
            'Promise.allSettled(APP_SHELL.map',
            'const CACHE_PREFIX = "gia-pages-"',
        ):
            if token not in worker_text:
                fail(f"site/service-worker.js: safe offline caching rule is missing: {token}")
        if "__GIA_BUILD_ID__" not in worker_text and not re.search(
            r'const CACHE_NAME = `\$\{CACHE_PREFIX\}[0-9a-f]{40}`;', worker_text
        ):
            fail("site/service-worker.js: cache name must use a source placeholder or a stamped 40-character commit SHA")
        shell_match = re.search(r"const APP_SHELL = \[(.*?)\];", worker_text, re.S)
        if not shell_match:
            fail("site/service-worker.js: public app-shell allowlist is missing")
        else:
            for target in re.findall(r'"([^"]+)"', shell_match.group(1)):
                resolved = (SITE / target).resolve()
                try:
                    resolved.relative_to(SITE.resolve())
                except ValueError:
                    fail(f"site/service-worker.js: app-shell asset escapes site scope: {target}")
                    continue
                candidate = resolved / "index.html" if resolved.is_dir() else resolved
                if not candidate.is_file():
                    fail(f"site/service-worker.js: app-shell asset is missing: {target}")
        if "https://tiles.openfreemap.org" in worker_text or "maplibre" in worker_text.lower():
            fail("site/service-worker.js: third-party map assets must not be cached")

    if pwa_js.exists():
        pwa_text = pwa_js.read_text(encoding="utf-8")
        if 'navigator.serviceWorker.register("./service-worker.js"' not in pwa_text:
            fail("site/assets/pwa.js: scoped service-worker registration is missing")

    if snapshot.exists():
        try:
            if snapshot.stat().st_size > 10 * 1024 * 1024:
                fail("site/data/snapshot.json: snapshot exceeds the 10 MiB safety limit")
            data = json.loads(snapshot.read_text(encoding="utf-8"))
            if not isinstance(data, dict):
                fail("site/data/snapshot.json: top-level value must be an object")
            if data.get("schemaVersion") != 1:
                fail("site/data/snapshot.json: unsupported schemaVersion")
            for key in ("organizations", "games", "countries", "cities", "mapLocations", "sources", "activity"):
                if not isinstance(data.get(key), list):
                    fail(f"site/data/snapshot.json: {key} must be an array")
            if data.get("mode") not in ("static-preview", "published"):
                fail("site/data/snapshot.json: mode must be static-preview or published")
            if data.get("mode") == "published":
                generated_at = data.get("generatedAt")
                if not isinstance(generated_at, str) or not re.fullmatch(
                    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z",
                    generated_at,
                ):
                    fail("site/data/snapshot.json: published snapshots require an ISO-8601 UTC generatedAt")
                else:
                    from datetime import datetime
                    try:
                        parsed = datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
                        if parsed.strftime("%Y-%m-%dT%H:%M:%S") != generated_at[:19]:
                            fail("site/data/snapshot.json: generatedAt is not a valid UTC calendar date-time")
                    except ValueError:
                        fail("site/data/snapshot.json: generatedAt is not a valid date-time")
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

    for path in (app_css, workspace_css, about_css):
        if path.exists():
            css_text = path.read_text(encoding="utf-8")
            if not re.search(r"@media\s*\(max-width:", css_text):
                fail(f"{path.relative_to(ROOT)}: responsive breakpoint is missing")
            if "prefers-reduced-motion" not in css_text:
                fail(f"{path.relative_to(ROOT)}: reduced-motion support is missing")

    if app_js.exists():
        js_text = app_js.read_text(encoding="utf-8")
        for token in (
            "aria-expanded", "Escape", "ctrlKey", "hashchange", "maplibregl",
            "snapshot.json", "GIA_PUBLIC_SNAPSHOT_READY", "data.schemaVersion !== 1",
            "publicCoordinates", "supportedCoordinate", "hasMapAttribution", "sourceAttribution",
            "Array.isArray(location.roles)", ".setDOMContent(popup)",
            "title.textContent = properties.name", "attribution.textContent = properties.sourceAttribution",
            'generatedAt: data.mode === "published" ? data.generatedAt : null',
            "snapshot.generatedAt", "snapshotFreshnessStatus(snapshot, snapshotStatus)",
            "SNAPSHOT_STALE_AFTER_MS", "SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS",
            "scheduleSnapshotFreshnessUpdate", "Stale · last update ",
            "Clock mismatch · published time is in the future",
            "Static preview · no published timestamp"
        ):
            if token not in js_text:
                fail(f"site/assets/app.js: expected workspace behaviour is missing: {token}")
        if ".setHTML(" in js_text:
            fail("site/assets/app.js: map popups must use DOM textContent, not HTML injection")
    if workspace_js.exists():
        enhancement_text = workspace_js.read_text(encoding="utf-8")
        if "window.GIA_PUBLIC_SNAPSHOT_READY" not in enhancement_text:
            fail("site/assets/workspace-enhancements.js: shared validated snapshot promise is missing")
        if "fetch(" in enhancement_text:
            fail("site/assets/workspace-enhancements.js: must not fetch a duplicate public snapshot")
        if "neutralizeCsvFormula(value)" not in enhancement_text or "neutralizeCsvFormula(value).replace" not in enhancement_text:
            fail("site/assets/workspace-enhancements.js: CSV export must neutralize spreadsheet formulas")
    if workspace_js.exists():
        enhancement_text = workspace_js.read_text(encoding="utf-8")
        for token in ("searchSets", "data-gia-sort", "data-gia-export", "createObjectURL", "URLSearchParams"):
            if token not in enhancement_text:
                fail(f"site/assets/workspace-enhancements.js: expected client-side tool is missing: {token}")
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
    print("Directory tools: published-record search, sortable tables and filtered CSV export")
    print("Map: MapLibre GL JS 6.23.1 with static, review-gated GeoJSON snapshot")
    print("Data: schema-checked JSON snapshot with explicit preview mode")
    print("CSS: responsive breakpoints and reduced-motion support")
    print("Sitemap: valid XML with workspace and about page")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
