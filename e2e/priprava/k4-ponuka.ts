import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { zalozZakazkuZoVzoruDb } from '../../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { eur } from '../../lib/kalkulacia/format.ts'
import type { Platba, Rozpocet, VysledokZakazky } from '../../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import { normalizujText } from '../../lib/testy/strazca.ts'
import { otvorStranku } from './hydratacia.ts'
import { rozpocetZakazky } from './plan.ts'

/**
 * Pomocníci E2E obrazoviek Ponuka (krok 4) a Údaje zákazky (Koncept 3 §4.5, §4.6). Zákazky sa pripravujú priamo
 * v testovacej databáze (kópia vzoru, voliteľne iba niektoré konfigurátory s položkami a klient) – skladanie sa pri
 * tom nepoužíva. Očakávané sumy počíta engine z uloženého rozpočtu (`vysledokZakazky`), nič natvrdo.
 *
 * ```ts
 * const id = await zalozZakazkuPonuky(nazovZakazky('Ponuka', testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
 * await otvorPonuku(page, id)
 * const { vysledok } = await vysledokZakazky(id)
 * await expect(suctyPonuky(page)).toContainText(suma(vysledok.dph.sDph))
 * test.afterAll(() => upracZakazky('Ponuka'))               // z e2e/priprava/k4.ts
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Konfigurátory vzoru bez upozornení enginu (cena, množstvo, splátky v poriadku) – „Ponuka je pripravená“. */
export const BEZ_UPOZORNENI = ['okna', 'dvere'] as const

/**
 * Kópia vzorovej zákazky (verzia 1, 18 konfigurátorov s položkami a zlatým súčtom 66 131,21 € bez DPH). S `konfiguratory`
 * majú položky iba tieto konfigurátory (ostatné ostanú zapnuté, ale prázdne – na Ponuke sa nevypisujú); `klient`
 * a `adresa` zapíše do údajov klienta (bez nich ich kontrola pred odoslaním hlási).
 */
export async function zalozZakazkuPonuky(
  nazov: string,
  { konfiguratory, klient, adresa }: { konfiguratory?: readonly string[]; klient?: string; adresa?: string } = {},
): Promise<string> {
  return sDatabazou(async (databaza) => {
    const { zakazkaId } = await databaza.transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov, klient: { ...(klient ? { meno: klient } : {}), ...(adresa ? { adresa } : {}) } }, null))
    if (konfiguratory) {
      await databaza.execute(sql`
        delete from polozka p using modul m, verzia_rozpoctu v
        where p.modul_id = m.id and m.verzia_id = v.id and v.zakazka_id = ${zakazkaId}::uuid
          and not (m.kod = any(${`{${konfiguratory.join(',')}}`}::text[]))`)
    }
    return zakazkaId
  })
}

/** Splátky konfigurátora v poslednej verzii (príprava stavu „súčet splátok ≠ 100 %“). */
export async function nastavSplatky(zakazkaId: string, kod: string, platby: readonly Platba[]): Promise<void> {
  await sDatabazou(async (databaza) => {
    const r = await databaza.execute(sql`
      update modul m set platby = ${JSON.stringify(platby)}::jsonb
      from verzia_rozpoctu v
      where m.verzia_id = v.id and v.zakazka_id = ${zakazkaId}::uuid and m.kod = ${kod}
        and v.cislo = (select max(cislo) from verzia_rozpoctu where zakazka_id = ${zakazkaId}::uuid)`)
    if (r.rowCount !== 1) throw new Error(`Konfigurátor ${kod} sa nenašiel.`)
  })
}

/**
 * Všetky údaje firmy a logo v Nastaveniach (inak ich kontrola pred odoslaním hlási) – test po sebe volá
 * `obnovNastavenia` (e2e/priprava/databaza.ts).
 */
export async function nastavUdajeFirmy(logo: Buffer): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.execute(sql`
      update nastavenia set firma_nazov = 'Firma E2E s. r. o.', firma_adresa = 'Skúšobná 1, 811 01 Bratislava',
        firma_ico = '12345678', firma_dic = '2023456789', firma_ic_dph = 'SK2023456789',
        firma_logo = ${logo}, firma_logo_typ = 'image/png'
      where id = 1`)
  })
}

/** Odstráni prvú položku konfigurátora v poslednej verzii (zmena medzi verziami) a vráti jej predmet. */
export async function odstranPrvuPolozku(zakazkaId: string, kod: string): Promise<string> {
  return sDatabazou(async (databaza) => {
    const r = await databaza.execute<{ predmet: string }>(sql`
      delete from polozka where id = (
        select p.id from polozka p join modul m on m.id = p.modul_id join verzia_rozpoctu v on v.id = m.verzia_id
        where v.zakazka_id = ${zakazkaId}::uuid and m.kod = ${kod}
          and v.cislo = (select max(cislo) from verzia_rozpoctu where zakazka_id = ${zakazkaId}::uuid)
        order by p.poradie limit 1)
      returning predmet`)
    const predmet = r.rows[0]?.predmet
    if (!predmet) throw new Error(`Konfigurátor ${kod} nemá položku.`)
    return predmet
  })
}

/** Rozpočet poslednej verzie a výsledok enginu (očakávané sumy). */
export async function vysledokZakazky(zakazkaId: string): Promise<{ rozpocet: Rozpocet; vysledok: VysledokZakazky }> {
  const rozpocet = await rozpocetZakazky(zakazkaId)
  return { rozpocet, vysledok: vypocitajZakazku(rozpocet) }
}

