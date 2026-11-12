import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { importujExcel } from '../lib/import/importer.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { BEZ_PRIHLASENIA, STAV_PRIHLASENIA } from './priprava/stav'

/**
 * Exporty pre klienta a interný Excel (trasy /api/export/*) cez prihláseného používateľa: stiahnutie súboru
 * prehliadačom (Content-Disposition: attachment), kontrola obsahu, odmietnutie neprihláseného a role Len na čítanie.
 * Exporty nezávisia od šírky okna – testy bežia iba v projekte desk-1440.
 */
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desk-1440', 'export nezávisí od šírky okna')
})

/** Stiahne súbor tak, ako ho stiahne používateľ (navigácia na adresu, ktorá vráti prílohu). */
async function stiahni(page: Page, cesta: string): Promise<{ nazov: string; data: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.goto(cesta).catch(() => null)])
  const subor = await download.path()
  return { nazov: download.suggestedFilename(), data: readFileSync(subor) }
}

test.describe('rozpočtár', () => {
  test('stiahne PDF ponuky celej zákazky aj jedného modulu', async ({ page }) => {
    const cela = await stiahni(page, '/api/export/pdf')
    expect(cela.nazov).toBe('Ponuka-VZOR-s-klimatizaciami-v1.pdf')
    expect(cela.data.subarray(0, 5).toString()).toBe('%PDF-')
    expect(cela.data.byteLength).toBeGreaterThan(50_000)
    const modul = await stiahni(page, '/api/export/pdf?modul=stavba-praca')
    expect(modul.nazov).toBe('Ponuka-VZOR-s-klimatizaciami-v1-stavba-praca.pdf')
    expect(modul.data.subarray(0, 5).toString()).toBe('%PDF-')
  })

  test('stiahne interný XLSX, ktorý sa importuje späť na zlaté súčty', async ({ page }) => {
    const x = await stiahni(page, '/api/export/xlsx')
    expect(x.nazov).toBe('Rozpocet-VZOR-s-klimatizaciami-v1.xlsx')
    const v = vypocitajZakazku((await importujExcel(new Uint8Array(x.data))).rozpocet)
    expect([v.dph.zaklad, v.dph.dph, v.dph.sDph]).toEqual(['66131.21', '15210.18', '81341.39'])
    expect(v.moduly['stavba-praca']?.dph.sDph).toBe('10939.11')
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('PDF pre klienta dostane, interný XLSX nie (403)', async ({ page, request }) => {
    const pdf = await stiahni(page, '/api/export/pdf')
    expect(pdf.data.subarray(0, 5).toString()).toBe('%PDF-')
    const xlsx = await request.get('/api/export/xlsx')
    expect(xlsx.status()).toBe(403)
    expect(await xlsx.json()).toEqual({ chyba: 'Interný export s nákupnými cenami a prirážkami môže stiahnuť iba Admin alebo Rozpočtár.' })
  })
})

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('PDF aj XLSX odpovedia 401 bez obsahu', async ({ request }) => {
    for (const cesta of ['/api/export/pdf', '/api/export/xlsx', '/api/export/pdf?modul=stavba-praca']) {
      const o = await request.get(cesta)
      expect(o.status(), cesta).toBe(401)
      expect(o.headers()['content-type']).toContain('application/json')
      expect(await o.json()).toEqual({ chyba: 'Neprihlásený používateľ.' })
    }
  })
})
