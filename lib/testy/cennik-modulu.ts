/**
 * Spoločný prípravok testov definícií D3 (10, 12, 14, 18 – iba pre testy): cenník modulu s pevnými id (`idPolozky`),
 * odkazy pre definíciu (`OdkazyNaplnenia` – tie isté, aké dá naplnenie z databázy), vlastná prirážka po naplnení
 * (`najkratsiaPrirazka`, keď predaj cenníka ≠ round4(nákup × (1 + prirážka modulu))) a snímka cien tak, ako ju dá
 * `cenyKatalogovDb` po naplnení (nákup, predaj položiek s vlastnou prirážkou, názov, údaje; nové položky „príklad“).
 */
import { udajeCennika } from '@/lib/cennik/polozka'
import type { DefiniciaKonfiguratora, KonfigModulu, Rozmiestnenie, SnimkaCeny, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import { najkratsiaPrirazka, predajPriVlastnejPrirazke, r4 } from '@/lib/kalkulacia/konfigurator/ceny'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'

/** Položka cenníka firmy v teste: nákup a predaj / MJ (`predaj_mj`), MJ, sekcia a údaje (null = bez ceny). */
export type PolozkaTestu = { nakup: string | null; predaj: string | null; mj: string; udaje?: Readonly<Record<string, string>> }

export type CennikTestu = {
  /** pevné id položky podľa názvu (firma aj nové) */
  idPolozky(nazov: string): Uuid
  /** odkazy pre `definicia…(k)`: všetky položky existujú, sekcia modulu, MJ z cenníka */
  odkazy(definicie?: Readonly<Record<string, DefiniciaKonfiguratora>>): OdkazyNaplnenia
  /** vlastná prirážka položky po naplnení (null = predaj sedí s prirážkou modulu alebo položka nemá cenu) */
  vlastnaPrirazka(nazov: string): string | null
  /** snímka cien všetkých položiek cenníka modulu po naplnení */
  snimka(): Record<Uuid, SnimkaCeny>
}

/**
 * Cenník modulu pre testy. `skupina` = 4 hexa číslice id (`8010` → `00000000-0000-4000-8010-…`), `prirazka` =
 * predvolená prirážka modulu (overená v testovacej DB), `nove` = nové položky definície (cena „príklad“).
 */
export function cennikModulu(o: { skupina: string; prirazka: string; sekcia: string; cennik: Readonly<Record<string, PolozkaTestu>>; nove: readonly NovaPolozkaModulu[] }): CennikTestu {
  const nazvy = [...Object.keys(o.cennik), ...o.nove.map((p) => p.nazov)]
  const idPolozky = (nazov: string): Uuid => {
    const i = nazvy.indexOf(nazov.trim())
    if (i < 0) throw new Error(`Položka „${nazov}“ v cenníku testu nie je.`)
    return `00000000-0000-4000-${o.skupina}-${String(i + 1).padStart(12, '0')}`
  }
  const cena = (nazov: string): { nakup: string | null; predaj: string | null } => {
    const nova = o.nove.find((p) => p.nazov === nazov)
    return nova ? { nakup: nova.cena.nakup, predaj: nova.cena.predaj } : (o.cennik[nazov] ?? { nakup: null, predaj: null })
  }
  const vlastnaPrirazka = (nazov: string): string | null => {
    const { nakup, predaj } = cena(nazov)
    if (nakup === null || predaj === null || r4(d(nakup).times(d(o.prirazka).plus(1))).eq(d(predaj))) return null
    return najkratsiaPrirazka(nakup, predaj)
  }
  return {
    idPolozky,
    odkazy: (definicie = {}) => ({
      kat: (nazov, modul) => (modul === undefined && nazvy.includes(nazov.trim()) ? idPolozky(nazov) : null),
      sekcia: (nazov) => (nazvy.includes(nazov.trim()) ? o.sekcia : null),
      mj: (nazov) => o.cennik[nazov.trim()]?.mj ?? o.nove.find((p) => p.nazov === nazov.trim())?.mj ?? null,
      definicie,
    }),
    vlastnaPrirazka,
    snimka: () => {
      const out: Record<Uuid, SnimkaCeny> = {}
      for (const nazov of nazvy) {
        const nova = o.nove.find((p) => p.nazov === nazov)
        const { nakup } = cena(nazov)
        const predaj = predajPriVlastnejPrirazke({ nakupMj: nakup, cennikovaCena: null }, vlastnaPrirazka(nazov))
        const udaje = udajeCennika(nova?.udaje ?? o.cennik[nazov]?.udaje ?? {})
        out[idPolozky(nazov)] = {
          nakupMj: nakup,
          cennikovaCena: null,
          rabat: null,
          platnostOd: nakup === null ? null : nova ? '2026-11-28' : '2026-01-01',
          priklad: nova !== undefined,
          ...(predaj !== null ? { predaj } : {}),
          nazov,
          ...(Object.keys(udaje).length > 0 ? { udaje } : {}),
        }
      }
      return out
    },
  }
}

/** Výskyt veci s kusmi po miestnostiach (`{ m1: 2 }`, „Inde“) a parametrami. */
export function vecTestu(id: string, kusy: Record<string, number>, parametre: Vyskyt['parametre'] = {}, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return { id, parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie, ...x }
}

/** Výskyt dlaždice bez miestností (vypínač, kusy). */
export function vyskytTestu(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Voľby modulu so zapnutými dlaždicami (id dlaždice → výskyty) nad prázdnym konfigom `zaklad`. */
export function konfigTestu(zaklad: KonfigModulu, dlazdice: Record<string, Vyskyt[]>, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return { ...zaklad, dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])), ...x }
}
