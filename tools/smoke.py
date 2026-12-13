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
    page.wait_for_function("active && ready && running && distance>0 && shown")
    assert not page.is_visible("#paper")
    if lite:
        assert page.evaluate("!live && !renderer && shown.naturalWidth > 0")
        page.wait_for_function("shown.naturalWidth === (desktop ? 3840 : 1600)")
    else:
        page.wait_for_function("live", timeout=120000)
        assert page.evaluate("canvas.width === 1280 && canvas.height === 720")
    page.keyboard.press("Space")
    page.wait_for_function("!running && samples.dog && samples.rooster")
    assert page.evaluate("soundOn")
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
            page.wait_for_function("shown === stills.get(stops[current]) && shown.naturalWidth === (desktop ? 3840 : 1600)")
        page.click("#action")
        page.wait_for_function(condition)
        if n == 1:
            assert "寺倚云峰正晚晴" in page.inner_text("#verse")
    page.evaluate("distance=80.15;play(true)")
    page.wait_for_function("ended")
    page.click("#play")
    page.wait_for_function("distance < 4 && running")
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
        page.wait_for_function("!live && active && shown && failed")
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
