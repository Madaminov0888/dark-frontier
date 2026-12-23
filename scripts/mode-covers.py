"""Builds the game mode covers from approved scenes and portraits, and adds them to the manifest.

usage: python3 scripts/mode-covers.py PROTOTYPE_SITE STYLE_SAMPLE_ASSETS

Needs Pillow. Run it after sync-art.py.
"""

import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

OUT = Path(__file__).parent.parent / "apps/mini-app/public"
SIZE = (840, 480)
INK, BONE, PAPER = (20, 13, 13), (240, 221, 192), (185, 154, 120)
RED, RED_LIGHT = (73, 20, 18), (198, 91, 53)
BLUE, BLUE_LIGHT = (23, 50, 79), (79, 143, 196)


def cut(image: Image.Image, box: tuple[int, int, int, int], size: tuple[int, int]) -> Image.Image:
    return image.convert("RGB").crop(box).resize(size, Image.LANCZOS)


def rough(points: list[tuple[float, float]], step: int = 18, jitter: float = 4) -> list[tuple[float, float]]:
    """A hand-cut edge along the points."""
    out = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        count = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) / step))
        for i in range(count):
            t = i / count
            out.append((x0 + (x1 - x0) * t + random.uniform(-jitter, jitter), y0 + (y1 - y0) * t + random.uniform(-jitter, jitter)))
    return [*out, points[-1]]


def tone(image: Image.Image, dark: tuple[int, int, int], light: tuple[int, int, int], amount: float) -> Image.Image:
    grey = ImageOps.autocontrast(image.convert("L"))
    return Image.blend(image, ImageOps.colorize(grey, INK, BONE, mid=light if amount > 0.5 else dark), amount)


def blood_feud(portraits: Path) -> Image.Image:
    width, height = SIZE
    left = cut(Image.open(portraits / "portrait-silas.webp"), (40, 80, 760, 768), (500, 478))
    right = cut(Image.open(portraits / "portrait-iris.webp"), (40, 80, 760, 768), (500, 478))
    red, blue = Image.new("RGB", SIZE, INK), Image.new("RGB", SIZE, INK)
    red.paste(tone(left, RED, RED_LIGHT, 0.6), (-40, 1))
    blue.paste(tone(right, BLUE, BLUE_LIGHT, 0.6), (width - 460, 1))
    edge = rough([(470, 0), (370, height)])
    mask = Image.new("L", SIZE, 0)
    ImageDraw.Draw(mask).polygon([(0, 0), *edge, (0, height)], fill=255)
    cover = Image.composite(red, blue, mask)
    draw = ImageDraw.Draw(cover)
    draw.line(edge, fill=INK, width=20)
    draw.line(edge, fill=BONE, width=5)
    return cover


def most_wanted(site: Path, portraits: Path, font: Path) -> Image.Image:
    cover = cut(Image.open(site / "town.webp"), (0, 330, 1000, 902), SIZE)
    cover = Image.blend(cover, Image.new("RGB", SIZE, INK), 0.45)
    poster = Image.new("RGB", (330, 440), PAPER)
    draw = ImageDraw.Draw(poster)
    for _ in range(2600):
        x, y = random.randrange(330), random.randrange(440)
        draw.point((x, y), fill=random.choice([(160, 128, 96), (205, 176, 140)]))
    face = cut(Image.open(portraits / "portrait-undertaker.webp"), (90, 60, 710, 680), (250, 250))
    poster.paste(ImageOps.colorize(ImageOps.autocontrast(face.convert("L")), INK, PAPER, mid=(110, 72, 50)), (40, 104))
    draw.rectangle((38, 102, 291, 355), outline=INK, width=4)
    draw.text((165, 56), "WANTED", font=ImageFont.truetype(str(font), 62), fill=INK, anchor="mm")
    draw.text((165, 392), "DEAD OR ALIVE", font=ImageFont.truetype(str(font), 28), fill=INK, anchor="mm")
    sheet = Image.new("L", poster.size, 0)
    ImageDraw.Draw(sheet).polygon(rough([(5, 5), (325, 5), (325, 435), (5, 435), (5, 5)], 14, 4), fill=255)
    poster = poster.convert("RGBA")
    poster.putalpha(sheet)
    poster = poster.rotate(3, expand=True, resample=Image.BICUBIC)
    shadow = Image.new("RGBA", poster.size, (*INK, 0))
    shadow.putalpha(poster.getchannel("A").filter(ImageFilter.GaussianBlur(5)))
    at = ((SIZE[0] - poster.width) // 2, (SIZE[1] - poster.height) // 2)
    cover.paste(shadow, (at[0] + 9, at[1] + 9), shadow)
    cover.paste(poster, at, poster)
    return cover


def restless_dead(site: Path) -> Image.Image:
    cover = cut(Image.open(site / "pack-canyon.webp"), (0, 260, 720, 671), SIZE)
    # The rider from the results screen, seen through and paler than the moon.
    rider = Image.open(site / "dusk.webp").convert("L").crop((350, 225, 540, 830))
    shape = rider.point(lambda v: 255 if v < 92 else 0).filter(ImageFilter.MedianFilter(7)).resize((126, 401), Image.LANCZOS)
    # The dark sky beside the crown of the hat is not part of the rider.
    ImageDraw.Draw(shape).rectangle((0, 0, 126, 8), fill=0)
    for box in ((0, 0, 36, 24), (84, 0, 126, 24)):
        ImageDraw.Draw(shape).rectangle(box, fill=0)
    fade = Image.linear_gradient("L").resize(shape.size).point(lambda v: 215 if v < 130 else max(0, 215 - (v - 130) * 2))
    ghost = Image.new("L", SIZE, 0)
    ghost.paste(Image.composite(fade, Image.new("L", shape.size, 0), shape), (330, 50))
    glow = ghost.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(v * 0.7))
    cover.paste(Image.new("RGB", SIZE, (201, 173, 143)), (0, 0), glow)
    cover.paste(Image.new("RGB", SIZE, BONE), (0, 0), ghost)
    return cover


def main() -> None:
    site, portraits = Path(sys.argv[1]) / "assets", Path(sys.argv[2])
    font = next(Path(__file__).parent.parent.glob("**/rye-latin-400-normal.woff2"))
    random.seed(7)
    covers = {
        "classic": cut(Image.open(site / "town.webp"), (0, 520, 1000, 1091), SIZE),
        "blood_feud": blood_feud(portraits),
        "last_standing": cut(Image.open(site / "dusk.webp"), (0, 190, 900, 704), SIZE),
        "most_wanted": most_wanted(site, portraits, font),
        "restless_dead": restless_dead(site),
    }
    path = OUT / "assets-manifest.json"
    manifest = json.loads(path.read_text())
    for mode, image in covers.items():
        key = f"mode-{mode}"
        image.save(OUT / f"assets/{key}.webp", quality=80, method=5)
        manifest["assets"][key] = {
            "path": f"assets/{key}.webp", "category": "background", "width": image.width, "height": image.height,
            "format": "webp", "transparent": False, "use": "lobby",
            "source": "Original, drawn in code for this project",
        }
    path.write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
