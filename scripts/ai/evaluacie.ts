// Evaluácie AI proti skutočnému Claude API (stojí peniaze – spúšťať zriedka):
//   DATABASE_URL_TEST=… corepack pnpm ai:evaluacie [kód prípadu …]
// Beží výhradne nad testovacou databázou (DATABASE_URL_TEST, názov končí na _test): zmigruje ju, doplní vzorovú
// zákazku, Správu zo vzoru a používateľa „AI evaluácie“, spustí sprievodcu pre 5 prípadov, príkazy poradcu (aj mimo
// Stavby), agenta, práce z voľného textu v dynamickom konfigurátore (kolo k11) a návrh cien s AI a vypíše kontroly
// a spotrebu (tokeny, cache, náklad v USD). Kľúč sa nikdy nevypisuje. Výstup: tabuľka a návratový kód 0 / 1.
// Suchý beh bez API: ANTHROPIC_API_KEY= AI_MOCK_SUBOR=e2e/ai-mock.json … ai:evaluacie prace-skladanie prace-vymery prace-nic prace-veci prace-mriezka prace-karty
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { and, eq, gte, sql } from 'drizzle-orm'

import {
  pripravaAgenta,
  PRIPADY_AGENTA,
  PRIPADY_CIEN,
  PRIPADY_PORADCU,
  PRIPADY_PRACE,
  PRIPADY_SPRIEVODCU,
  vyhodnotAgenta,
  vyhodnotCeny,
  vyhodnotPlan,
  vyhodnotPrace,
  vyhodnotPrikaz,
  type Kontrola,
} from '../../lib/ai/evaluacie/pripady.ts'
import { ziskajTransport } from '../../lib/ai/klient.ts'
import { modelZProstredia } from '../../lib/ai/konfiguracia.ts'
import { vykonajPrikazAgenta } from '../../lib/ai/agent.ts'
import { navrhyCien, vykonajPrikaz } from '../../lib/ai/poradca.ts'
import type { KontextPoziadavky } from '../../lib/ai/spolocne.ts'
import { planSprievodcu } from '../../lib/ai/sprievodca.ts'
import { podkladyPracDb } from '../../lib/ai/data.ts'
import { kodyPrac } from '../../lib/ai/kontext.ts'
import { aktivneDefinicieDb, nacitajDefinicie, sablonaMiestnostiDb } from '../../lib/data/jadro/definicie.ts'
import { naplnSpravu } from '../../lib/data/jadro/naplnenie-spravy.ts'
import { nacitajVerziu } from '../../lib/data/jadro/riadky.ts'
import { praceNavrhu } from '../../lib/konfigurator/dynamicky/prace.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { dotknuteEntity, type Operacia } from '../../lib/operacie/index.ts'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../../lib/data/jadro/seed.ts'
import { zalozPrazdnuZakazkuDb, zalozZakazkuZoVzoruDb } from '../../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { migrujDatabazu } from '../../lib/db/migracie.ts'
import { aiNavrh, aiSpotreba, nastavenia, pouzivatel } from '../../lib/db/schema/index.ts'

const adresa = process.env.DATABASE_URL_TEST
if (!adresa) {
  console.error('Chýba DATABASE_URL_TEST – evaluácie bežia iba nad testovacou databázou.')
  process.exit(1)
}
overTestovaciuDatabazu(adresa)
const transport = ziskajTransport()
if (!transport) {
  console.error('Chýba ANTHROPIC_API_KEY – evaluácie potrebujú skutočné API (alebo AI_MOCK_SUBOR na suchý beh).')
  process.exit(1)
}

const vyber = process.argv.slice(2)
const db = vytvorDatabazu(adresa, { maxSpojeni: 3, nazov: 'rozpocet-ai-evaluacie', limitPrikazuMs: 120_000 })
const POUZIVATEL = 'ai-evaluacie'
let zlyhalo = 0

type Spotreba = { volania: number; vstup: number; vystup: number; cacheCitanie: number; cacheZapis: number; naklad: number }

