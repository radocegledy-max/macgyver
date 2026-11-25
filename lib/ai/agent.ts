/**
 * Agent mimo konfigurátora (iba server, kolo k10, docs/AGENT.md §4 bod 3): voľný príkaz v zákazke (krok 1, 2, 4,
 * údaje zákazky), ktorý nevyriešil skript firmy ani pravidlo bez AI. Účel `agent` (úsporné nastavenie ako `poradca`),
 * dnešné návrhové nástroje (konfigurátory, výmery, položky do konfigurátora, cieľ prirážky, scenár, čítanie) a nový
 * nástroj `navrhni_miestnosti`. Výsledok je jeden návrh s rozdielom z enginu (Prijať / Zamietnuť ako v Skladaní).
 *
 * Súkromie ako všade v AI vrstve: kontext zákazky iba cez `textKontextu` (bez klienta a názvu zákazky, maskovanie
 * citlivých reťazcov v `pripravBeh`); text príkazu sa do modelu posiela iba v značke `<prikaz>`.
 */
import { z } from '@/lib/zod'
import type { Rozpocet } from '@/lib/kalkulacia'
import { parseNum } from '@/lib/kalkulacia/format'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, naPresnost, rozdielDavky } from '@/lib/operacie'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'

import { novyKontextBehu, type KontextBehu } from './beh'
import { HLASKY, hlaskaNerozpoznany } from './hlasky'
import { textKontextu } from './kontext'
import { ulozNavrh } from './navrhy'
import { ChybaNastroja, NASTROJE, type NastrojAi } from './nastroje'
import type { NovyNavrh } from './prikaz'
import { POKYNY } from './prompty'
import { spustiSlucku } from './slucka'
import { dataPoziadavky, dnesPoziadavky, jeBezAi, pripravBeh, type KontextPoziadavky } from './spolocne'
import { normalizuj } from './text'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import type { RiadokZhrnutia, TypNavrhu, VysledokPrikazu } from './typy'

/** Kód novej miestnosti: prvý voľný `m1`, `m2` … (ako editor miestností). */
function dalsiKod(obsadene: ReadonlySet<string>): string {
  let i = 1
  while (obsadene.has(`m${i}`)) i++
  return `m${i}`
}

const rozmer = z.union([z.string().max(20), z.number()]).describe('Rozmer v metroch, číslo s desatinnou bodkou, napr. „2.5“.')

/**
 * Nový nástroj agenta: miestnosti zákazky (krok Výmery). Pridá miestnosti s rozmermi; riadky dynamických
 * konfigurátorov s voľbami sa zosúladia (`operacieKonfiguratora`), takže návrh prejde strážcom pri uložení.
 */
