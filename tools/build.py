"""Build the hosted and offline editions of 湖上晚归 from the repository files."""
import argparse
from base64 import b64encode
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
VIEWS = (0, 16, 23, 34, 40, 49, 60, 69, 74, 80)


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


def build(refresh=False, offline=False):
    template = (ROOT / "src/scene.html").read_text("utf-8")
    code = (ROOT / "src/world.js").read_text("utf-8")
    if refresh:
        refresh_font(template + code)

    def resource(name, mime):
        return data_url(name, mime) if offline else "assets/" + name

    files = {k: resource(k + ".png", "image/png")
             for k in ("cover", "lake", "home", "bow", "shore")}
    for key, name in [("wall", "stone_brick_wall_001"), ("rock", "rock_face_03"),
                      ("wood", "weathered_brown_planks")]:
        files[key] = resource(name + ".jpg", "image/jpeg")
    for key in ("dog", "rooster"):
        files[key] = data_url(key + ".ogg", "audio/ogg")

    # Embed the first lake view so the page can start before the scene loads.
    files["views"] = {str(n): (data_url if n == 0 else resource)(f"views/{n}.jpg", "image/jpeg")
                      for n in VIEWS}

    files["desktop"] = {str(n): resource(f"views/desktop/{n}.webp", "image/webp")
                        for n in VIEWS}

    # The portable file embeds the compact route. Online desktop playback
    # starts with the higher-resolution version when WebGL is unavailable.
    files["sail"] = resource("sail-small.mp4", "video/mp4")
    if not offline:
        files["sailHD"] = "assets/sail.mp4"

    # The r160 distribution begins with a warning followed by a comma.
    # Keep the MIT header and make the remaining IIFE a standalone expression.
    three = (ASSETS / "three.js").read_text("utf-8")
    three = three[three.index("/**"):].replace("function(t,e){", "!function(t,e){", 1)
    notices = [
        "《湖上晚归》 · 贾伯斯制作",
        "原创代码采用 MIT 许可。",
        (ROOT / "LICENSE").read_text("utf-8"),
        "自有美术素材及场景截图中的自有美术部分由贾伯斯以 CC BY 4.0 提供。",
        "https://creativecommons.org/licenses/by/4.0/",
        "石材及木材纹理来自 Poly Haven（CC0）。犬吠与鸡鸣来自 Wikimedia Commons（公有领域）。",
        (ASSETS / "three-license.txt").read_text("utf-8"),
        (ASSETS / "OFL.txt").read_text("utf-8"),
    ]
    values = {"@ENTRY@": "" if offline else (
                  "<script>if(location.protocol==='file:')location.replace('offline.html'+location.search)</script>"),
              "@FONT@": data_url("type.ttf", "font/ttf"), "@THREE@": three,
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
    for name in ("index.html", "offline.html"):
        output = ROOT / name
        payload = build(args.refresh_font and name == "index.html", offline=name == "offline.html")
        if args.check:
            if not output.is_file() or payload != output.read_bytes():
                raise SystemExit(f"{name} is out of date. Run python tools/build.py")
            print(f"OK: {name} matches the source files.")
        else:
            output.write_bytes(payload)
            print(f"Built {name} ({len(payload):,} bytes)")
