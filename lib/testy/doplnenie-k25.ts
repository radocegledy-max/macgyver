/**
 * Testovacie dáta doplnenia k25 (iba pre testy): seed definície 01, 02, 03 a 09 s pevnými id (`lib/testy/*`) po
 * uplatnení plánu `DOPLNENIE_K25`, pevné id nových položiek cenníka a ich snímka cien (príklad = nákup, cenník
 * zadávateľa s DPH → bez DPH pri 23 %, rabat 0).
 */
import { DOPLNENIE_K25 } from '@/lib/data/jadro/doplnenie/k25'
import type { DoplnenieModulu, OdkazyDoplnenia } from '@/lib/data/jadro/doplnenie/typy'
import { upravDefiniciu } from '@/lib/data/jadro/doplnenie/uprava'
import { cenaBezDph } from '@/lib/kalkulacia/dph-cennika'
import type { DefiniciaKonfiguratora, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, idKatalogu01 } from './konfigurator'
import { definicia02, idKatalogu02 } from './material'
import { definicia09, idKatalogu09 } from './sanita'
import { definicia03, idKatalogu03 } from './zdravotechnika'

/** Kódy konfigurátorov doplnenia v poradí zápisu. */
export const KODY_K25 = DOPLNENIE_K25.map((x) => x.kod)

const ZAKLAD: Record<string, { definicia: () => DefiniciaKonfiguratora; id: (nazov: string) => Uuid; predpona: string }> = {
  'stavba-praca': { definicia: definicia01, id: idKatalogu01, predpona: '8101' },
  'stavba-material': { definicia: definicia02, id: idKatalogu02, predpona: '8102' },
  zdravotechnika: { definicia: definicia03, id: idKatalogu03, predpona: '8103' },
  'baterie-sanita-obklad-dlazba-radiatory': { definicia: definicia09, id: idKatalogu09, predpona: '8109' },
}

/** Doplnenie konfigurátora (výnimka, ak v pláne nie je). */
export function doplnenieK25(kod: string): DoplnenieModulu {
  const x = DOPLNENIE_K25.find((y) => y.kod === kod)
  if (!x) throw new Error(`Doplnenie k25 konfigurátora ${kod} nie je.`)
  return x
}

/** Pevné id novej položky cenníka doplnenia (podľa poradia v pláne). */
export function idPolozkyK25(kod: string, nazov: string): Uuid {
  const i = doplnenieK25(kod).polozky.findIndex((p) => p.nazov === nazov)
  if (i < 0) throw new Error(`Položka „${nazov}“ v doplnení ${kod} nie je.`)
  return `00000000-0000-4000-${(ZAKLAD[kod] as (typeof ZAKLAD)[string]).predpona}-${String(i + 1).padStart(12, '0')}`
}

/** Odkazy doplnenia: položka cenníka firmy (testovacie id), inak nová položka doplnenia. */
export function odkazyK25(kod: string): OdkazyDoplnenia {
  const z = ZAKLAD[kod] as (typeof ZAKLAD)[string]
  return {
    kat: (nazov) => {
      try {
        return z.id(nazov)
      } catch {
        return idPolozkyK25(kod, nazov)
      }
    },
  }
}

/** Seed definícia konfigurátora s pevnými id (revízia 1). */
export function seedK25(kod: string): DefiniciaKonfiguratora {
  return (ZAKLAD[kod] as (typeof ZAKLAD)[string]).definicia()
}

/** Seed definícia po doplnení k25 (prázdna stopa – nič nebolo zmazané). */
export function doplnenaK25(kod: string): DefiniciaKonfiguratora {
  return upravDefiniciu(seedK25(kod), doplnenieK25(kod).plan(odkazyK25(kod)), { stopa: '', spracovany: false }).definicia
}

/** Snímka cien nových položiek doplnenia konfigurátora (s názvom – riadky materiálu ho berú do predmetu). */
export function snimkaK25(kod: string): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const p of doplnenieK25(kod).polozky) {
    let id: Uuid
    try {
      id = (ZAKLAD[kod] as (typeof ZAKLAD)[string]).id(p.nazov)
      continue
    } catch {
      id = idPolozkyK25(kod, p.nazov)
    }
    const c = p.cena
    if (c.druh === 'bez') out[id] = { nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false, nazov: p.nazov }
    else if (c.druh === 'priklad') out[id] = { nakupMj: c.nakup, cennikovaCena: null, rabat: null, platnostOd: '2026-12-01', priklad: true, nazov: p.nazov }
    else out[id] = { nakupMj: null, cennikovaCena: cenaBezDph(c.sDph, '0.23'), rabat: '0', platnostOd: '2026-12-01', priklad: false, nazov: p.nazov }
  }
  return out
}
