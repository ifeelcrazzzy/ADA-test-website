import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'temporary screenshots');

const url = process.argv[2];
const label = process.argv[3];

if (!url) {
  console.error('Usage: node screenshot.mjs <url> [label]');
  process.exit(1);
}

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const existing = fs.readdirSync(outDir)
  .map(f => {
    const m = f.match(/^screenshot-(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  });
const nextNum = existing.length ? Math.max(...existing) + 1 : 1;

const fileName = label ? `screenshot-${nextNum}-${label}.png` : `screenshot-${nextNum}.png`;
const outPath = path.join(outDir, fileName);

const browser = await puppeteer.launch({
  headless: true,
  defaultViewport: { width: 1440, height: 900 },
});

try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });

  // Scroll each reveal target into view individually so scroll-triggered
  // animations fire before the full-page screenshot is captured.
  await page.evaluate(async () => {
    const els = Array.from(document.querySelectorAll('.reveal'));
    for (const el of els) {
      el.scrollIntoView({ block: 'center' });
      await new Promise(r => setTimeout(r, 90));
    }
    window.scrollTo(0, 0);
  });
  await new Promise(r => setTimeout(r, 1200)); // let CSS transitions finish

  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`Saved: ${outPath}`);
} finally {
  await browser.close();
}
