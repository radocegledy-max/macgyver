import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import type { Rozpocet } from '../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import type { ModulPreKlienta } from '../lib/klient/typy.ts'
import { zostavHlavicku, zostavModulPreKlienta } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { rozpocetZakazky } from './priprava/plan'

// Ďalšie údaje položky pre klienta (R54): náhľad Pre klienta v module mimo Stavby ukazuje pod názvom položky
// miestnosť, výrobcu, rozmer, kód produktu a celý popis, ale nie dodávateľa, internú poznámku ani nákup (R40);
// dlhý kód bez medzier a dlhý popis nepretečú (desk-1440 a mobil-390). PDF modulu obsahuje tie isté údaje
// (iba desk-1440 – PDF nezávisí od šírky okna). Hľadanie nákupu: lib/testy/strazca.ts (bez náhodných zhôd s predajom,
// bez „popis hodnota“ údajov – čísla miestností „1.02“ sa zhodujú s nákupom inej položky).

const BATERIE = 'baterie-sanita-obklad-dlazba-radiatory'
const DLAZBA = 'Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793'
/** Kód produktu bez medzier – pri 390 px sa musí zalomiť, nie pretiecť. */
const DLHY_KOD = `INCON-${'X9Y8Z7'.repeat(14)}`

test.beforeEach(({}, info) => {
  test.skip(info.project.name === 'lap-1024', 'náhľad pre klienta sa overuje pri 1440 a 390 px')
})

const chyby: string[] = []
test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
})
test.afterEach(() => {
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

/** Dlhý kód produktu prvému oknu zákazky (príprava stavu priamo v testovacej DB). */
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

/** Objekt pre klienta, ako ho zostaví server z rovnakých dát (na zoznam „popis hodnota“ údajov). */
function preKlienta(r: Rozpocet, kod: string): ModulPreKlienta {
  const hlavicka = zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-12' })
  const m = zostavModulPreKlienta({ rozpocet: r, hlavicka }, kod)
  if (!m) throw new Error(`Modul ${kod} chýba.`)
  return m
}

/** Interné texty modulu (dodávatelia, interné poznámky), ktoré sa nezhodujú s ničím, čo klient vidieť má. */
function interneTexty(r: Rozpocet, kod: string): string[] {
  const modul = r.moduly.find((m) => m.kod === kod)
  const verejne = (modul?.polozky ?? []).flatMap((p) => [p.predmet, p.poznamka, ...Object.values(p.udaje)]).join('\n').toLowerCase()
  const texty = new Set((modul?.polozky ?? []).flatMap((p) => [p.dodavatel.trim(), p.internaPoznamka.trim()]).filter((t) => t !== ''))
  return [...texty].filter((t) => !verejne.includes(t.toLowerCase()))
}

/** Zakázané podoby nákupu, ktoré sa v texte našli (bez údajov položiek). */
function nakupVTexte(r: Rozpocet, kod: string, text: string): string[] {
  const zakazane = zakazanePodoby(r, vypocitajZakazku(r))
  return najdiZakazane(bezUdajov(text, textyUdajov([preKlienta(r, kod)])), zakazane).map((z) => `${z.podoba} (${z.popis})`)
}

const pretecenie = (page: Page) => page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)

async function otvorPreKlienta(page: Page, zakazkaId: string, kod: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, `/modul/${kod}`)
  await expect(page.locator(`[data-rz="konfigurator"][data-modul="${kod}"][data-pripravene]`)).toBeVisible()
  await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-pre-klienta"]')
  await expect(nahlad).toBeVisible()
  await expect(nahlad).not.toHaveAttribute('aria-busy', 'true')
  return nahlad
}

