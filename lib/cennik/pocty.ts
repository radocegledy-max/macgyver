/**
 * Počty pri filtroch cenníka (čisté funkcie – server aj prehliadač): každý filter ukazuje, koľko položiek by zostalo,
 * keby sa zvolila jeho hodnota a ostatné filtre ostali (konfigurátor ignoruje aj sekciu, ktorá od neho závisí).
 * Počíta ich server z ľahkých riadkov cenníka (`poctyCennikaDb` – bez cien, histórie a použitia), obrazovka Cenník
 * ich iba ukazuje.
 */
import { zhodaHladania, type Hladatelna } from './hladanie'
import { klucSekcie } from './sekcie'

/** Ktoré položky zoznam ukazuje: aktívne, aktívne bez ceny, archivované. */
export type ZobrazenieCennika = 'aktivne' | 'bezCeny' | 'archivovane'

/** Zvolené filtre (stav obrazovky Cenník bez strany a panelu). */
export type FilterPoctov = {
  /** kód konfigurátora; null = všetky */
  modul: string | null
  /** názov sekcie (iba pri zvolenom konfigurátore); '' = nezaradené; null = všetky */
  sekcia: string | null
  /** id dodávateľa; 'bez' = bez dodávateľa; null = všetci */
  dodavatel: string | null
  zobrazenie: ZobrazenieCennika
  hladat: string
}

/** Položka cenníka, ako ju počty potrebujú (`rezim` rozlišuje iba „bez ceny“). */
export type PolozkaFiltra = Hladatelna & {
  modulKod: string | null
  sekcia: string
  dodavatel: { id: string; nazov: string } | null
  aktivna: boolean
  rezim: 'list' | 'inherit' | 'bezCeny'
}

export type PocetSekcie = { kluc: string; nazov: string; pocet: number }

export type PoctyFiltrov = {
  /** Aktívne / Bez ceny / Archivované pri ostatných filtroch */
  zobrazenie: Record<ZobrazenieCennika, number>
  /** kód konfigurátora → počet (bez ohľadu na zvolený konfigurátor a sekciu) */
  moduly: Record<string, number>
  spoluModuly: number
  /** sekcie zvoleného konfigurátora s počtom (bez ohľadu na zvolenú sekciu); bez konfigurátora prázdne */
  sekcie: PocetSekcie[]
  spoluSekcie: number
  /** id dodávateľa (alebo 'bez') → počet (bez ohľadu na zvoleného dodávateľa) */
  dodavatelia: Record<string, number>
  spoluDodavatelia: number
  /** kľúč skupiny (`klucSkupiny`) → počet položiek pri celom filtri – hlavičky sekcií v zozname */
  skupiny: Record<string, number>
  /** položky pri celom filtri */
  spolu: number
}

type Rozmer = 'zobrazenie' | 'modul' | 'sekcia' | 'dodavatel' | 'hladat'

function sedi(p: PolozkaFiltra, s: FilterPoctov, okrem: readonly Rozmer[] = []): boolean {
  if (!okrem.includes('zobrazenie')) {
    if (s.zobrazenie === 'archivovane' ? p.aktivna : !p.aktivna) return false
    if (s.zobrazenie === 'bezCeny' && p.rezim !== 'bezCeny') return false
  }
  if (!okrem.includes('modul') && s.modul !== null && p.modulKod !== s.modul) return false
  if (!okrem.includes('sekcia') && s.modul !== null && s.sekcia !== null && klucSekcie(p.sekcia) !== klucSekcie(s.sekcia)) return false
  if (!okrem.includes('dodavatel') && s.dodavatel !== null) {
    if (s.dodavatel === 'bez' ? p.dodavatel !== null : p.dodavatel?.id !== s.dodavatel) return false
  }
  if (!okrem.includes('hladat') && !zhodaHladania(p, s.hladat)) return false
  return true
}

/** Kľúč skupiny zoznamu (konfigurátor + sekcia). */
export function klucSkupiny(modulKod: string | null, sekcia: string): string {
  return `${modulKod ?? ''}\u0000${klucSekcie(sekcia)}`
}

const pridaj = (o: Record<string, number>, k: string) => {
  o[k] = (o[k] ?? 0) + 1
}

/**
 * Počty pri filtroch z celého cenníka (aj archivovaného): každý filter ukazuje, koľko položiek by zostalo, keby sa
 * zvolila jeho hodnota a ostatné filtre ostali (konfigurátor ignoruje aj sekciu, ktorá od neho závisí).
 */
export function poctyFiltrov(polozky: readonly PolozkaFiltra[], s: FilterPoctov): PoctyFiltrov {
  const out: PoctyFiltrov = {
    zobrazenie: { aktivne: 0, bezCeny: 0, archivovane: 0 },
    moduly: {},
    spoluModuly: 0,
    sekcie: [],
    spoluSekcie: 0,
    dodavatelia: {},
    spoluDodavatelia: 0,
    skupiny: {},
    spolu: 0,
  }
  const sekcie = new Map<string, PocetSekcie>()
  for (const p of polozky) {
    if (sedi(p, s, ['zobrazenie'])) {
      if (p.aktivna) out.zobrazenie.aktivne += 1
      else out.zobrazenie.archivovane += 1
      if (p.aktivna && p.rezim === 'bezCeny') out.zobrazenie.bezCeny += 1
    }
    if (sedi(p, s, ['modul', 'sekcia'])) {
      pridaj(out.moduly, p.modulKod ?? '')
      out.spoluModuly += 1
    }
    if (s.modul !== null && sedi(p, s, ['sekcia'])) {
      const kluc = klucSekcie(p.sekcia)
      const x = sekcie.get(kluc) ?? { kluc, nazov: p.sekcia.trim(), pocet: 0 }
      x.pocet += 1
      sekcie.set(kluc, x)
      out.spoluSekcie += 1
    }
    if (sedi(p, s, ['dodavatel'])) {
      pridaj(out.dodavatelia, p.dodavatel?.id ?? 'bez')
      out.spoluDodavatelia += 1
    }
    if (sedi(p, s)) {
      pridaj(out.skupiny, klucSkupiny(p.modulKod, p.sekcia))
      out.spolu += 1
    }
  }
  out.sekcie = [...sekcie.values()]
  return out
}
