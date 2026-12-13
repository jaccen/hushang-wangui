"""Render the route from the live 3D scene. Requires Chromium WebCodecs and FFmpeg."""
from base64 import b64decode
from math import ceil
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FPS = 30
DURATION = 66 / 1.27 + (80.2 - 66) / .92
START = """
async fps => {
    play(false);
    active = false;
    resetView();
    speed = 0;
    flight = -30;
    renderer.setPixelRatio(1);
    renderer.setSize(2560,1440,false);
    reflection.setSize(2048,1152);
    const chunks = [];
    let error;
    const encoder = new VideoEncoder({
        output(chunk) {
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            chunks.push(data);
        },
        error(e){ error=e }
    });
    const config = {
        codec:'avc1.640033',width:2560,height:1440,framerate:fps,
        bitrate:9600000,hardwareAcceleration:'prefer-hardware',
        avc:{format:'annexb'},latencyMode:'realtime'
    };
    if(!(await VideoEncoder.isConfigSupported(config)).supported)config.hardwareAcceleration='no-preference';
    encoder.configure(config);
    window.capture = async (start, count) => {
        for(let i=start;i<start+count;i++){
            if(error)throw error;
            if(renderer.getContext().isContextLost())throw new Error('Lost WebGL context');
            time=i/fps;
            distance=Math.min(80.2,time<66/1.27 ? time*1.27 : 66+(time-66/1.27)*.92);
            renderWorld(1/fps);
            const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),alpha:'discard'});
            encoder.encode(frame,{keyFrame:i===start});
            frame.close();
            if(encoder.encodeQueueSize>3)await new Promise(r=>encoder.addEventListener('dequeue',r,{once:true}));
        }
        await encoder.flush();
        if(chunks.length!==count)throw new Error('Missing frames: '+chunks.length+' / '+count);
        const blob=new Blob(chunks);
        chunks.length=0;
        return await new Promise(resolve=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(blob);
        });
    };
}
"""

if __name__ == "__main__":
    frames = ceil(DURATION * FPS) + 1
    with TemporaryDirectory() as tmp:
        raw = Path(tmp) / "route.h264"
        with sync_playwright() as pw, raw.open("wb") as stream:
            browser = pw.chromium.launch(channel="chromium", args=["--enable-gpu"])
            try:
                page = browser.new_page(viewport={"width": 2560, "height": 1440})
                page.goto((ROOT / "offline.html").as_uri())
                page.wait_for_function("live", timeout=60000)
                page.evaluate(START, FPS)
                for start in range(0, frames, FPS * 2):
                    count = min(frames - start, FPS * 2)
                    chunk = page.evaluate("args => capture(...args)", [start, count])
                    stream.write(b64decode(chunk))
                    print(start + count, frames, stream.tell(), flush=True)
            finally:
                browser.close()
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-r", str(FPS), "-i", str(raw),
                        "-c:v", "copy", "-movflags", "+faststart", "-an",
                        str(ROOT / "assets/sail.mp4")], check=True)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(ROOT / "assets/sail.mp4"),
                        "-vf", "scale=1920:1080:flags=lanczos", "-c:v", "libx264",
                        "-preset", "fast", "-b:v", "3700k", "-maxrate", "4100k",
                        "-bufsize", "4000k", "-g", "60", "-pix_fmt", "yuv420p",
                        "-movflags", "+faststart", "-an", str(ROOT / "assets/sail-small.mp4")], check=True)