/** Text PDF cez `pdftotext -raw` (poradie obsahu strany: riadky bunky idú za sebou). */
async function textPdf(page: Page, kod: string): Promise<string> {
  const odpoved = await page.request.get(`/api/export/pdf?modul=${kod}`)
  expect(odpoved.status()).toBe(200)
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-e2e-udaje-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, await odpoved.body())
    return normalizujText(execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' }))
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

test.describe('ďalšie údaje položky pre klienta', () => {
  let zakazkaId = ''
  let rozpocet: Rozpocet
  test.beforeAll(async ({}, info) => {
    if (info.project.name === 'lap-1024') return
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Údaje pre klienta ${info.project.name}`)
    await nastavDlhyKod(zakazkaId)
    rozpocet = await rozpocetZakazky(zakazkaId)
  })
  test.afterAll(async () => {
    if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  })

  test('Batérie a sanita: údaje pod názvom položky, bez dodávateľa, internej poznámky a nákupu', async ({ page }) => {
    const nahlad = await otvorPreKlienta(page, zakazkaId, BATERIE)
    const text = normalizujText(await nahlad.innerText())
    expect(text).toContain(`Dlažba ${DLAZBA} Materiál / popis svetlo béžová`)
    await expect(nahlad.getByText('svetlo béžová').first()).toBeVisible()

    const interne = interneTexty(rozpocet, BATERIE)
    expect(interne.length, 'modul má dodávateľov, ktorí nie sú výrobcami').toBeGreaterThan(0)
    for (const t of interne) expect(text, t).not.toContain(t)
    expect(nakupVTexte(rozpocet, BATERIE, text)).toEqual([])
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|dodávateľ/i)
    expect(await pretecenie(page)).toBeLessThanOrEqual(0)
  })

  test('Okná: celý viacriadkový popis a dlhý kód produktu bez medzier – zalomia sa, nič nepreteká', async ({ page }) => {
    const nahlad = await otvorPreKlienta(page, zakazkaId, 'okna')
    const popis = rozpocet.moduly.find((m) => m.kod === 'okna')?.polozky.find((p) => p.predmet.startsWith('Plastové okno'))?.udaje.popis?.trim() ?? ''
    expect(popis.split('\n').length).toBeGreaterThan(10)
    const text = normalizujText(await nahlad.innerText())
    expect(text).toContain(`Výrobca INCON · Kód produktu ${DLHY_KOD}`)
    expect(text).toContain(`Popis ${normalizujText(popis)}`)
    // riadky popisu ostávajú riadkami (whitespace-pre-line)
    const blok = nahlad.getByText('trojsklo 4-16-4-16-4', { exact: false }).first()
    await expect(blok).toBeVisible()
    expect((await blok.innerText()).split('\n').length).toBeGreaterThan(10)
    expect(nakupVTexte(rozpocet, 'okna', text)).toEqual([])
    expect(await pretecenie(page)).toBeLessThanOrEqual(0)
    // kód sa zalomí vnútri riadku položky (riadok nie je širší ako náhľad)
    const sirky = await nahlad.evaluate((el) => ({ nahlad: el.getBoundingClientRect().right, obsah: Math.max(...[...el.querySelectorAll('span')].map((s) => s.getBoundingClientRect().right)) }))
    expect(sirky.obsah).toBeLessThanOrEqual(sirky.nahlad)
  })

  test('PDF modulu obsahuje údaje položky, nie dodávateľa ani nákup', async ({ page }, info) => {
    test.skip(info.project.name !== 'desk-1440', 'PDF nezávisí od šírky okna')
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await expect(page).toHaveURL(/\/$/)
    const baterie = await textPdf(page, BATERIE)
    expect(baterie).toContain(`Dlažba ${DLAZBA} Materiál / popis svetlo béžová`)
    for (const t of interneTexty(rozpocet, BATERIE)) expect(baterie, t).not.toContain(t)
    expect(nakupVTexte(rozpocet, BATERIE, baterie)).toEqual([])

    const okna = await textPdf(page, 'okna')
    expect(okna).toContain('Výrobca INCON · Kód produktu')
    expect(okna.replace(/ /g, '')).toContain(DLHY_KOD)
    expect(okna).toContain('Kľučka okenná Hoppe Toulon hranatá biela WS 32-42')
    expect(okna).toContain('trojsklo 4-16-4-16-4, U=0.6, tgi')
  })
})
