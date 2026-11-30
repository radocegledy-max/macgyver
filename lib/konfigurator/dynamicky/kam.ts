/**
 * Kam pás, odporúčanie alebo dlaždica vec dali (kolo k22 B5, docs/KOLO-K22.md R6) – čistá funkcia nad voľbami modulu pred
 * klikom a po ňom (to isté jadro ako klik). Miesto, kam vec ide, sa **nemení** (prvý kus na predvolené miesto podľa
 * definície, výskyt odporúčania podľa návrhu); iba sa povie:
 *
 * - **kam** – miestnosti, v ktorých pribudli kusy veci (zdroj `kusyVMiestnostiach`), v poradí zákazky, a „Inde“;
 * - **čo tam už je** – miestnosť, ktorá už pred klikom mala inú vec **rovnakého druhu** z toho istého kroku: dlaždice
 *   majú to isté podstatné meno v tvaroch (`Dlazdica.tvary` – „dvere“ / „posuvné dvere“, „klimatizácia“ / „kazetová
 *   klimatizácia“) alebo ich definícia ráta spolu (`zhodyPoctov` – Interiérové dvere). Veci, ktoré v miestnosti bývajú
 *   vedľa seba (umývadlo a vaňa, drez a kôš, rúra a mikrovlnka), sa nehlásia.
 *
 * Vety: pod pásom „Do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere.“, dovetok oznamu „…, do miestnosti Kúpeľňa –
 * Kúpeľňa už má otočné dvere“ (Vrátiť má oznam sám). Názvy miestností sa neskloňujú („do miestnosti Kúpeľňa“).
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { dlazdiceModulu, kusyVyskytu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { normalizuj } from '@/lib/ai/text'
import { malym } from './nepridane'

type MiestnostKam = Pick<Miestnost, 'kod' | 'nazov'>

/** Miestnosť, ktorá už má inú vec rovnakého druhu (dlaždice v poradí definície). */
export type UzVMiestnosti = { miestnost: MiestnostKam; dlazdice: Dlazdica[] }

export type KamPridane = {
  /** miestnosti s novými kusmi (v poradí zákazky) */
  miestnosti: MiestnostKam[]
  /** nové kusy aj pod „Inde“ */
  inde: boolean
  /** text „Inde“ z definície */
  textInde: string
  /** miestnosti s novými kusmi, ktoré už mali inú vec rovnakého druhu z toho istého kroku */
  uz: UzVMiestnosti[]
}

/** Vec – kusy po miestnostiach (dlaždica so zdrojom `kusyVMiestnostiach`). */
const jeVec = (dl: Pick<Dlazdica, 'mnozstvo'>) => dl.mnozstvo.druh === 'kusyVMiestnostiach'

/** Kusy dlaždice po miestnostiach cez zapnuté výskyty; „Inde“ pod kľúčom null. */
function kusyDlazdice(konfig: Pick<KonfigModulu, 'dlazdice'>, dl: Id, miestnosti: readonly Miestnost[]): Map<string | null, ReturnType<typeof d>> {
  const out = new Map<string | null, ReturnType<typeof d>>()
  const stav = konfig.dlazdice[dl]
  for (const v of stav?.zapnuta ? stav.vyskyty : []) {
    const k = kusyVyskytu(v, miestnosti)
    for (const [kod, n] of k.podla) out.set(kod, (out.get(kod) ?? d('0')).plus(d(n)))
    if (d(k.inde).gt(0)) out.set(null, (out.get(null) ?? d('0')).plus(d(k.inde)))
  }
  return out
}

/** Podstatné meno veci z tvarov („posuvné dvere“ → „dvere“); bez tvarov null. */
const menoVeci = (dl: Pick<Dlazdica, 'tvary'>): string | null => {
  const t = dl.tvary?.[0]
  return t ? (normalizuj(t).split(' ').at(-1) ?? null) : null
}