/** Suma ako na obrazovke („66 131,21 €“) – regulárny výraz s ľubovoľnou (aj pevnou) medzerou. */
export function suma(x: string | null): RegExp {
  return new RegExp(eur(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s\u00a0\u202f]/g, '[\\s\\u00a0\\u202f]'))
}

/** Otvorí Ponuku zákazky (aktivuje ju cookie) a počká na nadpis. */
export async function otvorPonuku(page: Page, zakazkaId: string): Promise<void> {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit?ciel=ponuka`)
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
}

/** Zapne / vypne interné údaje v prehliadači pred načítaním stránky (kľúč `macguyver.interne-udaje`). */
export async function interneUdajeVPrehliadaci(page: Page, zapnute: boolean): Promise<void> {
  await page.addInitScript((h) => window.localStorage.setItem('macguyver.interne-udaje', h), zapnute ? '1' : '0')
}

/**
 * Časti obrazovky Ponuka (Vzhľad B §4.5): box s tabuľkou konfigurátorov (`zoznam`, riadky `tr[data-modul]`) a súčtami,
 * vpravo (od 1 280 px) boxy Kontrola pred odoslaním a Odoslanie (`ciny`), pod tabuľkou Texty ponuky a Vydané ponuky.
 */
export function ponuka(page: Page) {
  const zoznam = page.locator('[data-rz="obsah-ponuky"]')
  return {
    koren: page.locator('[data-rz="ponuka"]'),
    hlavicka: page.locator('[data-rz="hlavicka-ponuky"]'),
    stavVerzie: page.locator('[data-rz="stav-verzie"]'),
    zoznam,
    /** riadky tabuľky konfigurátorov (bez hlavičky) */
    riadky: zoznam.locator('tr[data-modul]'),
    riadok: (kod: string) => zoznam.locator(`tr[data-modul="${kod}"]`),
    /** interné bunky riadku (iba so zapnutým „Zobraziť náklad a zisk“): `naklad`, `zisk`, `prirazka` */
    interneBunka: (kod: string, bunka: 'naklad' | 'zisk' | 'prirazka') => zoznam.locator(`tr[data-modul="${kod}"] [data-rz="${bunka}"]`),
    sucty: page.locator('[data-rz="sucty-ponuky"]'),
    spoluSDph: page.locator('[data-rz="spolu-s-dph"]'),
    ziskSpolu: page.locator('[data-rz="zisk-spolu"]'),
    vypnute: page.locator('[data-rz="vypnute-z-ponuky"]'),
    interne: page.getByRole('checkbox', { name: 'Zobraziť náklad a zisk (vidíte iba vy, klient nie)' }),
    kontrola: page.locator('[data-rz="kontrola-ponuky"]'),
    texty: page.locator('[data-rz="texty-ponuky"]'),
    /** box Odoslanie (Stiahnuť ponuku (PDF), Odoslať klientovi, Náhľad pre klienta, Excel) */
    ciny: page.locator('[data-rz="ciny-ponuky"]'),
    spatNaSkladanie: page.locator('[data-rz="spat-na-skladanie"]'),
    vydane: page.locator('[data-rz="vydane-ponuky"]'),
    /** riadky tabuľky vydaných ponúk (`data-vydana` = číslo verzie) */
    vydaneRiadky: page.locator('[data-rz="vydane-ponuky"] tr[data-vydana]'),
    prazdna: page.locator('[data-rz="prazdna-ponuka"]'),
  }
}

/** Otvorí ponuku ⋯ riadku konfigurátora a vráti ju (`menu`). */
export async function akcieKonfiguratora(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
  const menu = page.getByRole('menu', { name: `Ďalšie akcie – ${nazov}` })
  await expect(menu).toBeVisible()
  return menu
}

/** Rozbalí Texty ponuky a v nich jeden konfigurátor (tlačidlo „01 Stavba – práca“); vráti jeho obsah. */
export async function otvorTextyKonfiguratora(page: Page, oznacenie: string): Promise<Locator> {
  const texty = ponuka(page).texty
  const hlavne = texty.getByRole('button', { name: 'Texty ponuky – úvod, poznámky, termíny a platby' })
  if ((await hlavne.getAttribute('aria-expanded')) !== 'true') await hlavne.click()
  const tlacidlo = texty.getByRole('button', { name: new RegExp(`^${oznacenie.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  const id = await tlacidlo.getAttribute('aria-controls')
  return page.locator(`[id="${id}"]`)
}

/** Text PDF z adresy exportu cez `pdftotext` (poppler-utils): rozloženie strany, s `raw` poradie obsahu; medzery zjednotené. */
export async function textPdf(page: Page, adresa: string, { raw = false }: { raw?: boolean } = {}): Promise<string> {
  const odpoved = await page.request.get(adresa)
  expect(odpoved.status(), adresa).toBe(200)
  return pdfNaText(Buffer.from(await odpoved.body()), raw)
}

/** Text PDF (Buffer) cez `pdftotext`, medzery zjednotené. */
export function pdfNaText(pdf: Buffer, raw = false): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'macguyver-e2e-ponuka-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, pdf)
    return normalizujText(execFileSync('pdftotext', ['-enc', 'UTF-8', raw ? '-raw' : '-layout', subor, '-'], { encoding: 'utf8' }))
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

/** Šírka dokumentu nepresahuje okno (bez vodorovného posuvu stránky). */
export async function bezVodorovnehoPosuvu(page: Page): Promise<void> {
  const [w, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(w).toBeLessThanOrEqual(okno as number)
}

/** Zbiera chyby konzoly a stránky; na konci testu `expect(chyby).toEqual([])`. */
export function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('pageerror', (e) => chyby.push(e.message))
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  return chyby
}
