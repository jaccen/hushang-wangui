"""Run the interactive edition in an offline Chromium browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright

PAGE = Path(__file__).resolve().parents[1] / "index.html"


def test(browser):
    errors, remote = [], []
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.context.set_offline(True)
    page.on("request", lambda req: remote.append(req.url[:150])
            if req.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)[:300]))
    page.on("console", lambda msg: errors.append(msg.text[:300]) if msg.type == "error" else None)
    page.set_default_timeout(60000)
    page.goto(PAGE.as_uri())
    page.click("#poem")
    assert "寺倚云峰正晚晴" in page.inner_text("#fullPoem")
    page.click("#close")
    page.click("#enter")
    page.wait_for_function("active && ready && running")
    page.keyboard.press("Space")
    page.wait_for_function("!running && samples.dog && samples.rooster")
    assert page.evaluate("soundOn && !renderer.getContext().isContextLost()")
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
    assert not remote, remote
    assert not errors, errors
    print("OK: offline, poem, four stops, water, sounds, replay, portrait and return.")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=["--enable-gpu"])
        try:
            test(browser)
        finally:
            browser.close()