/**
 * Dve rôzne veci rovnakého druhu (kolo k22 B5): to isté podstatné meno v tvaroch, alebo ich definícia ráta spolu
 * (`zhodyPoctov`). Krok rozhoduje volajúci.
 */
export function rovnakyDruh(definicia: Pick<DefiniciaKonfiguratora, 'zhodyPoctov'>, a: Dlazdica, b: Dlazdica): boolean {
  if (a.id === b.id || !jeVec(a) || !jeVec(b)) return false
  const ma = menoVeci(a)
  if (ma !== null && ma === menoVeci(b)) return true
  return (definicia.zhodyPoctov ?? []).some((z) => z.dlazdice.includes(a.id) && z.dlazdice.includes(b.id))
}

/**
 * Kam pribudli kusy vecí medzi voľbami `pred` a `po` (výsledok kliku na pás, odporúčanie alebo dlaždicu) a ktoré z tých
 * miestností už mali inú vec rovnakého druhu z toho istého kroku. Žiadny nový kus = null (práca bez kusov, nič nepribudlo).
 */
export function kamPridane(definicia: DefiniciaKonfiguratora, pred: KonfigModulu, po: KonfigModulu, miestnosti: readonly Miestnost[]): KamPridane | null {
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const vKroku = dlazdiceModulu(definicia, po).filter((x) => !x.vlastna && jeVec(x.dlazdica))
  const nove = new Set<string>()
  let inde = false
  const uz = new Map<string, Dlazdica[]>()
  for (const x of vKroku) {
    const p = kusyDlazdice(pred, x.dlazdica.id, miestnosti)
    const n = kusyDlazdice(po, x.dlazdica.id, miestnosti)
    for (const [kod, q] of n) {
      if (!q.gt(p.get(kod) ?? d('0'))) continue
      if (kod === null) {
        inde = true
        continue
      }
      nove.add(kod)
      // iná vec rovnakého druhu z toho istého kroku, ktorá v miestnosti bola už pred klikom
      for (const y of vKroku) {
        if (y.krok.id !== x.krok.id || !rovnakyDruh(definicia, x.dlazdica, y.dlazdica)) continue
        if (!(kusyDlazdice(pred, y.dlazdica.id, miestnosti).get(kod) ?? d('0')).gt(0)) continue
        const tam = uz.get(kod) ?? []
        if (!tam.some((dl) => dl.id === y.dlazdica.id)) tam.push(y.dlazdica)
        uz.set(kod, tam)
      }
    }
  }
  if (nove.size === 0 && !inde) return null
  return {
    miestnosti: zoradene.filter((m) => nove.has(m.kod)).map((m) => ({ kod: m.kod, nazov: m.nazov })),
    inde,
    textInde: definicia.texty.inde ?? 'Inde',
    uz: zoradene.filter((m) => uz.has(m.kod)).map((m) => ({ miestnost: { kod: m.kod, nazov: m.nazov }, dlazdice: uz.get(m.kod) as Dlazdica[] })),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Vety
// ---------------------------------------------------------------------------------------------------------------

const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x.at(-1)}`)

/** Najviac tri názvy, ďalšie počtom („Obývačka, Kuchyňa, Spálňa a ďalšie 3“). */
const kratko = (x: readonly string[]) => (x.length <= 3 ? zoznam(x) : `${x.slice(0, 3).join(', ')} a ďalšie ${x.length - 3}`)

/** Predložky, za ktorými sa názov veci už nemení („Posuvné dvere do púzdra“, „Doska pod umývadlo“). */
const PREDLOZKY = new Set(['do', 'na', 'pod', 'nad', 'pre', 's', 'so', 'z', 'zo', 'k', 'ku', 'v', 'vo', 'od', 'po', 'bez', 'za', 'pri'])

/**
 * Názov veci vo 4. páde do vety „Kúpeľňa už má …“: slová pred prvou predložkou na -a → -u, na -á → -ú, prvé písmeno
 * malé („Kazetová klimatizácia“ → „kazetovú klimatizáciu“, „Posuvné dvere do púzdra“ → „posuvné dvere do púzdra“,
 * „LED pás“ ostane).
 */
export function nazovVo4Pade(nazov: string): string {
  const slova = malym(nazov).split(' ')
  const i = slova.findIndex((w, j) => j > 0 && PREDLOZKY.has(w.toLocaleLowerCase('sk')))
  const koniec = i < 0 ? slova.length : i
  return slova.map((w, j) => (j >= koniec ? w : w.endsWith('á') ? `${w.slice(0, -1)}ú` : w.endsWith('a') ? `${w.slice(0, -1)}u` : w)).join(' ')
}

/** „do miestnosti Kúpeľňa“, „do miestností Obývačka, Kuchyňa a Spálňa“, „pod „Inde““, „do miestnosti WC a pod „Inde““. */
export function textKam(k: Pick<KamPridane, 'miestnosti' | 'inde' | 'textInde'>): string {
  const casti: string[] = []
  if (k.miestnosti.length > 0) casti.push(`${k.miestnosti.length === 1 ? 'do miestnosti' : 'do miestností'} ${kratko(k.miestnosti.map((m) => m.nazov))}`)
  if (k.inde) casti.push(`pod „${k.textInde}“`)
  return casti.join(' a ')
}

/**
 * Čo v miestnostiach už je (bez bodky): „Kúpeľňa už má otočné dvere“, viac miestností s tým istým „Kúpeľňa a WC už majú
 * otočné dvere“, rôzne veci bodkočiarkou; nič null.
 */
export function textUz(uz: readonly UzVMiestnosti[]): string | null {
  if (uz.length === 0) return null
  const skupiny = new Map<string, { miestnosti: string[]; veci: string }>()
  for (const x of uz) {
    const veci = zoznam(x.dlazdice.map((dl) => nazovVo4Pade(dl.nazov)))
    const s = skupiny.get(veci) ?? { miestnosti: [], veci }
    s.miestnosti.push(x.miestnost.nazov)
    skupiny.set(veci, s)
  }
  return [...skupiny.values()].map((s) => `${kratko(s.miestnosti)} už ${s.miestnosti.length === 1 ? 'má' : 'majú'} ${s.veci}`).join('; ')
}

/** Veta pod pásom alebo odporúčaním pred klikom: „Do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere.“ */
export function vetaKam(k: KamPridane): string {
  const kam = textKam(k)
  const uz = textUz(k.uz)
  return `${kam.charAt(0).toLocaleUpperCase('sk')}${kam.slice(1)}${uz ? ` – ${uz}` : ''}.`
}

/** Dovetok oznamu po kliku (za „Pridané: …“, bez bodky): „, do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere“. */
export function dovetokKam(k: KamPridane): string {
  const uz = textUz(k.uz)
  return `, ${textKam(k)}${uz ? ` – ${uz}` : ''}`
}

/**
 * Veta agenta po pridaní veci príkazom (fáza C k22 – „pridaj kazetovú klimatizáciu“ hovorí ako klik na dlaždicu): kam
 * kusy pribudli a čo rovnakého druhu tam už bolo – „Do miestnosti Obývačka – Obývačka už má klimatizáciu.“. Pri vete,
 * ktorá miestnosti už menuje („Pridané: Kazetová klimatizácia – Obývačka.“ – `ibaUz`), iba „Obývačka už má
 * klimatizáciu.“. Nič nepribudlo (alebo pri `ibaUz` nič rovnakého druhu) = null.
 */
export function vetaKamAgenta(definicia: DefiniciaKonfiguratora, pred: KonfigModulu, po: KonfigModulu, miestnosti: readonly Miestnost[], { ibaUz = false }: { ibaUz?: boolean } = {}): string | null {
  const kam = kamPridane(definicia, pred, po, miestnosti)
  if (!kam) return null
  if (!ibaUz) return vetaKam(kam)
  const uz = textUz(kam.uz)
  return uz ? `${uz}.` : null
}
