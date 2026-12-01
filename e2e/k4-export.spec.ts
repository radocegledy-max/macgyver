import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { importujExcel } from '../lib/import/importer.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import type { Rozpocet } from '../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavModulPreKlienta, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { nazovZakazky, upracZakazky } from './priprava/k4'
import { textPdf, vysledokZakazky, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { BEZ_PRIHLASENIA, STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Exporty z obrazovky Ponuka (trasy /api/export/*): PDF celej ponuky, jedného konfigurátora a vydanej (odoslanej)
 * verzie, interný Excel (XLSX). Strážcovia interných údajov (R40, R54): PDF nikdy neobsahuje nákupnú cenu, náklad,
 * zisk, prirážku, dodávateľa ani internú poznámku – hľadá sa v texte PDF (pdftotext) podľa všetkých podôb nákupných
 * hodnôt (lib/testy/strazca.ts) bez ďalších údajov položiek, ktoré klient vidieť má; interný Excel dostane iba Admin
 * a Rozpočtár, neprihlásený nič. Prenesené zo starých testov export, klient-udaje, ponuka a cesta-ponuky bez
 * oslabenia. Exporty nezávisia od šírky okna – iba desk-1440.
 */

const ZAKLAD = 'K4 export'
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'
const BATERIE = 'baterie-sanita-obklad-dlazba-radiatory'
const DLAZBA = 'Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793'
/** Kód produktu bez medzier – musí sa zalomiť, nie pretiecť. */
const DLHY_KOD = `INCON-${'X9Y8Z7'.repeat(14)}`

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desk-1440', 'export nezávisí od šírky okna')
})
test.afterAll(() => upracZakazky(ZAKLAD))

/** Stiahne súbor tak, ako ho stiahne používateľ (navigácia na adresu, ktorá vráti prílohu). */
async function stiahni(page: Page, cesta: string): Promise<{ nazov: string; data: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.goto(cesta).catch(() => null)])
  return { nazov: download.suggestedFilename(), data: readFileSync(await download.path()) }
}

/** Objekt pre klienta zostavený z rovnakých dát (zoznam „popis hodnota“ údajov, ktoré klient vidieť má). */
function preKlienta(r: Rozpocet): Parameters<typeof textyUdajov>[0] {
  return zostavPonuku({ rozpocet: r, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-13' }) })?.moduly ?? []
}

/** Nákupné hodnoty, ktoré sa v texte našli (bez ďalších údajov položiek – miestnosti „1.02“ sa zhodujú s nákupom inej položky). */
function uniknute(r: Rozpocet, text: string, moduly: Parameters<typeof textyUdajov>[0] = preKlienta(r)): string[] {
  return najdiZakazane(bezUdajov(text, textyUdajov(moduly)), zakazanePodoby(r, vypocitajZakazku(r))).map((z) => `${z.podoba} (${z.popis})`)
}

/** Interné texty (dodávatelia, interné poznámky), ktoré sa nezhodujú s ničím, čo klient vidieť má. */
function interneTexty(r: Rozpocet, kod?: string): string[] {
  const polozky = r.moduly.filter((m) => !kod || m.kod === kod).flatMap((m) => m.polozky)
  const verejne = polozky.flatMap((p) => [p.predmet, p.poznamka, ...Object.values(p.udaje)]).join('\n').toLowerCase()
  const texty = new Set(polozky.flatMap((p) => [p.dodavatel.trim(), p.internaPoznamka.trim()]).filter((t) => t !== ''))
  return [...texty].filter((t) => !verejne.includes(t.toLowerCase()))
}

/** Dlhý kód produktu prvému plastovému oknu zákazky (príprava stavu priamo v testovacej DB). */
async function nastavDlhyKod(zakazkaId: string): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    const r = await databaza.execute(sql`
      update polozka p set udaje = p.udaje || jsonb_build_object('kodProduktu', ${DLHY_KOD}::text)
      from modul m, verzia_rozpoctu v
      where p.modul_id = m.id and m.verzia_id = v.id and v.zakazka_id = ${zakazkaId}::uuid and m.kod = 'okna'
        and p.predmet like 'Plastové okno%'`)
    if (r.rowCount !== 1) throw new Error(`Okno sa nenašlo (${r.rowCount}).`)
  } finally {
    await databaza.$client.end()
  }
}

