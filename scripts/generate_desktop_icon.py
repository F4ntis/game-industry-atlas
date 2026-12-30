#!/usr/bin/env python3
"""Generate the Windows app icon from the exact project logo asset."""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "product" / "assets" / "game-industry-atlas-logo.webp"
OUTPUT = ROOT / "apps" / "desktop" / "src-tauri" / "icons" / "icon.ico"
SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def main() -> None:
    if not SOURCE.is_file():
        raise FileNotFoundError(f"Project logo not found: {SOURCE}")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)

    with Image.open(SOURCE) as opened:
        logo = opened.convert("RGBA")
    if logo.width < 1 or logo.height < 1:
        raise ValueError("Project logo has invalid dimensions.")

    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    resized = ImageOps.contain(logo, (480, 480), method=Image.Resampling.LANCZOS)
    offset = ((512 - resized.width) // 2, (512 - resized.height) // 2)
    canvas.alpha_composite(resized, offset)
    canvas.save(OUTPUT, format="ICO", sizes=SIZES)

    with Image.open(OUTPUT) as generated:
        if generated.format != "ICO":
            raise RuntimeError("The generated desktop icon is not a valid ICO file.")
    print(f"Generated {OUTPUT.relative_to(ROOT)} from {SOURCE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