async function spotrebaOd(od: Date): Promise<Spotreba> {
  const [r] = await db
    .select({
      volania: sql<number>`count(*)::int`,
      vstup: sql<number>`coalesce(sum(${aiSpotreba.tokenyVstup}), 0)::int`,
      vystup: sql<number>`coalesce(sum(${aiSpotreba.tokenyVystup}), 0)::int`,
      cacheCitanie: sql<number>`coalesce(sum(${aiSpotreba.tokenyCacheCitanie}), 0)::int`,
      cacheZapis: sql<number>`coalesce(sum(${aiSpotreba.tokenyCacheZapis}), 0)::int`,
      naklad: sql<string>`coalesce(sum(${aiSpotreba.nakladUsd}), 0)::text`,
    })
    .from(aiSpotreba)
    .where(and(eq(aiSpotreba.pouzivatelId, POUZIVATEL), gte(aiSpotreba.kedy, od)))
  return { ...(r as Omit<Spotreba, 'naklad'>), naklad: Number(r?.naklad ?? 0) }
}

/** Príprava zákazky operáciami – bežná dávka cez `ulozDavkuDb` (strážca generovaných riadkov, audit), ako z rozhrania. */
async function ulozOperacie(verziaId: string, operacie: readonly Operacia[], verzieRiadkov: Readonly<Record<string, number>>): Promise<void> {
  if (operacie.length === 0) return
  const ocakavaneVerzie = Object.fromEntries(dotknuteEntity([...operacie]).map((k) => [k, verzieRiadkov[k] ?? null]))
  const v = await ulozDavkuDb(db, { id: randomUUID(), verziaRozpoctuId: verziaId, operacie: [...operacie], ocakavaneVerzie, zdroj: 'rucne', spatZnova: null, navrhId: null }, POUZIVATEL)
  if (!v.ok) throw new Error(`Príprava zákazky sa neuložila: ${'sprava' in v ? v.sprava : v.dovod}`)
}

function vypis(nazov: string, kontroly: Kontrola[], spotreba: Spotreba, ms: number) {
  const ok = kontroly.every((k) => k.ok)
  if (!ok) zlyhalo++
  console.log(`\n${ok ? '✔' : '✘'} ${nazov}  (${(ms / 1000).toFixed(1)} s)`)
  for (const k of kontroly) console.log(`   ${k.ok ? '✔' : '✘'} ${k.nazov}${k.detail ? ` – ${k.detail}` : ''}`)
  console.log(
    `   spotreba: ${spotreba.volania} volaní, vstup ${spotreba.vstup}, výstup ${spotreba.vystup}, cache čítanie ${spotreba.cacheCitanie}, zápis ${spotreba.cacheZapis}, náklad ${spotreba.naklad.toFixed(4)} USD`,
  )
}

