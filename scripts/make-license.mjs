/**
 * Issues a product key. Vendor tool — needs licensing/private.pem.
 *
 *   node scripts/make-license.mjs --shop "Al-Madina Mobile"
 *   node scripts/make-license.mjs --shop "Al-Madina" --machine A1B2-C3D4-E5F6-7788
 *   node scripts/make-license.mjs --shop "Al-Madina" --months 12
 *
 * Without --machine the key runs on any computer. With it, the key only works
 * on the machine whose ID the shop reads off their Activation screen.
 */
import { sign, createPrivateKey, randomUUID } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const PRIVATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'licensing', 'private.pem')
if (!existsSync(PRIVATE)) {
  console.error('licensing/private.pem is missing. Run: node scripts/keygen.mjs')
  process.exit(1)
}

const args = process.argv.slice(2)
const arg = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

const shop = arg('shop')
if (!shop) {
  console.error('Usage: node scripts/make-license.mjs --shop "Shop Name" [--machine ID] [--months N]')
  process.exit(1)
}

const months = Number(arg('months') ?? 0)
const expires = months > 0 ? new Date(Date.now() + months * 30 * 86_400_000).toISOString().slice(0, 10) : null

const payload = {
  shop,
  machine: (arg('machine') ?? '').replace(/-/g, '').toUpperCase() || null,
  issued: new Date().toISOString().slice(0, 10),
  expires,
  id: randomUUID().slice(0, 8)
}

const bytes = Buffer.from(JSON.stringify(payload), 'utf8')
const signature = sign(null, bytes, createPrivateKey(readFileSync(PRIVATE)))
const key = `DKN1.${bytes.toString('base64url')}.${signature.toString('base64url')}`

console.log(`
Shop      ${payload.shop}
Machine   ${payload.machine ?? 'any computer'}
Expires   ${payload.expires ?? 'never'}
Licence   ${payload.id}

${key}
`)
