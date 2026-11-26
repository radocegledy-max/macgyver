/**
 * Testovacie dáta konfigurátora 03 Zdravotechnika (iba pre testy): definícia 03 s pevnými id položiek cenníka a
 * sekciami zo vzoru, snímka cien (nákup cenníka vzoru, nové položky ako príklad pri prirážke 10 %), miestnosti vzoru
 * a pomocníci na voľby.
 */
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import type { DefiniciaKonfiguratora, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { nakupPrikladu } from '@/lib/data/jadro/definicie/stavba-praca'
import { definiciaZdravotechnika, NOVE_POLOZKY_03, SEKCIE_03 } from '@/lib/data/jadro/definicie/zdravotechnika'
import { miestnostiVzoru } from './konfigurator'

export const DEFINICIA_03_ID = '33333333-3333-4333-8333-333333333333'

/** Prirážka modulu 03 vo vzore (Excel: predaj = nákup × 1,1). */
export const PRIRAZKA_03 = '0.1'

/** Nákup / MJ a sekcia položiek cenníka 03 vo vzore (hárok Zdravotechnika). */
export const CENNIK_03: Readonly<Record<string, { nakup: string; sekcia: string }>> = {
  'Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu': { nakup: '800', sekcia: SEKCIE_03.rozvody },
  'Montáž tlakového tlačidlového splachovača': { nakup: '15', sekcia: SEKCIE_03.predmety },
  'Montáž záchodovej misy keramickej zavesenej s rovným odpadom': { nakup: '17', sekcia: SEKCIE_03.predmety },
  'Montáž predstenového systému záchodov do ľahkých stien s kovovou konštrukciou': { nakup: '85', sekcia: SEKCIE_03.predmety },
  'Montáž batérie sprchového podomietkového setu, jednopákového': { nakup: '45', sekcia: SEKCIE_03.predmety },
  'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej': { nakup: '15', sekcia: SEKCIE_03.predmety },
  'Montáž nábytkového umývadla': { nakup: '56', sekcia: SEKCIE_03.predmety },
  'Montáž podomietkového modulu pre umývadlo': { nakup: '30', sekcia: SEKCIE_03.predmety },
  'Montáž kuchynských drezov jednoduchých do 600x600 mm, bez výtokových armatúr': { nakup: '25', sekcia: SEKCIE_03.predmety },
  'Montáž sprchovej zásteny jednokrídlovej do výšky 2000 mm a šírky 1100 mm': { nakup: '95', sekcia: SEKCIE_03.predmety },
  'Montáž ventilu rohového s pripojovacou rúrkou G 1/2': { nakup: '6.3', sekcia: SEKCIE_03.predmety },
  'Ventil rohový': { nakup: '5.4', sekcia: SEKCIE_03.predmety },
  'Presun meračov v kúpeľni do výšky cca 1400mm': { nakup: '50', sekcia: SEKCIE_03.predmety },
  'Montáž ventilu závitového termostatického rohového jednoregulačného G 1/2': { nakup: '15', sekcia: SEKCIE_03.armatury },
  'Montáž spiatočkovej armatúry': { nakup: '15', sekcia: SEKCIE_03.armatury },
  'Ventil termostatický jednoregulačný rohový 1/2”': { nakup: '28.6', sekcia: SEKCIE_03.armatury },
  'Montáž termostatickej hlavice kvapalinovej jednoduchej': { nakup: '2.5', sekcia: SEKCIE_03.armatury },
  'Termostatická hlavica kvapalinová, M30x1,5, biela': { nakup: '14.8', sekcia: SEKCIE_03.armatury },
  'Demontáž vykurovacích telies': { nakup: '35', sekcia: SEKCIE_03.telesa },
  'Montáž vykurovacieho telesa': { nakup: '50', sekcia: SEKCIE_03.telesa },
  'Teleso vykurovacie doskové typ 21 600x1600': { nakup: '159.9', sekcia: SEKCIE_03.telesa },
  'Montáž vykurovacieho telesa rúrkového elektrického výšky 900 mm': { nakup: '50', sekcia: SEKCIE_03.telesa },
  'Prerobenie prípojky k radiátoru': { nakup: '25', sekcia: SEKCIE_03.telesa },
  'Pomocný materiál': { nakup: '75', sekcia: SEKCIE_03.telesa },
  Doprava: { nakup: '0.4', sekcia: SEKCIE_03.telesa },
  'Zapojenie do prevádzky vstavanej umývačky riadu': { nakup: '50', sekcia: SEKCIE_03.sadzby },
  'Zapojenie do prevádzky vstavanej práčky': { nakup: '50', sekcia: SEKCIE_03.sadzby },
}

const NAZVY = [...Object.keys(CENNIK_03), ...NOVE_POLOZKY_03.map((p) => p.nazov)]

/** Id položky cenníka 03 podľa názvu (testy). */
export function idKatalogu03(nazov: string): Uuid {
  const i = NAZVY.indexOf(nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku 03 nie je.`)
  return `00000000-0000-4000-8003-${String(i + 1).padStart(12, '0')}`
}

/** Sekcia položky cenníka 03 (vzor). */
export function sekcia03(nazov: string): string | null {
  return CENNIK_03[nazov]?.sekcia ?? NOVE_POLOZKY_03.find((p) => p.nazov === nazov)?.sekcia ?? null
}

/** Definícia 03 s pevnými id a sekciami vzoru (všetky položky existujú). */
export function definicia03(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { ...definiciaZdravotechnika({ kat: idKatalogu03, nova: (p) => idKatalogu03(p.nazov), sekcia: sekcia03 }), ...zmena }
}

/** Snímka cien všetkých položiek cenníka 03 (nákup; nové položky ako príklad na 4 desatinné miesta pri 10 %). */
export function snimka03(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [nazov, p] of Object.entries(CENNIK_03)) out[idKatalogu03(nazov)] = { nakupMj: p.nakup, cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false }
  for (const p of NOVE_POLOZKY_03) {
    out[idKatalogu03(p.nazov)] = { nakupMj: nakupPrikladu(p.prikladPredaj, PRIRAZKA_03, 4), cennikovaCena: null, rabat: null, platnostOd: '2026-11-26', priklad: true }
  }
  return out
}

/** Prázdne voľby modulu 03 (so snímkou cien 03). */
export function prazdnyKonfig03(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_03_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimka03(), ...zmena }
}

/** Výskyt veci s kusmi po miestnostiach (`{ m6: 1 }`, „Inde“). */
export function vec(id: string, kusy: Record<string, number>, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** Voľby 03 so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfig03(dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return prazdnyKonfig03({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x })
}

/** 7 miestností vzoru bez značky `wc` (ako vzor a staré zákazky v ostrej prevádzke – §7.4). */
export function miestnostiBezWc(): Miestnost[] {
  return miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc') }))
}

/** Vstup generátora 03 (miestnosti vzoru so značkou `wc`, predvolené konštanty). */
export function vstup03(konfig: KonfigModulu, miestnosti: Miestnost[] = miestnostiVzoru(), definicia = definicia03()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} }
}

/** Rozpočet s modulom zdravotechnika (prirážka 10 %) a miestnosťami vzoru. */
export function rozpocet03(konfig: KonfigModulu | null = null, miestnosti: Miestnost[] = miestnostiVzoru()): Rozpocet {
  return {
    sadzbaDph: '0.23',
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti,
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: [
      {
        kod: 'zdravotechnika',
        poradie: 3,
        nazov: 'Zdravotechnika',
        skupina: 'stavba',
        zapnuty: true,
        prirazka: PRIRAZKA_03,
        sekcie: [],
        polozky: [],
        poznamky: [],
        termin: { rezim: 'dohoda', od: null, do: null, text: '' },
        platby: [],
        konfig,
      },
    ],
  }
}
