#!/usr/bin/env python3
"""Validate GAME INDUSTRY ATLAS documentation and repository assets."""
from __future__ import annotations

import hashlib
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = ROOT / "docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md"
LOGO = ROOT / "docs/product/assets/game-industry-atlas-logo.webp"
README_ILLUSTRATIONS = [
    "docs/product/assets/gia-platform-architecture.svg",
    "docs/product/assets/gia-evidence-workflow.svg",
]
REQUIRED = [
    "README.md", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md",
    "DATA_LICENSES.md", "ASSET_REGISTER.md", "THIRD_PARTY_NOTICES.md",
    "CHANGELOG.md", ".env.example", "docker-compose.yml",
    ".github/workflows/docs-check.yml", ".github/workflows/web-checks.yml",
    ".github/workflows/wikidata-discovery.yml",
    "docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md",
    "docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md",
    "docs/product/assets/gia-platform-architecture.svg",
    "docs/product/assets/gia-evidence-workflow.svg",
    "docs/engineering/DATABASE_FOUNDATION.md", "docs/engineering/DIRECTORY_API.md",
    "docs/engineering/WORLD_MAP.md",
    "docs/engineering/GITHUB_PAGES.md",
    "docs/engineering/WINDOWS_DESKTOP_APP.md",
    "docs/engineering/DESKTOP_LIVE_RUNTIME.md",
    "docs/product/V1.0_RELEASE_CRITERIA.md",
    "Dockerfile",
    ".dockerignore",
    "docker-compose.production.yml",
    "apps/web/public/desktop/updater-config.js",
    "apps/web/public/desktop/desktop-updater.js",
    "docs/engineering/WIKIDATA_DISCOVERY.md",
    "docs/engineering/CANDIDATE_REVIEW.md",
    "docs/engineering/OPERATIONS_DASHBOARD.md",
    "docs/engineering/INDUSTRY_MODULES.md",
    "docs/engineering/ENTITY_PROFILES.md",
    "docs/engineering/COUNTRY_REFERENCE_DATA.md",
    "docs/engineering/GAME_LINEAGE.md",
    "docs/engineering/NEWSROOM_EDITORIAL.md",
    "docs/engineering/SOURCE_GOVERNANCE.md",
    "docs/engineering/OFFICIAL_SITE_DISCOVERY.md",
    "docs/engineering/OFFICIAL_FIELD_PROPOSALS.md",
    "docs/engineering/AUTHENTICATION_AND_ACCESS.md",
    "docs/architecture/ADR-0011-newsroom-editorial-workflow.md",
    "docs/architecture/ADR-0016-source-policy-governance.md",
    "docs/architecture/ADR-0017-official-site-metadata-discovery.md",
    "docs/architecture/ADR-0018-official-field-proposal-workflow.md",
    "docs/architecture/ADR-0019-github-oauth-and-application-roles.md",
    "docs/architecture/ADR-0010-game-lineage-relations.md",
    "packages/database/src/game-lineage.ts",
    "apps/web/app/api/game-lineage/route.ts",
    "apps/web/app/(dashboard)/lineage-review/page.tsx",
    "apps/web/components/dashboard/game-lineage-review.tsx",
    "docs/architecture/ADR-0009-country-reference-data.md",
    "docs/architecture/ADR-0008-approved-candidate-publication.md",
    "docs/architecture/ADR-0007-protected-review-inbox.md",
    "docs/architecture/ADR-0005-interactive-world-map.md",
    "docs/architecture/ADR-0006-wikidata-discovery-inbox.md",
    "docs/architecture/ADR-0001-modular-monolith.md",
    "docs/architecture/ADR-0002-source-evidence-and-data-rights.md",
    "docs/architecture/ADR-0003-ai-is-not-source-of-truth.md",
    "docs/architecture/ADR-0004-postgis-and-sql-migrations.md",
    "packages/database/migrations/001_core.sql",
    "packages/database/migrations/002_industry_intelligence.sql",
    "packages/database/migrations/003_source_import_candidates.sql",
    "packages/database/migrations/004_franchise_graph.sql",
    "packages/database/migrations/005_candidate_publication.sql",
    "packages/database/migrations/006_country_reference_evidence.sql",
    "packages/database/migrations/007_game_lineage_relations.sql",
    "packages/database/migrations/008_news_editorial_events.sql",
    "packages/database/migrations/014_data_source_policy_governance.sql",
    "packages/database/migrations/015_official_page_discovery.sql",
    "packages/database/migrations/016_official_field_proposals.sql",
    "packages/database/migrations/017_user_accounts_and_roles.sql",
    "packages/database/migrations/018_news_editorial_actor_identity.sql",
    "packages/database/migrations/019_wikidata_candidate_review_identity.sql",
    "packages/database/src/newsroom-editorial.ts",
    "apps/web/app/api/news-editorial/route.ts",
    "apps/web/app/(dashboard)/newsroom-review/page.tsx",
    "apps/web/components/dashboard/newsroom-review.tsx",
    "packages/database/src/country-reference.ts",
    "packages/database/src/source-governance.ts",
    "packages/database/src/official-pages.ts",
    "packages/database/src/official-field-proposals.ts",
    "packages/database/src/user-access.ts",
    "apps/web/auth.ts",
    "apps/web/lib/api-auth.ts",
    "apps/web/app/api/access-control/route.ts",
    "apps/web/components/dashboard/access-control.tsx",
    "apps/web/app/api/official-field-proposals/route.ts",
    "apps/web/app/(dashboard)/field-proposals/page.tsx",
    "apps/web/components/dashboard/official-field-proposals.tsx",
    "packages/database/scripts/seed-countries.mjs",
    "packages/database/scripts/check-wikidata-source.mjs",
    "apps/worker/src/commands/official-site-discovery.ts",
    "apps/worker/src/connectors/official-sites/client.ts",
    "apps/worker/test/official-sites.test.mjs",
    "LICENSE",
]
ERRORS: list[str] = []


