"""Measure the two WebGL passes. No files or production settings are changed."""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

PAGE = Path(__file__).resolve().parents[1] / "index.html"

MEASURE = """
async () => {
  const gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer) throw new Error('WebGL2 GPU timer unavailable on this browser or driver');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
  const w = reflection.width, h = reflection.height;
  const original = renderer.render;
  let tracking = false, passes = [];
  renderer.render = function(scene, cam) {
    if (!tracking) return original.call(this, scene, cam);
    const query = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    original.call(this, scene, cam);
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    passes.push({query, reflected: cam === mirror});
  };
  function stats(sample) {
    const sorted = sample.slice().sort((a,b) => a-b);
    const pct = p => +sorted[Math.ceil(sample.length * p) - 1].toFixed(2);
    return {n: sorted.length, p50: pct(.5), p95: pct(.95)};
  }
  const results = [];
  for (const pos of [19, 48]) {
    for (const scale of [1, .5, .5, 1]) {
      distance = pos; flight = -25; speed = 0;
      reflection.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
      for (let i = 0; i < 18; i++) await frame();
      gl.getParameter(timer.GPU_DISJOINT_EXT);
      passes = [];
      tracking = true;
      let last = await frame();
      const intervals = [];
      for (let i = 0; i < 90; i++) {
        const now = await frame();
        intervals.push(now - last);
        last = now;
      }
      tracking = false;
      const available = q => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE);
      for (let i = 0; i < 60 && !available(passes.at(-1).query); i++) await frame();
      if (!available(passes.at(-1).query) || gl.getParameter(timer.GPU_DISJOINT_EXT))
        throw new Error('GPU timing invalid. Retry the benchmark.');
      const main = [], mirrorTimes = [], sum = [];
      for (const {query, reflected} of passes) {
        const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        (reflected ? mirrorTimes : main).push(ms);
        gl.deleteQuery(query);
      }
      if (main.length !== mirrorTimes.length) throw new Error('Incomplete pass pair');
      main.forEach((v, i) => sum.push(v + mirrorTimes[i]));
      results.push({pos, reflection: [reflection.width, reflection.height],
        main: stats(main), mirror: stats(mirrorTimes), sum: stats(sum), frame: stats(intervals)});
    }
  }
  renderer.render = original;
  reflection.setSize(w, h);
  return {gpu, three: THREE.REVISION, viewport: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          unit: 'ms', results};
}
"""

if __name__ == "__main__":
    flags = ["--enable-gpu"]
    if sys.platform == "win32":
        flags.append("--use-angle=d3d11")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", args=flags)
        try:
            page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            page.set_default_timeout(90000)
            page.goto(PAGE.as_uri())
            page.click("#enter")
            page.wait_for_function("active && ready")
            page.evaluate("play(false);speed=0;distance=19")
            page.wait_for_timeout(1300)
            result = page.evaluate(MEASURE)
            result["chromium"] = browser.version
            print(json.dumps(result, indent=2))
        finally:
            browser.close()
