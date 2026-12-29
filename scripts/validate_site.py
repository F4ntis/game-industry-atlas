#!/usr/bin/env python3
"""Validate the static GitHub Pages project website without third-party packages."""
from __future__ import annotations

from html.parser import HTMLParser
from pathlib import Path
import re
import sys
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
        if "id" in values and values["id"]:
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
        if target.startswith(("https://", "http://", "mailto:", "tel:", "data:", "javascript:")):
            if target.lower().startswith("javascript:"):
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


def main() -> int:
    index = SITE / "index.html"
    css = SITE / "assets/site.css"
    js = SITE / "assets/site.js"
    error_page = SITE / "404.html"
    sitemap = SITE / "sitemap.xml"
    robots = SITE / "robots.txt"

    for required in (index, css, js, error_page, sitemap, robots):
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
        for heading in ("The industry.", "Mapped.", "Facts need", "Two deployments. One project."):
            if heading not in html:
                fail(f"site/index.html: expected content missing: {heading}")
        if "/api/" in html:
            fail("static project site must not call or imply its own dynamic API")
        check_references(index, parser)

    if error_page.exists():
        parser = SiteParser()
        parser.feed(error_page.read_text(encoding="utf-8"))
        check_references(error_page, parser)

    if sitemap.exists():
        try:
            root = ET.parse(sitemap).getroot()
            if not root.tag.endswith("urlset"):
                fail("site/sitemap.xml: root element must be urlset")
        except ET.ParseError as exc:
            fail(f"site/sitemap.xml: invalid XML: {exc}")

    if robots.exists():
        text = robots.read_text(encoding="utf-8")
        if "Sitemap: https://f4ntis.github.io/game-industry-atlas/sitemap.xml" not in text:
            fail("site/robots.txt: sitemap URL is missing")

    if css.exists():
        css_text = css.read_text(encoding="utf-8")
        if not re.search(r"@media\s*\(max-width:", css_text):
            fail("site/assets/site.css: responsive breakpoint is missing")
        if "prefers-reduced-motion" not in css_text:
            fail("site/assets/site.css: reduced-motion support is missing")

    if js.exists():
        js_text = js.read_text(encoding="utf-8")
        if "aria-expanded" not in js_text or "Escape" not in js_text:
            fail("site/assets/site.js: accessible mobile-navigation behaviour is missing")

    if ERRORS:
        print("Static site validation FAILED:")
        for error in ERRORS:
            print(" - " + error)
        return 1

    print("Static site validation PASSED")
    print("HTML pages: 2")
    print("CSS: responsive breakpoints and reduced-motion support")
    print("JavaScript: accessible mobile navigation")
    print("Sitemap: valid XML")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
