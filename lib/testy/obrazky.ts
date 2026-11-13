/**
 * Skúšobné obrázky pre testy (Vitest aj E2E) bez sťahovania a bez knižníc: platný PNG z funkcie farby bodu
 * (zlib + CRC32 podľa špecifikácie PNG) a hlavičky JPEG / WebP s danými rozmermi (stačia na rozpoznanie, nie na
 * vykreslenie). Iba Node (node:zlib). Importy s príponou `.ts` – načíta ich aj Playwright.
 */
import { deflateSync } from 'node:zlib'

const TABULKA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (const b of data) c = (TABULKA_CRC[(c ^ b) & 0xff] as number) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(typ: string, data: Buffer): Buffer {
  const dlzka = Buffer.alloc(4)
  dlzka.writeUInt32BE(data.length)
  const telo = Buffer.concat([Buffer.from(typ, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(telo))
  return Buffer.concat([dlzka, telo, crc])
}

/** RGBA bodu [0–255] × 4. */
export type FarbaBodu = (x: number, y: number) => readonly [number, number, number, number]

/** Platný PNG (RGBA 8 bitov, bez prekladania) – prehliadač aj server ho prečítajú. */
export function png(sirka: number, vyska: number, farba: FarbaBodu = () => [91, 116, 255, 255]): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(sirka, 0)
  ihdr.writeUInt32BE(vyska, 4)
  ihdr[8] = 8 // bitová hĺbka
  ihdr[9] = 6 // RGBA
  const riadok = 1 + sirka * 4
  const surove = Buffer.alloc(riadok * vyska)
  for (let y = 0; y < vyska; y += 1) {
    surove[y * riadok] = 0 // filter „žiadny“
    for (let x = 0; x < sirka; x += 1) {
      const [r, g, b, a] = farba(x, y)
      surove.set([r, g, b, a], y * riadok + 1 + x * 4)
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(surove)), chunk('IEND', Buffer.alloc(0))])
}

/** Hlavička JPEG (SOI, APP0 JFIF, SOF0 s rozmermi, EOI) – na rozpoznanie typu a rozmerov stačí. */
export function hlavickaJpeg(sirka: number, vyska: number): Buffer {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, vyska >> 8, vyska & 255, sirka >> 8, sirka & 255, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ])
}

/** Hlavička WebP s chunkom `VP8 ` (stratový), `VP8L` (bezstratový) alebo `VP8X` (rozšírený) a danými rozmermi. */
export function hlavickaWebp(druh: 'VP8 ' | 'VP8L' | 'VP8X', sirka: number, vyska: number): Buffer {
  const data = Buffer.alloc(30)
  if (druh === 'VP8 ') {
    data.set([0x9d, 0x01, 0x2a], 3)
    data.writeUInt16LE(sirka & 0x3fff, 6)
    data.writeUInt16LE(vyska & 0x3fff, 8)
  } else if (druh === 'VP8L') {
    data[0] = 0x2f
    const b = ((sirka - 1) & 0x3fff) | (((vyska - 1) & 0x3fff) << 14)
    data.writeUInt32LE(b >>> 0, 1)
  } else {
    data.writeUIntLE(sirka - 1, 4, 3)
    data.writeUIntLE(vyska - 1, 7, 3)
  }
  const telo = Buffer.concat([Buffer.from(druh, 'ascii'), Buffer.from([data.length, 0, 0, 0]), data])
  const velkost = Buffer.alloc(4)
  velkost.writeUInt32LE(4 + telo.length)
  return Buffer.concat([Buffer.from('RIFF', 'ascii'), velkost, Buffer.from('WEBP', 'ascii'), telo])
}