test.describe('Rozpočtár', () => {
  test('PDF celej ponuky aj jedného konfigurátora (názov súboru, %PDF)', async ({ page }) => {
    const cela = await stiahni(page, '/api/export/pdf')
    expect(cela.nazov).toBe('Ponuka-VZOR-s-klimatizaciami-v1.pdf')
    expect(cela.data.subarray(0, 5).toString()).toBe('%PDF-')
    expect(cela.data.byteLength).toBeGreaterThan(50_000)
    const modul = await stiahni(page, '/api/export/pdf?modul=stavba-praca')
    expect(modul.nazov).toBe('Ponuka-VZOR-s-klimatizaciami-v1-stavba-praca.pdf')
    expect(modul.data.subarray(0, 5).toString()).toBe('%PDF-')
  })

  test('interný Excel sa importuje späť na zlaté súčty', async ({ page }) => {
    const x = await stiahni(page, '/api/export/xlsx')
    expect(x.nazov).toBe('Rozpocet-VZOR-s-klimatizaciami-v1.xlsx')
    const v = vypocitajZakazku((await importujExcel(new Uint8Array(x.data))).rozpocet)
    expect([v.dph.zaklad, v.dph.dph, v.dph.sDph]).toEqual(['66131.21', '15210.18', '81341.39'])
    expect(v.moduly['stavba-praca']?.dph.sDph).toBe('10939.11')
  })

  test('strážca: PDF celej ponuky – predajné sumy áno, nákup, náklad, zisk, prirážka, dodávateľ ani interná poznámka nie', async ({ page }) => {
    const { rozpocet, vysledok } = await vysledokZakazky(VZOR)
    const text = await textPdf(page, '/api/export/pdf')
    const raw = await textPdf(page, '/api/export/pdf', { raw: true })
    for (const s of [vysledok.dph.zaklad, vysledok.dph.sDph, vysledok.moduly['stavba-praca']!.predaj.zaokruhlene]) expect(text).toContain(normalizujText(eur(s)))
    expect(uniknute(rozpocet, raw), 'nákupné hodnoty v PDF').toEqual([])
    const interne = interneTexty(rozpocet)
    expect(interne.length, 'vzor má dodávateľov a interné poznámky').toBeGreaterThan(0)
    for (const t of interne) expect(raw, t).not.toContain(t)
    expect(text).not.toMatch(/nákupn|zisk|prirážk|marž|rabat|interné upozornenie/i)
  })

  test('strážca: PDF konfigurátora má ďalšie údaje položky (R54), nie dodávateľa ani nákup; dlhý kód a popis celé', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo))
    await nastavDlhyKod(id)
    const { rozpocet } = await vysledokZakazky(id)
    await otvorStranku(page, `/zakazky/${id}/otvorit`)
    const baterie = await textPdf(page, `/api/export/pdf?modul=${BATERIE}`, { raw: true })
    expect(baterie).toContain(`Dlažba ${DLAZBA} Materiál / popis svetlo béžová`)
    const interneBaterie = interneTexty(rozpocet, BATERIE)
    expect(interneBaterie.length, 'konfigurátor má dodávateľov, ktorí nie sú výrobcami').toBeGreaterThan(0)
    for (const t of interneBaterie) expect(baterie, t).not.toContain(t)
    const modulBaterie = zostavModulPreKlienta({ rozpocet, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-13' }) }, BATERIE)
    expect(uniknute(rozpocet, baterie, modulBaterie ? [modulBaterie] : [])).toEqual([])
    const okna = await textPdf(page, '/api/export/pdf?modul=okna', { raw: true })
    expect(okna).toContain('Výrobca INCON · Kód produktu')
    expect(okna.replace(/ /g, '')).toContain(DLHY_KOD)
    expect(okna).toContain('Kľučka okenná Hoppe Toulon hranatá biela WS 32-42')
    expect(okna).toContain('trojsklo 4-16-4-16-4, U=0.6, tgi')
  })

  test('PDF vydanej (odoslanej) verzie: celá ponuka tej verzie bez interných údajov; neplatná a neznáma verzia', async ({ page }, testInfo) => {
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    const id = await zalozZakazkuPonuky(nazov, { klient: 'Viera Vydaná' })
    await odosliPoslednuVerziu(id)
    const verzia = (await zakazkaPodlaNazvu(nazov))?.verziaId as string
    const { rozpocet } = await vysledokZakazky(id)
    const raw = await textPdf(page, `/api/export/pdf?verzia=${verzia}`, { raw: true })
    expect(raw).toContain('Viera Vydaná')
    expect(uniknute(rozpocet, raw)).toEqual([])
    for (const t of interneTexty(rozpocet)) expect(raw, t).not.toContain(t)
    const neplatna = await page.request.get('/api/export/pdf?verzia=nezmysel')
    expect(neplatna.status()).toBe(400)
    expect(await neplatna.json()).toEqual({ chyba: 'Neplatná verzia rozpočtu.' })
    const neznama = await page.request.get(`/api/export/pdf?verzia=${crypto.randomUUID()}`)
    expect(neznama.status()).toBe(404)
    expect(await neznama.json()).toEqual({ chyba: 'Verzia rozpočtu neexistuje.' })
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('PDF pre klienta dostane, interný Excel nie (403)', async ({ page, request }) => {
    const pdf = await stiahni(page, '/api/export/pdf')
    expect(pdf.data.subarray(0, 5).toString()).toBe('%PDF-')
    const xlsx = await request.get('/api/export/xlsx')
    expect(xlsx.status()).toBe(403)
    expect(await xlsx.json()).toEqual({ chyba: 'Interný export s nákupnými cenami a prirážkami môže stiahnuť iba správca alebo rozpočtár.' })
  })
})

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('PDF (celá ponuka, konfigurátor, verzia) aj Excel odpovedia 401 bez obsahu', async ({ request }) => {
    for (const cesta of ['/api/export/pdf', '/api/export/xlsx', '/api/export/pdf?modul=stavba-praca', `/api/export/pdf?verzia=${crypto.randomUUID()}`]) {
      const o = await request.get(cesta)
      expect(o.status(), cesta).toBe(401)
      expect(o.headers()['content-type']).toContain('application/json')
      expect(await o.json()).toEqual({ chyba: 'Neprihlásený používateľ.' })
    }
  })
})
