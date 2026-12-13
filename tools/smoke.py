"""Check both renderers offline or against a deployed URL."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

PAGE = Path(__file__).resolve().parents[1] / "offline.html"


def test(browser, lite, url=None):
    errors, remote = [], []
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.context.set_offline(not url)
    page.on("request", lambda req: remote.append(req.url[:150])
            if req.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)[:300]))
    page.on("console", lambda msg: errors.append(msg.text[:300]) if msg.type == "error" else None)
    page.set_default_timeout(60000)
    page.goto(url or PAGE.as_uri(), wait_until="domcontentloaded", timeout=120000)
    page.wait_for_function("active && ready && running && distance>0 && (shown || motion || live)")
    assert not page.is_visible("#paper")
    if lite:
        page.wait_for_function("motion && !live && !renderer && sail.currentTime>0 && !sail.paused")
        assert page.evaluate("sail.videoHeight >= 1080")
    else:
        page.wait_for_function("live", timeout=120000)
        assert page.evaluate("canvas.width === 1280 && canvas.height === 720")
    # Measure visible movement, not just the chapter progress indicator.
    start = page.evaluate("live ? -camera.position.z : sail.currentTime")
    page.wait_for_function(f"(live ? -camera.position.z : sail.currentTime) > {start} + 1.3")
    page.mouse.wheel(0, 35)
    page.wait_for_function(f"running && (live ? -camera.position.z : sail.currentTime) > {start} + 2.6")
    page.keyboard.press("Space")
    page.wait_for_function("!running && samples.dog && samples.rooster")
    assert page.evaluate("soundOn")
    if lite:
        page.wait_for_function("sail.paused")
    page.click("#poem")
    assert "寺倚云峰正晚晴" in page.inner_text("#fullPoem")
    page.click("#close")
    if not lite:
        assert page.evaluate("!renderer.getContext().isContextLost()")
    page.click("#action")
    page.mouse.click(880, 455)
    page.wait_for_function("ringId >= 2")
    page.keyboard.press("h")
    page.wait_for_selector("#play", state="hidden")
    page.click("#view")
    page.wait_for_selector("#play", state="visible")
    for n, condition in enumerate(["fall > 0", "time - flight < 2", "time - homeLast < 2"], 1):
        page.locator("#route button").nth(n).click()
        page.wait_for_function(f"!busy && current === {n}")
        if lite:
            page.wait_for_function("motion && !sail.seeking && Math.abs(sail.currentTime-routeTime(stops[current]))<.05")
        page.click("#action")
        page.wait_for_function(condition)
        if n == 1:
            assert "寺倚云峰正晚晴" in page.inner_text("#verse")
    page.evaluate("distance=79.6;seekRoute();play(true)")
    page.wait_for_function("ended")
    page.click("#play")
    page.wait_for_function("distance > .3 && distance < 4 && running && (live || !sail.paused)")
    page.set_viewport_size({"width": 390, "height": 844})
    page.click("#sound")
    page.wait_for_function("!soundOn")
    page.click("#return")
    page.wait_for_function("!active")
    page.click("#enter")
    page.wait_for_function("active && running && !soundOn")
    if not url:
        assert not remote, remote
    if not lite:
        page.evaluate("renderer.forceContextLoss()")
        page.wait_for_function("!live && active && (shown || motion) && failed")
        assert not page.is_visible("#paper")
    assert not errors, errors
    print("OK", url or "offline", "lite" if lite else "WebGL + context loss", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        for lite in (True, False):
            flags = ["--disable-webgl"] if lite else ["--enable-gpu"]
            browser = pw.chromium.launch(channel="chromium", args=flags)
            try:
                test(browser, lite, sys.argv[1] if len(sys.argv) > 1 else None)
            finally:
                browser.close()
