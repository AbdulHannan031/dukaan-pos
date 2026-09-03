/** A visually distinct icon — this tool must never be mistaken for the till. */
import { chromium } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon-service.png')
const html = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:1024px;height:1024px}
  .icon{width:1024px;height:1024px;display:grid;place-items:center;
        background:linear-gradient(155deg,#111827 0%,#3f1d1d 60%,#b45309 100%)}
  .glyph{width:560px;height:560px;display:grid;place-items:center;border-radius:120px;
         background:rgba(255,255,255,.07);border:10px solid rgba(255,255,255,.16)}
  svg{width:330px;height:330px;stroke:#fff;stroke-width:2.1;fill:none;stroke-linecap:round;stroke-linejoin:round}
</style>
<div class="icon"><div class="glyph">
  <svg viewBox="0 0 24 24">
    <ellipse cx="12" cy="5.5" rx="8" ry="3"/>
    <path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>
    <path d="M4 11.5v6c0 1.7 3.6 3 8 3 1.2 0 2.4-.1 3.4-.3"/>
    <circle cx="18.5" cy="18.5" r="3"/>
    <path d="M20.7 20.7 23 23"/>
  </svg>
</div></div>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
await page.setContent(html)
await page.screenshot({ path: OUT })
await browser.close()
console.log('Wrote build/icon-service.png')