def fail(message: str) -> None:
    ERRORS.append(message)


def check_frontmatter(path: Path, text: str) -> None:
    if not text.startswith("---\n"):
        fail(f"{path.relative_to(ROOT)}: missing YAML frontmatter opener")
        return
    if "\n---\n" not in text[4:]:
        fail(f"{path.relative_to(ROOT)}: missing YAML frontmatter closer")
    if path == SPEC and 'version: "1.4.0"' not in text.split("\n---\n", 1)[0]:
        fail("Specification frontmatter version is not 1.4.0")


def check_fences(path: Path, text: str) -> None:
    fence = None
    start_line = None
    for number, line in enumerate(text.splitlines(), start=1):
        stripped = line.lstrip()
        if stripped.startswith(chr(96) * 3) or stripped.startswith("~~~"):
            marker = chr(96) if stripped.startswith(chr(96)) else "~"
            count = len(stripped) - len(stripped.lstrip(marker))
            if fence is None:
                fence, start_line = (marker, count), number
            elif marker == fence[0] and count >= fence[1]:
                fence, start_line = None, None
    if fence:
        fail(f"{path.relative_to(ROOT)}: unclosed code fence opened on line {start_line}")


def check_embeds(path: Path, text: str) -> None:
    for match in re.finditer(r"!\[\[([^\]]+)\]\]", text):
        target = match.group(1).split("|", 1)[0].split("#", 1)[0].strip()
        if not target:
            fail(f"{path.relative_to(ROOT)}: empty Obsidian embed")
            continue
        candidate = (path.parent / target).resolve()
        if not candidate.exists():
            fail(f"{path.relative_to(ROOT)}: missing embedded asset: {target}")


