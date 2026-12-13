"""Render desktop compatibility frames from the original 3D scene with Chromium."""
from base64 import b64decode
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/views/desktop"

# Render the actual geometry and reflection pass, without the UI or particles.
CAPTURE = """
position => {
    distance = position;
    time = 2;
    flight = -30;
    renderWorld(0);
    if (renderer.getContext().isContextLost() || canvas.width !== 3840 || canvas.height !== 2160)
        throw new Error("Full resolution unavailable");
    return canvas.toDataURL('image/webp', .94);
}
"""


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--enable-gpu"])
        try:
            page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            page.goto((ROOT / "offline.html").as_uri())
            page.wait_for_function("live", timeout=60000)
            page.evaluate("""() => {
                play(false); speed = 0; resetView();
                renderer.setPixelRatio(2);
                renderer.setSize(1920,1080,false);
                reflection.setSize(2560,1440);
            }""")
            for pos in page.evaluate("marks"):
                url = page.evaluate(CAPTURE, pos)
                if not url.startswith("data:image/webp;base64,"):
                    raise RuntimeError("This browser cannot encode WebP")
                frame = b64decode(url.split(",", 1)[1])
                (OUT / f"{pos}.webp").write_bytes(frame)
                print(f"{pos}: {len(frame):,} bytes", flush=True)
        finally:
            browser.close()