const navrhniMiestnosti: NastrojAi = {
  nazov: 'navrhni_miestnosti',
  popis:
    'Navrhne nové miestnosti zákazky (názov, dĺžka a šírka v m, voliteľne svetlá výška, počet dverí a okien). Plochy podláh, stien a stropov z nich vypočíta engine. Existujúce miestnosti nemení.',
  schema: z.strictObject({
    miestnosti: z
      .array(
        z.strictObject({
          nazov: z.string().min(1).max(200).describe('Názov miestnosti, napr. „Obývačka“, „Kúpeľňa“.'),
          dlzka: rozmer,
          sirka: rozmer,
          vyska: rozmer.optional(),
          dvere: z.number().int().min(0).max(20).optional(),
          okna: z.number().int().min(0).max(20).optional(),
        }),
      )
      .min(1)
      .max(30),
    dovod: z.string().max(300).describe('Prečo (krátko, pre rozpočtára).'),
  }) as unknown as NastrojAi['schema'],
  stav: 'Pripravujem miestnosti…',
  async spusti(vstup, k: KontextBehu) {
    const v = vstup as { miestnosti: { nazov: string; dlzka: string | number; sirka: string | number; vyska?: string | number; dvere?: number; okna?: number }[] }
    const cislo = (x: string | number | undefined, co: string) => {
      if (x === undefined) return null
      const n = parseNum(String(x))
      if (n === null || d(n).lte(0) || d(n).gt(100)) throw new ChybaNastroja(`${co} musí byť kladné číslo v metroch (najviac 100).`)
      return naPresnost(n, 'mnozstvo')
    }
    const obsadene = new Set(k.pracovny.miestnosti.map((m) => m.kod))
    const ops: Operacia[] = v.miestnosti.map((m) => {
      const kod = dalsiKod(obsadene)
      obsadene.add(kod)
      return {
        typ: 'miestnost.pridaj',
        miestnost: {
          kod,
          nazov: m.nazov.trim().slice(0, 200),
          dlzka: cislo(m.dlzka, `Dĺžka „${m.nazov}“`),
          sirka: cislo(m.sirka, `Šírka „${m.nazov}“`),
          vyska: cislo(m.vyska, `Výška „${m.nazov}“`),
          dvere: m.dvere ?? 1,
          okna: m.okna ?? 0,
          znacky: [],
        },
      } satisfies Operacia
    })
    let davka: Operacia[] = ops
    if (k.definicie) {
      try {
        davka = operacieKonfiguratora(k.pracovny, k.definicie, { miestnosti: ops }, k.noveId)
      } catch (e) {
        throw new ChybaNastroja(e instanceof Error ? e.message : 'Miestnosti sa nepodarilo prepočítať v konfigurátoroch.')
      }
    }
    const a = aplikujDavku(k.pracovny, davka)
    if (!a.ok) throw new ChybaNastroja(a.chyba.dovod)
    k.pracovny = a.rozpocet
    k.operacie.push(...davka)
    return { miestnosti: k.pracovny.miestnosti.map((m) => ({ nazov: m.nazov, dlzka: m.dlzka, sirka: m.sirka })), zakazka: { bezDph: vypocitajZakazku(k.pracovny).dph.zaklad } }
  },
}

/** Nástroje agenta: dnešné (bez návrhu ceny – ceny rieši Skladanie) + miestnosti; pevné poradie kvôli cache. */
export const NASTROJE_AGENTA: readonly NastrojAi[] = [...NASTROJE.filter((n) => n.nazov !== 'navrhni_cenu' && n.nazov !== 'skontroluj_modul'), navrhniMiestnosti]