def check_readme_visuals() -> None:
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    for relative in README_ILLUSTRATIONS:
        path = ROOT / relative
        if 'src="' + relative + '"' not in readme and f"({relative})" not in readme:
            fail(f"README.md: illustration is not embedded: {relative}")
        try:
            svg_root = ET.parse(path).getroot()
            if not svg_root.tag.endswith("svg"):
                fail(f"{relative}: illustration root is not SVG")
        except (ET.ParseError, OSError) as exc:
            fail(f"{relative}: invalid SVG illustration: {exc}")


def main() -> int:
    check_readme_visuals()

    for rel in REQUIRED:
        if not (ROOT / rel).is_file():
            fail(f"missing required file: {rel}")

    for path in ROOT.rglob("*.md"):
        if any(part in {".git", "node_modules"} for part in path.parts):
            continue
        text = path.read_text(encoding="utf-8")
        if "\r" in text:
            fail(f"{path.relative_to(ROOT)}: CRLF/CR line endings found; use LF")
        check_fences(path, text)
        check_embeds(path, text)
        if path.name in {"GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md", "AUDYT_PRZED_IMPLEMENTACJĄ.md"}:
            check_frontmatter(path, text)

    if SPEC.exists():
        spec = SPEC.read_text(encoding="utf-8")
        for required in [
            "# 43. Audyt końcowy",
            "# 32. Stores & Distribution",
            "# 33. Internationalization",
            "# 34. Public Companies & Market Intelligence",
            "# 35. Awards & Recognition",
            "# 36. Game Announcements Discovery",
            "# 37. GIA Newsroom",
            "# 38. Monthly Industry Reports",
            "# 39. Live Data Operations",
            "# 40. Brand Identity & Logo",
            "# 41. GitHub Operations",
            "legal_entities",
            "organization_units",
            "DATA_LICENSES.md",
        ]:
            if required not in spec:
                fail(f"specification missing required term/section: {required}")
        if "DATA_LICENSE.md" in spec:
            fail("legacy singular DATA_LICENSE.md reference remains")

    if LOGO.exists():
        try:
            from PIL import Image
            im = Image.open(LOGO)
            if im.size != (128, 128) or im.mode != "RGBA" or im.format != "WEBP":
                fail(f"unexpected logo metadata: {im.format} {im.size} {im.mode}")
            logo_hash = hashlib.sha256(LOGO.read_bytes()).hexdigest()
            if logo_hash != "0ef0d26d234ed1b087b1d5d2f7620b597eed4517dad23b05e5601a8ac45dee11":
                fail(f"unexpected logo SHA-256: {logo_hash}")
            if LOGO.stat().st_size != 2856:
                fail(f"unexpected logo size: {LOGO.stat().st_size}")
        except ImportError:
            pass
        except Exception as exc:
            fail(f"cannot inspect logo: {exc}")

    env = (ROOT / ".env.example").read_text(encoding="utf-8")
    allowed_local_values = {
        "DATABASE_URL=postgresql://gia:gia_local_dev_only@localhost:5432/gia_dev",
        "DATABASE_SSL=false",
        "POSTGRES_PASSWORD=gia_local_dev_only",
        "NEXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/dark",
        "AUTH_TRUST_HOST=false",
    }
    for line in env.splitlines():
        if re.search(r"=(?!$).+", line) and not line.startswith("#") and line not in allowed_local_values:
            fail(".env.example contains an unexpected populated value; only local development defaults are allowed")

    if ERRORS:
        print("Documentation validation FAILED:")
        for error in ERRORS:
            print(f" - {error}")
        return 1
    print("Documentation validation PASSED")
    print(f"Root: {ROOT}")
    print(f"Markdown files: {len(list(ROOT.rglob('*.md')))}")
    print(f"Specification bytes: {SPEC.stat().st_size if SPEC.exists() else 0}")
    print(f"Logo SHA-256: {hashlib.sha256(LOGO.read_bytes()).hexdigest() if LOGO.exists() else 'missing'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
