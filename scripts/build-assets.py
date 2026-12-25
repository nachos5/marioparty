#!/usr/bin/env python3
"""Shrink the full-size 2018 artwork in originals/ into client/assets/.

Only needed when the artwork changes. Requires Pillow.
Usage: python3 scripts/build-assets.py [source folder]
"""
import sys
from pathlib import Path
from PIL import Image, PngImagePlugin

# Some of the original PNGs carry very large metadata chunks.
PngImagePlugin.MAX_TEXT_CHUNK = 64 * 1024 * 1024

ROOT = Path(__file__).resolve().parent.parent
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "originals"
TARGET = ROOT / "client" / "assets"

# output name: (source file, size). None keeps the size, because the sprite
# sheets are cut up by pixel coordinates in client/js/assets.js.
IMAGES = {
    "page": ("mainBackground4.jpg", None),
    "sky": ("superMarioBackground.jpg", None),
    "arena": ("superMarioBackground2.png", None),
    "map": ("superMarioBackground4.png", None),
    "tiles": ("spaces3.png", None),
    "tokens": ("marioPartyTiles.png", None),
    "font": ("FontPixels.png", None),
    "numbers": ("marioNumbers.png", None),
    "coins": ("marioCoinAnimation.png", None),
    "finish": ("finishLine.png", None),
    "floorBlue": ("marioBlockBlue.png", None),
    "floorRed": ("marioBlockRed.png", None),
    "bowser": ("marioPartyTilesBowser.png", None),
    "warpGreen": ("WarpPipeGreen.png", None),
    "warpRed": ("RedWarpPipeRed.png", None),
    "arrow": ("marioArrow.png", None),
    "podium": ("marioPodium.png", None),
    "keyA": ("controlsA.png", None),
    "keyD": ("controlsD.png", None),
    "keyEsc": ("controlsEsc.png", None),
    "mouse": ("controlsMouse1.png", None),
    "keySpace": ("controlsSpacebar.png", (800, 128)),
    "brick": ("Brick_Block.png", (128, 128)),
    "pipeBlue": ("NSMBU-Blue_Pipe.png", (120, 900)),
    "pipeGreen": ("NSMBU-Green_Pipe.png", (120, 900)),
    "pipeRed": ("NSMBU-Red_Pipe.png", (120, 900)),
    "pipeYellow": ("NSMBU-Yellow_Pipe.png", (120, 900)),
    "frameEnd": ("superMarioWorldPipeTop.png", (92, 111)),
    "frameMid": ("superMarioWorldPipeMid.png", (92, 111)),
    "logo": ("Mario_Party_logo.png", (1200, 189)),
    "star": ("marioStarHiRes.png", (256, 244)),
    "block": ("marioBlock.png", (192, 192)),
    "bullet": ("bulletBillHiRes.png", (192, 192)),
    "ready": ("greenReady.png", (387, 304)),
    "readyOn": ("cyanReady.png", (387, 304)),
    "yes": ("greenYesButton.png", (387, 304)),
    "no": ("greenNoButton.png", (387, 304)),
}
IMAGES |= {f"die{n}": (f"diceBlock{n}.png", (200, 200)) for n in range(11)}
IMAGES |= {
    f"pick{name}": (f"selection{name}.png", (210, 300))
    for name in ["Mario", "PinkPeach", "Yoshi", "Wario", "PaleToad", "Luigi",
                 "YellowPeach", "Waluigi", "PinkToad", "Bowserjr", "Boo"]
}

TARGET.mkdir(parents=True, exist_ok=True)
for name, (source, size) in IMAGES.items():
    image = Image.open(SOURCE / source)
    image = image.convert("RGB" if source.endswith(".jpg") else "RGBA")
    if size:
        image = image.resize(size, Image.LANCZOS)
    # Sprite sheets are stored exactly; big pictures can afford a little loss.
    lossless = size is None and image.mode == "RGBA" and image.width < 1000
    image.save(TARGET / f"{name}.webp", lossless=lossless, quality=88, method=6)
total = sum(f.stat().st_size for f in TARGET.glob("*.webp"))
print(f"{len(IMAGES)} images, {total / 1024:.0f} KB")
