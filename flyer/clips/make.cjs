// node flyer/clips/make.cjs <out folder>   needs playwright and ffmpeg
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const FPS = 30, out = process.argv[2];
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(`file://${path.join(__dirname, 'clips.html')}`);
  await page.evaluate(() => document.fonts.load('700 100px Bricolage'));
  for (const name of await page.evaluate(() => Object.keys(CLIPS))) {
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS, '-i', '-', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, `${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    const frames = Math.round(await page.evaluate((n) => length(n), name) * FPS);
    for (let i = 0; i < frames; i++) {
      await page.evaluate(([n, t]) => draw(n, t), [name, i / FPS]);
      if (!ff.stdin.write(await page.screenshot({ type: 'png' }))) await once(ff.stdin, 'drain');
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code) throw new Error(`ffmpeg failed on ${name}`);
    console.log(name, (frames / FPS).toFixed(1), 's');
  }
  await browser.close();
})();
