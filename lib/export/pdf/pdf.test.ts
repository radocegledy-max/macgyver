/**
 * Integračný test PDF: skutočné Chromium (playwright-core, PLAYWRIGHT_BROWSERS_PATH) vyrobí PDF vzorovej zákazky,
 * text sa vytiahne programom `pdftotext` (poppler-utils, na serveri je; s rozložením aj v poradí obsahu strany) a overia sa zlaté súčty, splátky, zástupné
 * texty, doložka pri prenesení daňovej povinnosti a hlavne to, že v PDF nie je žiadna nákupná cena, prirážka ani zisk.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { zostavPonuku } from '@/lib/klient/zostav'
import { DOLOZKA_PRENESENIA } from '@/lib/klient/zobrazenie'
import { HLAVICKA_VZORU, INTERNE_TEXTY, podkladyStraze, vzorZExcelu } from '@/lib/testy/ponuka'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov } from '@/lib/testy/strazca'
import { stavPdf, vytvorPdfPonuky, zatvorPrehliadac } from '.'

process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/srv/macguyver/browsers'

const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-pdf-test-'))
afterAll(async () => {
  await zatvorPrehliadac()
  rmSync(priecinok, { recursive: true, force: true })
})

let poradie = 0
function textPdf(pdf: Buffer): string {
  const subor = join(priecinok, `ponuka-${++poradie}.pdf`)
  writeFileSync(subor, pdf)
  try {
    // dvakrát: so zachovaným rozložením (riadky tabuliek) a v poradí obsahu strany (texty v stĺpcoch pod tabuľkou)
    const text = (...volby: string[]) => execFileSync('pdftotext', [...volby, '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' })
    return normalizujText(`${text('-layout')}\n${text('-raw')}`)
  } catch (e) {
    throw new Error(`Text PDF sa nepodarilo vytiahnuť – je nainštalovaný pdftotext (poppler-utils)? ${String(e)}`)
  }
}

const VZOR = await vzorZExcelu()

describe('PDF ponuka v Chromiu', { timeout: 120_000 }, () => {
  it('vzorová zákazka: zlaté súčty, Stavba, splátky, zástupné texty; žiadna nákupná hodnota ani interný text', async () => {
    const P = await podkladyStraze()
    const pdf = await vytvorPdfPonuky(P.ponuka)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    const text = textPdf(pdf)
    for (const t of [
      'Spolu bez DPH 66 131,21 €',
      'DPH 23 % 15 210,18 €',
      'Spolu s DPH 81 341,39 €',
      'Moduly 1 – 17 spolu bez DPH 64 311,21 €',
      'Zaokrúhlenie 0,01 €',
      'Stavba – práca 8 893,58 €',
      'Spolu bez DPH 8 893,58 €',
      'DPH 23 % 2 045,53 €',
      'Spolu s DPH 10 939,11 €',
      '50 % po podpise ZoD – 5 469,55 €',
      '50 % po ukončení prác a podpise preberacieho protokolu – 5 469,56 €',
      '[LOGO FIRMY]',
      '[ČÍSLO PONUKY]',
      '[KLIENT]',
      '[ADRESA]',
      '[IČO]',
      '[DIČ]',
      '[IČ DPH]',
      'Strana 1 z ',
    ]) {
      expect(text, t).toContain(t)
    }
    // ďalšie údaje položiek (R54) klient vidí: čísla miestností („1.02“) sa náhodou zhodujú s nákupom inej položky
    expect(text).toContain('Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793')
    expect(text).toContain('Kľučka okenná Hoppe Toulon hranatá biela WS 32-42 Hliníkový parapet 1mm 38,19')
    expect(najdiZakazane(bezUdajov(text, textyUdajov(P.ponuka.moduly)), P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|Interné upozornenie/i)
    expect(text).not.toContain(DOLOZKA_PRENESENIA.slice(0, 40))
  })

  it('prenesenie daňovej povinnosti: DPH 0 % a doložka', async () => {
    const p = zostavPonuku({ rozpocet: { ...VZOR, prenesenieDanovejPovinnosti: true }, hlavicka: HLAVICKA_VZORU }) as PonukaPreKlienta
    const text = textPdf(await vytvorPdfPonuky(p))
    expect(text).toContain('Spolu bez DPH 66 131,21 €')
    expect(text).toContain('DPH 0 % 0,00 €')
    expect(text).toContain('Spolu s DPH 66 131,21 €')
    expect(text).toContain(normalizujText(DOLOZKA_PRENESENIA))
    expect(text).toContain('prenesenie daňovej povinnosti'.replace('p', 'P'))
  })

  it('jeden modul a súbežné požiadavky (najviac 2 naraz, ostatné čakajú vo fronte)', async () => {
    const p = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA_VZORU }, { modul: 'stavba-praca' }) as PonukaPreKlienta
    const pdfka = await Promise.all([vytvorPdfPonuky(p), vytvorPdfPonuky(p), vytvorPdfPonuky(p)])
    for (const pdf of pdfka) {
      const text = textPdf(pdf)
      expect(text).toContain('Spolu s DPH 10 939,11 €')
      expect(text).not.toContain('Zhrnutie')
    }
    expect(stavPdf()).toMatchObject({ aktivne: 0, vofronte: 0, prehliadac: true })
  })
})
