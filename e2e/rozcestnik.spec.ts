import { expect, test, type Page } from '@playwright/test'
import { notInArray, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { nastavenieModulu } from '../lib/db/schema/sprava.ts'
import { MODULY, predvolenyPopis } from '../lib/moduly.ts'
import { zalozTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { otvorTabulku } from './priprava/modul'
import { rozpocetZakazky } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Rozcestník = výber konfigurátora (Koncept 2 §7.1): žiadne peniaze (ani v lište), nadpis a riadok zákazky, dlaždice
// s popisom a tichým stavom, dlaždice-akcie Zhrnutie a Ponuka pre klienta, Admin skratka „Nastaviť“, hľadanie,
// klávesnica, prechod dlaždica ↔ konfigurátor (klik, Esc, Späť v prehliadači), poradie a skrytie zo Správy, rozloženie
// 1440 / 1024 / 390, obmedzený pohyb a 3D maketa.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const NB = '[\\s\\u00A0]'
const suma = (text: string) => new RegExp(text.replaceAll(' ', NB))
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok s dátami nezávisí od šírky okna')
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

const chyby: string[] = []
const poziadavky: string[] = []
const zakazky: string[] = []
test.beforeEach(async ({ page }) => {
  chyby.length = 0
  poziadavky.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  page.on('request', (r) => poziadavky.push(r.url()))
})
test.afterEach(async ({ baseURL }) => {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
  const povod = new URL(baseURL ?? '').origin
  const cudzie = poziadavky.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== povod)
  expect(cudzie, 'požiadavky na cudzie domény').toEqual([])
  // prototyp odkazoval na assety cez cestu „_blob/<id>“; v aplikácii nesmie byť ani jeden taký odkaz
  expect(poziadavky.filter((u) => u.includes(`/_${'blob'}/`)), 'odkazy na blob prototypu').toEqual([])
})

const hub = (page: Page) => page.locator('[data-rz="hub"]')
const dlazdica = (page: Page, cislo: number | 'ponuka') => page.locator(`[data-rz="hub"] [data-tile="${cislo}"]`)
/** dlaždice konfigurátorov 1–18 (bez dlaždíc-akcií Zhrnutie a Ponuka) */
const konfiguratory = (page: Page) => page.locator('[data-rz="hub"] [data-tile]:not([data-tile="19"]):not([data-tile="ponuka"])')
const hladanie = (page: Page) => page.getByRole('searchbox', { name: 'Hľadať konfigurátor' })
const listaSucty = (page: Page) => page.getByRole('banner').locator('dl')
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

async function otvorZakazku(page: Page, id: string) {
  await otvorStranku(page, `/zakazky/${id}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await pockajNaHydrataciu(page)
}

test.describe('výber konfigurátora bez peňazí (Koncept 2 §7.1)', () => {
  test('nadpis, riadok zákazky a veta; nikde suma ani percento – na rozcestníku ani v lište', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vyberte konfigurátor')
    const hero = page.locator('[data-rz="hero"]')
    await expect(hero).toContainText(/Zákazka \d{4}-\d{3,} · VZOR – s klimatizáciami · verzia\s1/)
    await expect(hero).toContainText('Každý konfigurátor poskladá z cenníka firmy svoju časť ponuky pre klienta.')
    await expect(hero.getByRole('img', { name: 'Izometrická maketa bytu' })).toBeAttached()
    // negatívne: v texte rozcestníka ani lišty nie je „€“ ani „%“; mini súčty v lište sú skryté (aj pre čítačku)
    const text = `${await hub(page).innerText()}\n${await page.getByRole('banner').innerText()}`
    expect(text).not.toMatch(/[€%]/)
    await expect(listaSucty(page)).toBeHidden()
    await expect(listaSucty(page)).toHaveAttribute('aria-hidden', 'true')
    // preč: suma s počítadlom, čipy, pás skupín, Zostáva doriešiť, filtre stavov
    await expect(page.locator('[data-rz="hero-sum"], [data-rz="todo"], [data-seg]')).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Filter konfigurátorov' })).toHaveCount(0)
    await expect(hub(page)).not.toContainText('Rozdelenie sumy')
    await expect(hub(page)).not.toContainText('Hotové')
    await expect(hub(page)).not.toContainText('bez ceny')
    // skupiny s nadpisom (bez súm) v poradí dizajnu
    await expect(hub(page).getByRole('heading', { level: 2 })).toHaveText([
      'Stavebné práce a inštalácie',
      'Povrchy, okná a dvere',
      'Interiér a vybavenie',
      'Réžia a súhrn',
    ])
  })

  test('dlaždica: odkaz s číslom, názvom, popisom a tichým stavom; prístupný názov z viditeľného textu (R44)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await expect(konfiguratory(page)).toHaveCount(18)
    const prva = dlazdica(page, 1)
    await expect(prva).toHaveJSProperty('tagName', 'A')
    await expect(prva).toHaveAttribute('href', '/modul/stavba-praca')
    await expect(prva).not.toHaveAttribute('aria-label')
    await expect(prva).toHaveAccessibleName(suma(`^01 Stavba – práca ${predvolenyPopis('stavba-praca')} 51 položiek v ponuke$`))
    // popis každého konfigurátora (predvolený, kým ho Správa nemá) a stav so skloňovaním
    for (const m of MODULY) await expect(dlazdica(page, m.cislo).locator('[data-rz="popis"]')).toHaveText(predvolenyPopis(m.kod))
    await expect(dlazdica(page, 6)).toContainText(suma('1 položka v ponuke'))
    await expect(dlazdica(page, 7)).toContainText(suma('2 položky v ponuke'))
    // Batérie: 37 položiek, 6 mimo súčtu (klient ich neuvidí)
    await expect(dlazdica(page, 9)).toContainText(suma('31 položiek v ponuke'))
    // dlaždice-akcie na konci bez súm
    await expect(dlazdica(page, 19)).toHaveAttribute('href', '/zhrnutie')
    await expect(dlazdica(page, 19)).toHaveAccessibleName('Súhrn zákazky Zhrnutie Celá zákazka po konfigurátoroch a skupinách, DPH a exporty.')
    await expect(dlazdica(page, 'ponuka')).toHaveAttribute('href', '/ponuka')
    await expect(dlazdica(page, 'ponuka')).toHaveAccessibleName(suma('^Výstup zákazky Ponuka pre klienta Náhľad, kontrola pred odoslaním a PDF. 18 konfigurátorov v ponuke$'))
    // Rozpočtár nemá skratku „Nastaviť“; žiadny ovládací prvok nie je vnorený v inom (platné HTML)
    await expect(hub(page).getByRole('link', { name: /^Nastaviť/ })).toHaveCount(0)
    await expect(hub(page).locator('a a, a button, button a, button button')).toHaveCount(0)
  })

  test('prázdna zákazka: všade „Nič nevybrané“, hlavička konfigurátora bez zeleného „Hotové“', async ({ page }, info) => {
    const id = await zalozTestovaciuZakazku(`E2E Rozcestník ${info.project.name} prázdna`)
    zakazky.push(id)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorZakazku(page, id)
    await expect(hub(page).locator('[data-stav="nic"]')).toHaveCount(18)
    await expect(dlazdica(page, 7)).toContainText('Nič nevybrané')
    await expect(dlazdica(page, 'ponuka')).toContainText('Zatiaľ nič v ponuke')
    await dlazdica(page, 7).click()
    await expect(page).toHaveURL('/modul/okna')
    const hlavicka = page.locator('[data-rz="ovl"] header').first()
    await expect(hlavicka.locator('[data-rz="stav-modulu"]')).toHaveText('Nič nevybrané')
    await expect(hlavicka).not.toContainText('Hotové')
  })

  test('vypnutý konfigurátor je stlmený so „Zapnúť“, ktoré ho zapne (operácia, uloží sa)', async ({ page }, info) => {
    iba1440()
    const id = await zalozZakazkuZoVzoru(`E2E Rozcestník ${info.project.name} vypnutý`)
    zakazky.push(id)
    await otvorZakazku(page, id)
    // vypnúť Okná v Ponuke („v ponuke“ = modul.zapnuty)
    await otvorStranku(page, '/ponuka')
    await page.locator('[data-rz="obsah-ponuky"]').getByRole('checkbox', { name: /Okná/ }).uncheck()
    await ulozene(page)
    await otvorStranku(page, '/')
    await expect(dlazdica(page, 7)).toContainText('Vypnutý')
    await expect(dlazdica(page, 'ponuka')).toContainText(suma('17 konfigurátorov v ponuke'))
    const zapnut = hub(page).getByRole('button', { name: 'Zapnúť Okná' })
    await expect(zapnut).toBeEnabled()
    await zapnut.click()
    await expect(zapnut).toHaveCount(0)
    await expect(dlazdica(page, 7)).toContainText(suma('2 položky v ponuke'))
    // operácia sa uložila (rozcestník bežné „uložené“ neukazuje – overí sa v databáze)
    await expect.poll(async () => (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')?.zapnuty, { timeout: 15_000 }).toBe(true)
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(dlazdica(page, 7)).not.toContainText('Vypnutý')
  })
})

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('tichá skratka „Nastaviť“ na každej dlaždici: súrodenec odkazu, vlastné miesto v poradí Tab', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorZakazku(page, VZOR)
    await expect(hub(page).getByRole('link', { name: /^Nastaviť / })).toHaveCount(18)
    for (const m of MODULY) {
      await expect(hub(page).getByRole('link', { name: `Nastaviť ${m.nazov}`, exact: true })).toHaveAttribute('href', `/sprava/konfiguratory/${m.kod}`)
    }
    await expect(hub(page).locator('a a, a button, button a, button button')).toHaveCount(0)
    const skratka = hub(page).getByRole('link', { name: 'Nastaviť Stavba – práca' })
    await expect(skratka).toHaveText('Nastaviť')
    // prístupný názov dlaždice ostáva bez „Nastaviť“
    await expect(dlazdica(page, 1)).toHaveAccessibleName(suma(`^01 Stavba – práca ${predvolenyPopis('stavba-praca')} 51 položiek v ponuke$`))
    // klávesnica: z dlaždice Tab na jej „Nastaviť“, ďalší Tab na ďalšiu dlaždicu
    await dlazdica(page, 1).focus()
    await page.keyboard.press('Tab')
    await expect(skratka).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dlazdica(page, 2)).toBeFocused()
    // skratka leží v dlaždici (pri čísle), nie mimo nej
    const s = await skratka.boundingBox()
    const d = await dlazdica(page, 1).boundingBox()
    expect(s && d && s.x > d.x && s.x + s.width <= d.x + d.width && s.y > d.y && s.y + s.height < d.y + d.height).toBe(true)
  })
})

test.describe('poradie a skrytie zo Správy → Konfigurátory', () => {
  type Riadok = { modul_kod: string; poradie: number; skryty: boolean }
  async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
    const adresa = process.env.DATABASE_URL_TEST as string
    overTestovaciuDatabazu(adresa)
    const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
    try {
      return await akcia(db)
    } finally {
      await db.$client.end()
    }
  }

  test('poradie v rámci skupiny, skrytá dlaždica bez položiek zmizne, s položkami ostane označená (bez sumy)', async ({ page }, info) => {
    iba1440()
    const zaloha = await sDatabazou(async (db) => (await db.execute(sql`select modul_kod, poradie, skryty from nastavenie_modulu`)).rows as Riadok[])
    const prazdna = await zalozTestovaciuZakazku(`E2E Rozcestník ${info.project.name} správa`)
    zakazky.push(prazdna)
    try {
      // Klimatizácie pred Elektroinštaláciu, Mobiliár skrytý (vo vzore má položky, v prázdnej zákazke nie)
      await sDatabazou(async (db) => {
        for (const m of MODULY) {
          const poradie = m.kod === 'klimatizacie' ? 4 : m.kod === 'elektroinstalacia' ? 17 : m.cislo
          await db.execute(
            sql`insert into nastavenie_modulu (modul_kod, poradie, skryty) values (${m.kod}, ${poradie}, ${m.kod === 'mobiliar'})
                on conflict (modul_kod) do update set poradie = excluded.poradie, skryty = excluded.skryty`,
          )
        }
      })
      await otvorZakazku(page, VZOR)
      const stavba = () => page.locator('[data-group="stavba"] [data-tile]').evaluateAll((el) => el.map((x) => Number(x.getAttribute('data-tile'))))
      await expect.poll(stavba).toEqual([1, 2, 3, 17, 4])
      await expect(dlazdica(page, 16)).toBeVisible()
      await expect(dlazdica(page, 16)).toContainText('skrytá v Správe')
      await expect(dlazdica(page, 16)).toContainText(suma('10 položiek v ponuke'))
      await expect(dlazdica(page, 16)).not.toContainText('€')
      // číselná skratka otvára podľa čísla modulu, nie podľa poradia dlaždíc
      await page.keyboard.press('4')
      await expect(page).toHaveURL('/modul/elektroinstalacia')
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL('/')

      await otvorZakazku(page, prazdna)
      await expect(dlazdica(page, 16)).toHaveCount(0)
      await expect(konfiguratory(page)).toHaveCount(17)
      await expect(hub(page).locator('[data-rz="skryta"]')).toHaveCount(0)
    } finally {
      await sDatabazou(async (db) => {
        const kody = zaloha.map((r) => r.modul_kod)
        for (const r of zaloha) await db.execute(sql`update nastavenie_modulu set poradie = ${r.poradie}, skryty = ${r.skryty} where modul_kod = ${r.modul_kod}`)
        if (kody.length > 0) await db.delete(nastavenieModulu).where(notInArray(nastavenieModulu.modulKod, kody))
      })
    }
  })
})

test.describe('rozloženie', () => {
  test('stĺpce 5 / 3 / 1, rovnaké výšky dlaždíc v rade, popis najviac na dva riadky, akcie na konci', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(20)
    const w = sirka(page)
    const stlpce = await page
      .locator('[data-group="stavba"] [data-tile]')
      .evaluateAll((el) => new Set(el.map((x) => Math.round(x.getBoundingClientRect().left))).size)
    expect(stlpce).toBe(w >= 1280 ? 5 : w >= 1024 ? 3 : 1)
    const z = await dlazdica(page, 19).boundingBox()
    const d = await dlazdica(page, 18).boundingBox()
    if (w >= 1024) expect(z && d && z.width > d.width * 1.9).toBe(true)
    else expect(z && d && Math.round(z.width)).toBe(d && Math.round(d.width))
    // Zhrnutie a Ponuka pre klienta sú posledné dlaždice
    const poradie = await page.locator('[data-rz="hub"] [data-tile]').evaluateAll((el) => el.map((x) => x.getAttribute('data-tile')))
    expect(poradie.slice(-3)).toEqual(['18', '19', 'ponuka'])

    const kontrola = () =>
      page.evaluate(() => {
        const rady: Record<number, number[]> = {}
        for (const el of document.querySelectorAll('[data-group] [data-tile]')) {
          const b = el.getBoundingClientRect()
          ;(rady[Math.round(b.top + window.scrollY)] ??= []).push(Math.round(b.height))
        }
        return {
          nerovneRady: Object.values(rady).filter((v) => new Set(v).size > 1).length,
          orezanePopisy: [...document.querySelectorAll<HTMLElement>('[data-rz="popis"]')].filter((el) => el.scrollHeight > el.clientHeight + 1).length,
          posun: document.documentElement.scrollWidth - window.innerWidth,
        }
      })
    expect(await kontrola()).toEqual({ nerovneRady: 0, orezanePopisy: 0, posun: 0 })
    // najužšie dlaždice (5 stĺpcov pri 1 280 px)
    if (w >= 1280) {
      await page.setViewportSize({ width: 1280, height: 900 })
      expect(await kontrola()).toEqual({ nerovneRady: 0, orezanePopisy: 0, posun: 0 })
    }
  })
})

test.describe('hľadanie (§5.7)', () => {
  test('podľa čísla, názvu aj popisu bez diakritiky; dlaždice-akcie; prázdny stav', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await hladanie(page).fill('okna')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(1)
    await expect(dlazdica(page, 7)).toContainText('Okná')
    await expect(page.locator('[data-group]')).toHaveCount(1)
    // popis: „sprchy“ nájde Batérie / sanita …
    await hladanie(page).fill('sprchy')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(1)
    await expect(dlazdica(page, 9)).toBeVisible()
    await hladanie(page).fill('súhrn')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(1)
    await expect(dlazdica(page, 19)).toBeVisible()
    await hladanie(page).fill('ponuka')
    await expect(dlazdica(page, 'ponuka')).toBeVisible()
    await expect(konfiguratory(page)).toHaveCount(0)

    await hladanie(page).fill('xyz')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: 'Hľadaniu nezodpovedá žiadny konfigurátor.' })).toBeVisible()
    await hladanie(page).fill('')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(20)
  })
})

test.describe('klávesnica (§5.9)', () => {
  test('číslice otvoria modul, Esc ho zavrie a focus sa vráti na dlaždicu', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.keyboard.press('7')
    await expect(page).toHaveURL('/modul/okna')
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Rozcestník/ })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"]')).toHaveCount(0)
    await expect(dlazdica(page, 7)).toBeFocused()

    // „1“ čaká na druhú číslicu: 1 + 3 = 13
    await page.keyboard.press('1')
    await page.keyboard.press('3')
    await expect(page).toHaveURL('/modul/vstavany-nabytok')
    await page.keyboard.press('Escape')
    await expect(dlazdica(page, 13)).toBeFocused()

    // v poli hľadania sa číslice píšu, modul sa neotvorí
    await hladanie(page).fill('')
    await hladanie(page).press('5')
    await expect(hladanie(page)).toHaveValue('5')
    await expect(page).toHaveURL('/')
  })

  test('šípky medzi dlaždicami aj na dlaždice-akcie, Enter otvorí', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await dlazdica(page, 1).focus()
    await page.keyboard.press('ArrowRight')
    await expect(dlazdica(page, 2)).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(dlazdica(page, 1)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    // pod dlaždicou 1 je v jednom stĺpci 2, v troch 4 (Elektroinštalácia), v piatich 5 (prvá v Povrchoch)
    const w = sirka(page)
    await expect(dlazdica(page, w >= 1280 ? 5 : w >= 1024 ? 4 : 2)).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(dlazdica(page, 1)).toBeFocused()
    // z poslednej dlaždice konfigurátora na Zhrnutie
    await dlazdica(page, 18).focus()
    await page.keyboard.press(w >= 768 ? 'ArrowRight' : 'ArrowDown')
    await expect(dlazdica(page, 19)).toBeFocused()
    await dlazdica(page, 1).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/stavba-praca')
  })
})

test.describe('prechod dlaždica ↔ konfigurátor', () => {
  test('klik na dlaždicu: roztiahnutie z dlaždice, súčty v konfigurátore a v lište, Esc späť bez súčtov', async ({ page }) => {
    await otvorStranku(page, '/')
    const prva = dlazdica(page, 1)
    await prva.scrollIntoViewIfNeeded()
    // počas prechodu má prekrytie clip-path (inset z obdĺžnika dlaždice)
    await page.evaluate(() => {
      const z: string[] = []
      ;(window as unknown as { __clip: string[] }).__clip = z
      new MutationObserver(() => {
        const o = document.querySelector<HTMLElement>('[data-rz="ovl"]')
        if (o?.style.clipPath) z.push(o.style.clipPath)
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true })
    })
    await prva.click()
    await expect(page).toHaveURL('/modul/stavba-praca')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
    await expect(ram).toContainText('Konfigurátor 01 · Stavebné práce a inštalácie')
    // peniaze sú v konfigurátore (hlavička modulu) a v lište, nie na rozcestníku
    await expect(ram.locator('dl')).toContainText(suma('Predaj bez DPH8 893,58 €'))
    await expect(ram.locator('dl')).toContainText(suma('Náklad7 411,32 €'))
    await expect(ram.locator('dl')).toContainText(suma('Zisk1 482,26 €'))
    await expect(ram.locator('dl')).toContainText(suma('S DPH 23 %10 939,11 €'))
    await expect(ram.locator('dl')).toContainText(suma('Prirážka20,0 %'))
    await expect(ram.locator('dl')).toContainText(suma('Marža16,7 %'))
    await expect(ram).toContainText(suma('4 položky bez ceny'))
    if (sirka(page) >= 1360) await expect(listaSucty(page)).toContainText(suma('bez DPH66 131,21 €'))
    // obsah konfigurátora Stavby pod hlavičkou: predvolený pohľad Konfigurátor (kroky = sekcie), v Tabuľke výmery bytu
    await expect(ram.getByRole('navigation', { name: 'Sekcie konfigurátora' })).toBeVisible()
    await otvorTabulku(page)
    await expect(ram.getByRole('heading', { level: 2, name: 'Výmery bytu' })).toBeVisible()
    const clip = await page.evaluate(() => (window as unknown as { __clip: string[] }).__clip)
    expect(clip.some((c) => /^inset\(.+round \d/.test(c)), 'clip-path počas otvárania').toBe(true)
    await expect(ram).not.toHaveAttribute('style', /clip-path/)

    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"], [data-rz="ovl-klon"]')).toHaveCount(0)
    await expect(prva).toBeFocused()
    await expect(listaSucty(page)).toBeHidden()
  })

  test('tlačidlo „Rozcestník“, Zhrnutie (zdieľaný prechod) a modul 2 s konfigurátorom (R49)', async ({ page }) => {
    await otvorStranku(page, '/')
    await dlazdica(page, 19).click()
    await expect(page).toHaveURL('/zhrnutie')
    await expect(page.getByRole('heading', { level: 1, name: 'Zhrnutie' })).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).toContainText('Súhrn zákazky · VZOR – s klimatizáciami · verzia 1')
    await page.getByRole('button', { name: /Rozcestník/ }).click()
    await expect(page).toHaveURL('/')
    await expect(dlazdica(page, 19)).toBeFocused()

    await dlazdica(page, 2).click()
    await expect(page).toHaveURL('/modul/stavba-material')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.locator('[data-rz="konfigurator"][data-modul="stavba-material"][data-pripravene]')).toBeVisible()
    await expect(ram).not.toContainText('KONFIGURÁTOR 02')
    await expect(ram.locator('dl')).toContainText(suma('Predaj bez DPH1 881,00 €'))
    await expect(ram).toContainText(suma('46 položiek bez ceny'))
  })

  test('dlaždica Ponuka pre klienta otvorí obrazovku Ponuka', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await dlazdica(page, 'ponuka').click()
    await expect(page).toHaveURL('/ponuka')
    await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
  })

  test('otvorenie z palety Ctrl K: iba prelínanie (bez clip-path)', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.evaluate(() => {
      const z: string[] = []
      ;(window as unknown as { __styl: string[] }).__styl = z
      new MutationObserver(() => {
        const o = document.querySelector<HTMLElement>('[data-rz="ovl"]')
        if (o) z.push(`${o.style.opacity}|${o.style.clipPath}`)
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true })
    })
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('okna')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/okna')
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).not.toHaveAttribute('style', /opacity|clip-path/)
    const styly = await page.evaluate(() => (window as unknown as { __styl: string[] }).__styl)
    expect(styly.some((x) => /^0\.\d+\|$/.test(x)), 'prelínanie opacity 0 → 1').toBe(true)
    expect(styly.some((x) => x.includes('inset(')), 'bez clip-path').toBe(false)
  })

  test('Späť a Dopredu v prehliadači, priama URL', async ({ page }) => {
    await otvorStranku(page, '/')
    await dlazdica(page, 3).click()
    await expect(page).toHaveURL('/modul/zdravotechnika')
    await expect(page.getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"], [data-rz="ovl-klon"]')).toHaveCount(0)
    await expect(dlazdica(page, 3)).toBeFocused()
    await expect(page.locator('[data-rz="pod-prekrytim"]')).not.toHaveAttribute('inert')
    await page.goForward()
    await expect(page).toHaveURL('/modul/zdravotechnika')
    await expect(page.getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()

    // priama URL: prekrytie nad rozcestníkom, súčty modulu (nulový náklad → prirážka a marža „—“)
    await otvorStranku(page, '/modul/klimatizacie')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.getByRole('heading', { level: 1, name: 'Klimatizácie' })).toBeVisible()
    await expect(ram.locator('dl')).toContainText(/Prirážka—/)
    await expect(ram).toContainText('chýbajú množstvá')
    await expect(hub(page)).toBeAttached()
    await page.getByRole('button', { name: /Rozcestník/ }).click()
    await expect(page).toHaveURL('/')
    await expect(dlazdica(page, 17)).toBeFocused()
  })
})

test.describe('obmedzený pohyb a 3D', () => {
  test('prefers-reduced-motion: žiadne animácie, žiadne 3D, obrázok makety', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await page.waitForTimeout(1500)
    await expect(page.getByRole('heading', { level: 1, name: 'Vyberte konfigurátor' })).toBeVisible()
    // nič nie je skryté ani posunuté skriptom
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-rz-nabeh'))).toBe(false)
    const inline = await page
      .locator('[data-hero], [data-group], [data-bunka], [data-tile], [data-icon], [data-float]')
      .evaluateAll((el) => el.filter((x) => (x as HTMLElement).style.opacity !== '' || (x as HTMLElement).style.transform !== '').length)
    expect(inline).toBe(0)
    const javisko = page.locator('[data-rz="stage"]')
    await expect(javisko).toHaveAttribute('data-maketa', 'obrazok')
    await expect(javisko.getByRole('img', { name: 'Izometrická maketa bytu' })).toBeVisible()
    await expect(page.locator('[data-rz="three"]')).toHaveCount(0)
    expect(poziadavky.filter((u) => u.endsWith('.glb'))).toEqual([])

    // prechod bez animácie: prekrytie hneď bez clip-path
    await dlazdica(page, 1).click()
    await expect(page.locator('[data-rz="ovl"]')).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).not.toHaveAttribute('style', /clip-path|opacity/)
  })

  test('nástup: hlavička a skupiny sú po nástupe viditeľné (aj pod ohybom po scrolle)', async ({ page }) => {
    await otvorStranku(page, '/')
    await expect(page.getByRole('heading', { level: 1, name: 'Vyberte konfigurátor' })).toBeVisible()
    await expect(page.locator('[data-hero]').first()).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-rz-nabeh'))).toBe(false)
    // skupiny pod ohybom sa vysunú až pri scrolle
    for (const s of ['stavba', 'povrchy', 'interier', 'rezia']) {
      const sekcia = page.locator(`[data-group="${s}"]`)
      await sekcia.scrollIntoViewIfNeeded()
      await expect(sekcia).toHaveCSS('opacity', '1')
      await expect(sekcia.locator('[data-bunka]').first()).toHaveCSS('opacity', '1')
    }
  })

  test('3D maketa: pod 768 px sa nenačíta; inak sa načíta iba z vlastnej domény', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.waitForTimeout(2500)
    const javisko = page.locator('[data-rz="stage"]')
    const stav = await javisko.getAttribute('data-maketa')
    if (sirka(page) < 768) {
      expect(stav).toBe('obrazok')
      expect(poziadavky.filter((u) => u.endsWith('.glb'))).toEqual([])
    } else {
      // headless Chromium bez GPU nemá WebGL 2 → ostane obrázok; so softvérovým WebGL sa načíta 3D
      expect(['obrazok', 'nacitava', '3d']).toContain(stav)
    }
    await expect(javisko.getByRole('img', { name: 'Izometrická maketa bytu' })).toBeAttached()
  })

  test('three.js nie je v úvodnom balíku stránky', async ({ page }) => {
    const skripty: string[] = []
    page.on('response', async (r) => {
      if (r.request().resourceType() === 'script') skripty.push(r.url())
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/', { waitUntil: 'networkidle' })
    const obsah = await Promise.all(skripty.map((u) => page.request.get(u).then((r) => r.text())))
    expect(obsah.some((t) => t.includes('WebGLRenderer') || t.includes('GLTFLoader'))).toBe(false)
  })
})
