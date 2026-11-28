/**
 * Agent mimo konfigurátora (iba server, kolo k10, docs/AGENT.md §4 bod 3): voľný príkaz v zákazke (krok 1, 2, 4,
 * údaje zákazky), ktorý nevyriešil skript firmy ani pravidlo bez AI. Účel `agent` (úsporné nastavenie ako `poradca`),
 * dnešné návrhové nástroje (konfigurátory, výmery, položky do konfigurátora, cieľ prirážky, scenár, čítanie), nástroj
 * `navrhni_miestnosti` a pri zapnutom dynamickom konfigurátore `navrhni_prace` (kolo k11, lib/ai/prace.ts). Výsledok
 * je jeden návrh s rozdielom z enginu (Prijať / Zamietnuť ako v Skladaní).
 *
 * Súkromie ako všade v AI vrstve: kontext zákazky iba cez `textKontextu` (bez klienta a názvu zákazky, maskovanie
 * citlivých reťazcov v `pripravBeh`); text príkazu sa do modelu posiela iba v značke `<prikaz>`.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, rozdielDavky } from '@/lib/operacie'

import { novyKontextBehu } from './beh'
import { bezAiAgenta, HLASKY, hlaskaNerozpoznany } from './hlasky'
import { kodyPrac, plnyBlokAgenta, textDalsichKonfiguratorov, textKonfiguratorovPrac, textKontextu, textPracZakazky } from './kontext'
import { ulozNavrh } from './navrhy'
import { NASTROJE, type NastrojAi } from './nastroje'
import { navrhniMiestnosti, navrhniPrace, type PodkladyPrac } from './prace'
import type { NovyNavrh } from './prikaz'
import { POKYNY } from './prompty'
import { spustiSlucku } from './slucka'
import { dataPoziadavky, dnesPoziadavky, jeBezAi, pripravBeh, type KontextPoziadavky } from './spolocne'
import { normalizuj } from './text'
import type { RiadokZhrnutia, TypNavrhu, VysledokPrikazu } from './typy'

/** Nástroje agenta: dnešné (bez návrhu ceny – ceny rieši Skladanie) + miestnosti; pevné poradie kvôli cache. */
export const NASTROJE_AGENTA: readonly NastrojAi[] = [...NASTROJE.filter((n) => n.nazov !== 'navrhni_cenu' && n.nazov !== 'skontroluj_modul'), navrhniMiestnosti]

/** Nástroje agenta, keď zákazka má zapnutý dynamický konfigurátor (kolo k11): + práce z dlaždíc, na konci (cache). */
export const NASTROJE_AGENTA_PRACE: readonly NastrojAi[] = [...NASTROJE_AGENTA, navrhniPrace]

/**
 * Blok konfigurátorov v predpone agenta (docs/KOLO-K17.md K2): celé bloky 01 – 05 ako doteraz (bajtovo rovnako),
 * ďalšie konfigurátory (06 – 18) iba krátkym zoznamom dlaždíc – predpona nerastie úmerne počtu zapnutých modulov.
 */
export function textKonfiguratorovAgenta(prace: readonly Parameters<typeof textKonfiguratorovPrac>[0][number][]): string {
  const plne = prace.filter((x) => plnyBlokAgenta(x.kod))
  const dalsie = prace.filter((x) => !plnyBlokAgenta(x.kod))
  return [...(plne.length > 0 ? [textKonfiguratorovPrac(plne)] : []), ...(dalsie.length > 0 ? [textDalsichKonfiguratorov(dalsie)] : [])].join('\n')
}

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

/**
 * Voľný príkaz agenta v zákazke s AI. Bez AI (vypnutá, limit, bez kľúča) pokojná veta; bez zmeny odpoveď modelu.
 * `podklady` (`podkladyPracDb`): definície dynamických konfigurátorov aktívnej zákazky (zosúladenie miestností),
 * zapnuté dynamické konfigurátory (dlaždice prác a nástroj `navrhni_prace`) a šablóny miestností zo Správy.
 */
export async function vykonajPrikazAgenta(k: KontextPoziadavky, obrazovka: string, text: string, podklady: Partial<PodkladyPrac> = {}): Promise<VysledokPrikazu> {
  const r = k.rozpocet
  if (!r) return { stav: 'chyba', sprava: HLASKY.zakazkaNeexistuje }
  if (text.trim() === '') return { stav: 'nerozpoznany', sprava: 'Napíšte, čo mám v zákazke spraviť.' }
  const data = dataPoziadavky(k)
  const beh = await pripravBeh(k, 'agent', data)
  if (jeBezAi(beh)) return { stav: beh.stav, sprava: bezAiAgenta(beh.sprava) }

  const kontext = novyKontextBehu({ rozpocet: r, modulKod: null, data, dnes: dnesPoziadavky(k), minimalnaPrirazka: k.minimalnaPrirazka, noveId: k.noveId })
  kontext.definicie = podklady.definicie ?? {}
  kontext.sablonyMiestnosti = podklady.sablonyMiestnosti ?? []
  // zapnuté dynamické konfigurátory: dlaždice prác (cachovaný blok), stav prác a miestností, nástroj prác
  const dyn = Object.values(podklady.dynamicke ?? {}).filter((x) => r.moduly.some((m) => m.kod === x.kod && m.zapnuty))
  const prace = dyn.map((x) => ({ kod: x.kod, nazov: x.nazov, definicia: x.definicia, definiciaId: x.definiciaId }))
  if (dyn.length > 0) {
    kontext.dynamicke = Object.fromEntries(dyn.map((x) => [x.kod, x]))
    kontext.definicie = { ...kontext.definicie, ...Object.fromEntries(dyn.map((x) => [x.definiciaId, x.definicia])) }
  }
  const obr = normalizuj(obrazovka).replace(/[^a-z-]/g, '').slice(0, 40) || 'zakazka'
  const vysledok = await spustiSlucku({
    ...beh,
    nastroje: dyn.length > 0 ? NASTROJE_AGENTA_PRACE : NASTROJE_AGENTA,
    kontext,
    ...(dyn.length > 0 ? { konfiguratory: textKonfiguratorovAgenta(prace), kody: kodyPrac(prace) } : {}),
    sprava: `${POKYNY.agent(obr)}${dyn.length > 0 ? ` ${POKYNY.prace}` : ''}\n\n${textKontextu(r, null)}${dyn.length > 0 ? `\n${textPracZakazky(r, prace)}` : ''}\n\n<prikaz>${text.trim().slice(0, 2000)}</prikaz>`,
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
