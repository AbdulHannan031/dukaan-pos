/**
 * Renders the app icon. Chromium is already here for the tests, so the icon is
 * generated from markup rather than committing a binary nobody can edit.
 */
import { chromium } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon.png')

const html = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:1024px;height:1024px}
  .icon{
    width:1024px;height:1024px;display:grid;place-items:center;
    background:linear-gradient(155deg,#0f172a 0%,#1e3a5f 55%,#0369a1 100%);
  }
  .glyph{
    width:560px;height:560px;display:grid;place-items:center;
    border-radius:120px;background:rgba(255,255,255,.08);
    border:10px solid rgba(255,255,255,.16);
  }
  svg{width:340px;height:340px;stroke:#fff;stroke-width:2.1;fill:none;
      stroke-linecap:round;stroke-linejoin:round}
</style>
<div class="icon"><div class="glyph">
  <svg viewBox="0 0 24 24">
    <path d="M2 7h20l-1.5 4a3 3 0 0 1-3 2.2H6.5A3 3 0 0 1 3.5 11Z"/>
    <path d="M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2"/>
    <path d="M5 13.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5"/>
    <path d="M10 21v-4.5h4V21"/>
  </svg>
</div></div>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 })
await page.setContent(html)
await page.screenshot({ path: OUT, omitBackground: false })
await browser.close()
console.log('Wrote build/icon.png')