try {
  await migrujDatabazu(db)
  await db.execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await db.update(nastavenia).set({ aiZapnute: true }).where(eq(nastavenia.id, 1))
  await seedVzorovejZakazky(db, readFileSync(resolve(process.cwd(), SUBOR_VZORU)))
  // Správa zo vzoru (definícia dynamického konfigurátora 01, šablóny miestností) – idempotentne
  await naplnSpravu(db)
  await db.insert(pouzivatel).values({ id: POUZIVATEL, name: 'AI evaluácie', email: 'ai-evaluacie@rozpocet.invalid', role: 'rozpoctar', emailVerified: true }).onConflictDoNothing()

  console.log(`Evaluácie AI – model ${modelZProstredia()}, transport ${transport.druh}`)
  const zaciatok = new Date()
  const k: KontextPoziadavky = { db, pouzivatelId: POUZIVATEL, zakazkaId: null, verziaId: null, rozpocet: null, citlive: {}, minimalnaPrirazka: null }

  for (const p of PRIPADY_SPRIEVODCU) {
    if (vyber.length && !vyber.includes(p.kod)) continue
    const od = new Date()
    const v = await planSprievodcu({ ...k, udalost: (u) => u.typ === 'nastroj' && process.stdout.write(`   · ${u.nazov}\n`) }, p.vstup)
    if (v.stav !== 'plan') {
      vypis(p.nazov, [{ nazov: 'plán vznikol', ok: false, detail: v.sprava }], await spotrebaOd(od), Date.now() - od.getTime())
      continue
    }
    const [n] = await db.select({ operacie: aiNavrh.operacie }).from(aiNavrh).where(eq(aiNavrh.id, v.plan.id))
    vypis(p.nazov, vyhodnotPlan(p, v.plan, n?.operacie ?? null), await spotrebaOd(od), Date.now() - od.getTime())
    console.log(`   konfigurátory: ${v.plan.moduly.filter((m) => m.zapnuty).map((m) => m.kod).join(', ')}`)
    console.log(`   výmery: ${v.plan.vymery.map((x) => `${x.kod} ${x.hodnota}`).join(', ')}`)
    console.log(`   odhad: ${v.plan.odhadSumy.bezDph} € bez DPH ± ${v.plan.odhadSumy.rozptylPercent} % (${v.plan.odhadSumy.bezCeny} bez ceny)`)
    console.log(`   otázky: ${v.plan.otazky.join(' | ')}`)
  }

  for (const p of PRIPADY_PORADCU) {
    if (vyber.length && !vyber.includes(p.kod)) continue
    const z = await db.transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'AI evaluácia – poradca' }, POUZIVATEL))
    const s = await nacitajVerziu(db, z.verziaId)
    const od = new Date()
    const v = await vykonajPrikaz({ ...k, zakazkaId: z.zakazkaId, verziaId: z.verziaId, rozpocet: s?.rozpocet ?? null }, p.modul, p.prikaz)
    vypis(p.nazov, vyhodnotPrikaz(p, v), await spotrebaOd(od), Date.now() - od.getTime())
    if (v.stav === 'navrh') console.log(`   vysvetlenie: ${v.odovodnenie}`)
  }

  for (const p of PRIPADY_AGENTA) {
    if (vyber.length && !vyber.includes(p.kod)) continue
    const z = await db.transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'AI evaluácia – agent' }, POUZIVATEL))
    // konfigurátory, ktoré má návrh zapnúť, pred príkazom vypnúť (zákazka zo vzoru má zapnuté všetky)
    const pred = await nacitajVerziu(db, z.verziaId)
    if (pred) await ulozOperacie(z.verziaId, pripravaAgenta(p, pred.rozpocet), pred.verzieRiadkov)
    const s = await nacitajVerziu(db, z.verziaId)
    // podklady ako v aplikácii (app/api/ai/agent): definície pripnuté zákazkou aj aktívne – zákazka s voľbami
    // dynamických konfigurátorov (práce, materiál) sa pri novej miestnosti zosúlaďuje s nimi
    const aktivneAgenta = await aktivneDefinicieDb(db)
    const moduly = s?.rozpocet.moduly ?? []
    const definicieAgenta = await nacitajDefinicie(db, [...new Set([...moduly.flatMap((m) => (m.konfig ? [m.konfig.definiciaId] : [])), ...Object.values(aktivneAgenta)])])
    const podkladyAgenta = s
      ? await podkladyPracDb(db, { rozpocet: s.rozpocet, definicie: definicieAgenta, aktivneDefinicie: aktivneAgenta }, moduly.filter((m) => m.zapnuty).map((m) => m.kod))
      : {}
    const od = new Date()
    const v = await vykonajPrikazAgenta({ ...k, zakazkaId: z.zakazkaId, verziaId: z.verziaId, rozpocet: s?.rozpocet ?? null }, p.obrazovka, p.prikaz, podkladyAgenta)
    vypis(p.nazov, vyhodnotAgenta(p, v), await spotrebaOd(od), Date.now() - od.getTime())
    if (v.stav === 'navrh') console.log(`   vysvetlenie: ${v.odovodnenie}`)
  }

  // práce z voľného textu (kolo k11): prázdna zákazka so zapnutým 01 a miestnosťami zo šablón (operáciami)
  const sablony = await sablonaMiestnostiDb(db)
  for (const p of PRIPADY_PRACE) {
    if (vyber.length && !vyber.includes(p.kod)) continue
    const z = await db.transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'AI evaluácia – práce' }, POUZIVATEL))
    const pred = (await nacitajVerziu(db, z.verziaId))!
    const modul = p.modul ?? 'stavba-praca'
    const priprava: Operacia[] = pred.rozpocet.moduly.some((m) => m.kod === modul && !m.zapnuty) ? [{ typ: 'modul.uprav', modul, zmeny: { zapnuty: true } }] : []
    // miestnosti prípadu namiesto tých, ktoré nová zákazka dostala zo šablóny (kódy za doterajšími – voľby ich nemajú)
    for (const m of pred.rozpocet.miestnosti) priprava.push({ typ: 'miestnost.odstran', kod: m.kod })
    const prvy = pred.rozpocet.miestnosti.length + 1
    p.miestnosti.forEach((nazov, i) => {
      const s = sablony.find((x) => x.nazov === nazov)
      if (!s) throw new Error(`Šablóna miestnosti „${nazov}“ v Správe nie je (naplnSpravu).`)
      priprava.push({ typ: 'miestnost.pridaj', miestnost: { kod: `m${prvy + i}`, nazov, dlzka: s.dlzka ?? '3', sirka: s.sirka ?? '3', vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] } })
    })
    await ulozOperacie(z.verziaId, priprava, pred.verzieRiadkov)
    const s = (await nacitajVerziu(db, z.verziaId))!
    const aktivne = await aktivneDefinicieDb(db)
    const definicie = await nacitajDefinicie(db, [...new Set([...s.rozpocet.moduly.flatMap((m) => (m.konfig ? [m.konfig.definiciaId] : [])), ...Object.values(aktivne)])])
    const kody = s.rozpocet.moduly.filter((m) => m.zapnuty).map((m) => m.kod)
    const podklady = await podkladyPracDb(db, { rozpocet: s.rozpocet, definicie, aktivneDefinicie: aktivne }, p.obrazovka === 'skladanie' ? [modul] : kody)
    const kodyPracModelu = kodyPrac(Object.values(podklady.dynamicke))
    const kk = { ...k, zakazkaId: z.zakazkaId, verziaId: z.verziaId, rozpocet: s.rozpocet }
    const od = new Date()
    const v = p.obrazovka === 'skladanie' ? await vykonajPrikaz(kk, modul, p.prikaz, podklady) : await vykonajPrikazAgenta(kk, p.obrazovka, p.prikaz, podklady)
    vypis(p.nazov, vyhodnotPrace(p, v, s.rozpocet, kodyPracModelu), await spotrebaOd(od), Date.now() - od.getTime())
    if (v.stav === 'navrh') {
      for (const t of praceNavrhu(s.rozpocet, definicie, v.navrh.operacie).prace) console.log(`   práca: ${t.replaceAll('\u00a0', ' ')}`)
      console.log(`   vysvetlenie: ${v.odovodnenie}`)
    } else console.log(`   odpoveď: ${v.stav === 'odpoved' ? v.text : v.sprava}`)
  }

  for (const p of PRIPADY_CIEN) {
    if (vyber.length && !vyber.includes(p.kod)) continue
    const z = await db.transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'AI evaluácia – ceny' }, POUZIVATEL))
    const s = await nacitajVerziu(db, z.verziaId)
    const od = new Date()
    const v = await navrhyCien({ ...k, zakazkaId: z.zakazkaId, verziaId: z.verziaId, rozpocet: s?.rozpocet ?? null }, p.modul, { sAi: true })
    vypis(p.nazov, vyhodnotCeny(p, v), await spotrebaOd(od), Date.now() - od.getTime())
    for (const n of v.navrhy.filter((x) => x.stav === 'navrh')) console.log(`   cena: ${n.predmet} ← ${n.zdroj?.popis ?? '—'}`)
  }

  const spolu = await spotrebaOd(zaciatok)
  console.log(
    `\nSpolu: ${spolu.volania} volaní, vstup ${spolu.vstup}, výstup ${spolu.vystup}, cache čítanie ${spolu.cacheCitanie}, zápis ${spolu.cacheZapis}, náklad ${spolu.naklad.toFixed(4)} USD`,
  )
  console.log(zlyhalo === 0 ? 'Všetky evaluácie prešli.' : `Neprešlo: ${zlyhalo}.`)
  process.exitCode = zlyhalo === 0 ? 0 : 1
} catch (e) {
  console.error('Evaluácie zlyhali:', e instanceof Error ? e.message.split('\n')[0] : e)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