function skratText(t: string, max = 600): string {
  const s = t.replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function typNavrhu(operacie: readonly Operacia[]): TypNavrhu {
  const typy = new Set(operacie.map((o) => o.typ))
  if ([...typy].every((t) => t === 'modul.uprav')) return 'moduly'
  if ([...typy].every((t) => t === 'polozka.pridaj' || t === 'sekcia.pridaj')) return 'polozky'
  if ([...typy].every((t) => t === 'vymera.uprav' || t === 'vymera.pridaj')) return 'vymery'
  return 'prikaz'
}

/** Riadky „stará → nová“ za celú zákazku (predaj bez DPH, zisk, zapnuté konfigurátory). */
function riadkyZakazky(n: NovyNavrh, pred: Rozpocet): RiadokZhrnutia[] {
  const z = n.rozdiel.zakazka
  const out: RiadokZhrnutia[] = z.pred.predaj !== z.po.predaj ? [{ popis: 'predaj zákazky', pred: z.pred.predaj, po: z.po.predaj, format: 'eur' }] : []
  if (z.pred.zisk !== z.po.zisk) out.push({ popis: 'zisk', pred: z.pred.zisk, po: z.po.zisk, format: 'eur' })
  const zapnute = (r: Rozpocet) => String(r.moduly.filter((m) => m.zapnuty).length)
  const a = aplikujDavku(pred, n.operacie)
  if (a.ok && zapnute(pred) !== zapnute(a.rozpocet)) out.push({ popis: 'zapnuté konfigurátory', pred: zapnute(pred), po: zapnute(a.rozpocet), format: 'cislo' })
  if (a.ok && pred.miestnosti.length !== a.rozpocet.miestnosti.length) {
    out.push({ popis: 'miestnosti', pred: String(pred.miestnosti.length), po: String(a.rozpocet.miestnosti.length), format: 'cislo' })
  }
  // bez zmeny súm a počtov aspoň predaj zákazky (rozpočtár vidí, že sa suma nemení)
  return out.length > 0 ? out : [{ popis: 'predaj zákazky', pred: z.pred.predaj, po: z.po.predaj, format: 'eur' }]
}

/** Veta bez AI pre agenta: k „Kontroly a výpočty fungujú ďalej“ patria aj skripty firmy a pravidlá (jedna veta, nie dve). */
export function bezAiAgenta(sprava: string): string {
  const KONTROLY = 'Kontroly a výpočty fungujú ďalej'
  return sprava.includes(KONTROLY) ? sprava.replace(KONTROLY, 'Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej') : `${sprava} Skripty firmy a pravidlá bez AI fungujú ďalej.`
}

/**
 * Voľný príkaz agenta v zákazke s AI. Bez AI (vypnutá, limit, bez kľúča) pokojná veta; bez zmeny odpoveď modelu.
 * `definicie` = definície dynamických konfigurátorov aktívnej zákazky (zosúladenie miestností).
 */
export async function vykonajPrikazAgenta(
  k: KontextPoziadavky,
  obrazovka: string,
  text: string,
  definicie: Readonly<Record<string, DefiniciaKonfiguratora>> = {},
): Promise<VysledokPrikazu> {
  const r = k.rozpocet
  if (!r) return { stav: 'chyba', sprava: HLASKY.zakazkaNeexistuje }
  if (text.trim() === '') return { stav: 'nerozpoznany', sprava: 'Napíšte, čo mám v zákazke spraviť.' }
  const data = dataPoziadavky(k)
  const beh = await pripravBeh(k, 'agent', data)
  if (jeBezAi(beh)) return { stav: beh.stav, sprava: bezAiAgenta(beh.sprava) }

  const kontext = novyKontextBehu({ rozpocet: r, modulKod: null, data, dnes: dnesPoziadavky(k), minimalnaPrirazka: k.minimalnaPrirazka, noveId: k.noveId })
  kontext.definicie = definicie
  const obr = normalizuj(obrazovka).replace(/[^a-z-]/g, '').slice(0, 40) || 'zakazka'
  const vysledok = await spustiSlucku({
    ...beh,
    nastroje: NASTROJE_AGENTA,
    kontext,
    sprava: `${POKYNY.agent(obr)}\n\n${textKontextu(r, null)}\n\n<prikaz>${text.trim().slice(0, 2000)}</prikaz>`,
  })
  if (vysledok.stav === 'odmietnute') return { stav: 'chyba', sprava: vysledok.sprava }
  if (jeBezAi(vysledok) && kontext.operacie.length === 0) return { stav: vysledok.stav, sprava: vysledok.sprava }

  const textModelu = 'text' in vysledok ? vysledok.text : ''
  if (kontext.operacie.length === 0) {
    return textModelu ? { stav: 'odpoved', text: skratText(textModelu, 1200) } : { stav: 'nerozpoznany', sprava: hlaskaNerozpoznany(null) }
  }
  const rozdiel = rozdielDavky(r, kontext.operacie, { minimalnaPrirazka: k.minimalnaPrirazka })
  if (!rozdiel.ok) return { stav: 'chyba', sprava: rozdiel.chyba.dovod }
  const zdroje = [...new Map(kontext.zdroje.map((x) => [`${x.typ}|${x.popis}`, x])).values()]
  const vysvetlenie = skratText(textModelu || 'Návrh pripravil agent nástrojmi aplikácie.')
  const novy: NovyNavrh = {
    typ: typNavrhu(kontext.operacie),
    nazov: skratText(text, 80),
    modul: null,
    operacie: kontext.operacie,
    rozdiel: rozdiel.rozdiel,
    vysvetlenie,
    zdroje,
    povod: 'ai',
  }
  const navrh = await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod: null, navrh: novy, ktoId: k.pouzivatelId, rozpocet: r })
  await beh.priradNavrh(vysledok.spotrebaIds, navrh.id)
  const enginu = [...new Set(kontext.odovodneniaEnginu.map((t) => t.replace(/\s*Zdroj: výpočtový engine\.$/, '')))]
  const zdrojText = zdroje.length > 0 ? ` Zdroj: ${zdroje.map((x) => x.popis).join('; ')}.` : ''
  return { stav: 'navrh', navrh, riadky: riadkyZakazky(novy, r), odovodnenie: `${[vysvetlenie, ...enginu].join(' ')}${zdrojText}`, ai: true }
}
