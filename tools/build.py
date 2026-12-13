"""Build the offline edition of 湖上晚归 from the repository files."""
import argparse
from base64 import b64encode
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
OUTPUT = ROOT / "index.html"


def data_url(name, mime):
    data = b64encode((ASSETS / name).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def refresh_font(text):
    from fontTools import subset

    font = subset.load_font(str(ASSETS / "brush.ttf"), subset.Options())
    font.recalcTimestamp = False
    chars = subset.Subsetter()
    chars.populate(text=text)
    chars.subset(font)
    font.save(str(ASSETS / "type.ttf"))


def build(refresh=False):
    template = (ROOT / "src/scene.html").read_text("utf-8")
    code = (ROOT / "src/world.js").read_text("utf-8")
    if refresh:
        refresh_font(template + code)

    files = {k: data_url(k + ".png", "image/png")
             for k in ("cover", "lake", "home", "bow", "shore")}
    for key, name in [("wall", "stone_brick_wall_001"), ("rock", "rock_face_03"),
                      ("wood", "weathered_brown_planks")]:
        files[key] = data_url(name + ".jpg", "image/jpeg")
    for key in ("dog", "rooster"):
        files[key] = data_url(key + ".ogg", "audio/ogg")

    # The r160 distribution begins with a warning followed by a comma.
    # Keep the MIT header and make the remaining IIFE a standalone expression.
    three = (ASSETS / "three.js").read_text("utf-8")
    three = three[three.index("/**"):].replace("function(t,e){", "!function(t,e){", 1)
    notices = [
        "《湖上晚归》 · 贾伯斯制作",
        "原创代码采用 MIT 许可。",
        (ROOT / "LICENSE").read_text("utf-8"),
        "自有美术素材 cover、lake、home、bow、shore（PNG）由贾伯斯以 CC BY 4.0 提供。",
        "https://creativecommons.org/licenses/by/4.0/",
        "石材及木材纹理来自 Poly Haven（CC0）。犬吠与鸡鸣来自 Wikimedia Commons（公有领域）。",
        (ASSETS / "three-license.txt").read_text("utf-8"),
        (ASSETS / "OFL.txt").read_text("utf-8"),
    ]
    values = {"@FONT@": data_url("type.ttf", "font/ttf"), "@THREE@": three,
              "@ASSETS@": json.dumps(files), "@CODE@": code, "@LICENSE@": "\n".join(notices)}
    for token, value in values.items():
        if template.count(token) != 1:
            raise ValueError(f"Expected one template marker {token}")
        template = template.replace(token, value)
    return template.replace("\n", "\r\n").encode("utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh-font", action="store_true", help="Rebuild type.ttf with fontTools")
    mode.add_argument("--check", action="store_true", help="Check index.html without writing")
    args = parser.parse_args()
    payload = build(args.refresh_font)
    if args.check:
        if not OUTPUT.is_file() or payload != OUTPUT.read_bytes():
            raise SystemExit("index.html is out of date. Run python tools/build.py")
        print("OK: index.html matches the source files.")
    else:
        OUTPUT.write_bytes(payload)
        print(f"Built index.html ({len(payload):,} bytes)")
