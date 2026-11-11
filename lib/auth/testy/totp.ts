import { createHmac } from 'node:crypto'

/** TOTP podľa RFC 6238 (SHA-1, 6 číslic, 30 s) – iba pre testy dvojstupňového overenia. */

function base32NaBajty(vstup: string): Buffer {
  const abeceda = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bity = ''
  for (const znak of vstup.replace(/=+$/, '').toUpperCase()) {
    const index = abeceda.indexOf(znak)
    if (index < 0) throw new Error(`Neplatný znak base32: ${znak}`)
    bity += index.toString(2).padStart(5, '0')
  }
  const bajty: number[] = []
  for (let i = 0; i + 8 <= bity.length; i += 8) bajty.push(Number.parseInt(bity.slice(i, i + 8), 2))
  return Buffer.from(bajty)
}

/** Tajomstvo (base32) z adresy `otpauth://totp/…?secret=…`. */
export function tajomstvoZUri(uri: string): string {
  const tajomstvo = new URL(uri).searchParams.get('secret')
  if (!tajomstvo) throw new Error('URI neobsahuje secret.')
  return tajomstvo
}

export function totpKod(tajomstvoBase32: string, cas = Date.now()): string {
  const pocitadlo = Buffer.alloc(8)
  pocitadlo.writeBigUInt64BE(BigInt(Math.floor(cas / 1000 / 30)))
  const hmac = createHmac('sha1', base32NaBajty(tajomstvoBase32)).update(pocitadlo).digest()
  const posun = hmac[hmac.length - 1]! & 0xf
  const cislo = (hmac.readUInt32BE(posun) & 0x7fffffff) % 1_000_000
  return cislo.toString().padStart(6, '0')
}
