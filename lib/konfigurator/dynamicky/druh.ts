/**
 * Miestnosti rovnakého druhu, ktoré vec nedostala (kolo k24 a-A1, R3 – docs/KOLO-K24.md §1): pravidlo definície, že vec
 * ide do **prvej** miestnosti kritéria (`miestoKusu` – práčka, bojler, umývadlo do prvej kúpeľne), ostáva. Keď však
 * zákazka má ďalšie miestnosti toho istého druhu (rovnaké značky – Kúpeľňa 2 zo šablóny Kúpeľňa), ktoré tú vec nemajú,
 * karta štartu, oznam po štarte aj Kontrola pred odoslaním ich menujú a ponúknu „Pridať to isté aj do miestností …“ –
 * jedna zmena, ktorá do nich dá tie isté výskyty a kusy ako má prvá miestnosť toho druhu.
 *
 * Všeobecne podľa tvaru definície a značiek miestností: vec = zdroj `kusyVMiestnostiach`, ktorej prvé kritérium miesta,
 * ktoré niektorá miestnosť spĺňa, je značka (`{ znacka }`); druh miestnosti = jej sada značiek. Nič podľa kódu modulu ani
 * mena miestnosti. Čisté funkcie – výpočet sa nemení, množstvá ostávajú celé kusy z volieb.
 */
import { splnaMiesto } from '@/lib/kalkulacia/konfigurator/kusy'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, StavDlazdice, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import { definiciaModulu, type KonfiguratoryZakazky } from '../ciel'

type MiestnostDruhu = Pick<Miestnost, 'kod' | 'nazov' | 'poradie' | 'okna' | 'znacky'>

/** Miestnosť rovnakého druhu bez veci: kam pridať (`ciel`), odkiaľ vziať výskyty a kusy (`vzor`) a ktorú vec. */
export type DoplnenieDruhu = { dlazdica: Id; vzor: string; ciel: string }

/**
 * Čo chýba v miestnostiach rovnakého druhu: miestnosti bez vecí (`miestnosti`, v poradí zákazky), ich vzory – prvé
 * miestnosti toho druhu, ktoré veci majú (`vzory`) –, veci v poradí definície (`veci`) a dvojice na doplnenie.
 */
export type ChybaDruhu = {
  miestnosti: Pick<Miestnost, 'kod' | 'nazov'>[]
  vzory: Pick<Miestnost, 'kod' | 'nazov'>[]
  veci: Pick<Dlazdica, 'id' | 'nazov'>[]
  doplnenie: DoplnenieDruhu[]
}

const klucDruhu = (znacky: readonly string[]) => [...new Set(znacky)].sort().join(',')

/** Kusy dlaždice v miestnosti cez všetky jej výskyty. */
function kusyVMiestnosti(stav: StavDlazdice | undefined, kod: string): ReturnType<typeof d> {
  let n = d('0')
  for (const v of stav?.vyskyty ?? []) n = n.plus(d(v.rozmiestnenie?.miestnosti[kod] ?? '0'))
  return n
}

/**
 * Prvá miestnosť, do ktorej vec ide podľa kritérií miesta (`miestoKusu`), ak ju vybralo kritérium značky; okno alebo
 * „ktorákoľvek“ druh nemajú – null.
 */
function vzorVeci(dl: Dlazdica, zoradene: readonly MiestnostDruhu[]): MiestnostDruhu | null {
  if (dl.mnozstvo.druh !== 'kusyVMiestnostiach') return null
  for (const k of dl.mnozstvo.predvolene) {
    const m = zoradene.find((x) => splnaMiesto(k, x))
    if (m) return 'znacka' in k ? m : null
  }
  return null
}

/**
 * Miestnosti rovnakého druhu bez veci (kolo k24 a-A1): zapnuté veci (iba `iba`, ak je – dlaždice zo štartu), ktorých
 * prvá miestnosť kritéria (vzor) vec má, a ďalšie miestnosti s tou istou sadou značiek, kde vec nemá ani kus. Nič = null.
 */
export function chybajuceVDruhu(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, miestnosti: readonly MiestnostDruhu[], iba?: ReadonlySet<Id>): ChybaDruhu | null {
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const doplnenie: DoplnenieDruhu[] = []
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const stav = konfig.dlazdice[dl.id]
      if (dl.skryta === true || !stav?.zapnuta || (iba !== undefined && !iba.has(dl.id))) continue
      const vzor = vzorVeci(dl, zoradene)
      if (!vzor || !kusyVMiestnosti(stav, vzor.kod).gt(0)) continue
      const druh = klucDruhu(vzor.znacky)
      for (const m of zoradene) {
        if (m.kod === vzor.kod || klucDruhu(m.znacky) !== druh || kusyVMiestnosti(stav, m.kod).gt(0)) continue
        doplnenie.push({ dlazdica: dl.id, vzor: vzor.kod, ciel: m.kod })
      }
    }
  }
  if (doplnenie.length === 0) return null
  const vPoradi = (kody: ReadonlySet<string>) => zoradene.filter((m) => kody.has(m.kod)).map((m) => ({ kod: m.kod, nazov: m.nazov }))
  const veci: Pick<Dlazdica, 'id' | 'nazov'>[] = []
  for (const x of doplnenie) {
    if (veci.some((v) => v.id === x.dlazdica)) continue
    const dl = definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((y) => y.id === x.dlazdica) as Dlazdica
    veci.push({ id: dl.id, nazov: dl.nazov })
  }
  return { miestnosti: vPoradi(new Set(doplnenie.map((x) => x.ciel))), vzory: vPoradi(new Set(doplnenie.map((x) => x.vzor))), veci, doplnenie }
}

/**
 * Bod Kontroly pred odoslaním (kolo k24 a-A1): zapnutý konfigurátor s voľbami a definíciou – miestnosti rovnakého druhu bez
 * vecí prvej miestnosti toho druhu (všetky zapnuté veci, nielen zo štartu); inak null.
 */
export function chybaDruhuModulu(r: Pick<Rozpocet, 'moduly' | 'miestnosti'>, konfiguratory: KonfiguratoryZakazky, kod: string): ChybaDruhu | null {
  const m = r.moduly.find((x) => x.kod === kod)
  const def = m?.zapnuty && m.konfig ? definiciaModulu(m, konfiguratory) : null
  return m?.konfig && def ? chybajuceVDruhu(def, m.konfig, r.miestnosti) : null
}

/**
 * „Pridať to isté aj do …“ (kolo k24 a-A1): do každej miestnosti bez veci dá v každom výskyte veci toľko kusov, koľko
 * má ten výskyt vo vzore (tie isté voľby – ten istý výskyt); jedna zmena volieb (jedno Vrátiť). Iné voľby sa nemenia.
 */
export function pridajToIste(konfig: KonfigModulu, ch: Pick<ChybaDruhu, 'doplnenie'>): KonfigModulu {
  const dlazdice = { ...konfig.dlazdice }
  for (const x of ch.doplnenie) {
    const stav = dlazdice[x.dlazdica]
    if (!stav) continue
    const vyskyty = stav.vyskyty.map((v): Vyskyt => {
      const n = v.rozmiestnenie?.miestnosti[x.vzor]
      if (!v.rozmiestnenie || n === undefined || !d(n).gt(0) || v.rozmiestnenie.miestnosti[x.ciel] !== undefined) return v
      return { ...v, rozmiestnenie: { ...v.rozmiestnenie, miestnosti: { ...v.rozmiestnenie.miestnosti, [x.ciel]: n } } }
    })
    dlazdice[x.dlazdica] = { ...stav, vyskyty }
  }
  return { ...konfig, dlazdice }
}

// ---------------------------------------------------------------------------------------------------------------
// Vety (názvy miestností sa neskloňujú – „do miestností Kúpeľňa 2 a WC 2“)
// ---------------------------------------------------------------------------------------------------------------

const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x.at(-1)}`)

/** Najviac tri názvy vecí, ďalšie počtom („WC závesné, Umývadlo, Sprchový kút a ďalšie 2“). */
const kratkyZoznam = (x: readonly string[]) => (x.length <= 3 ? zoznam(x) : `${x.slice(0, 3).join(', ')} a ďalšie ${x.length - 3}`)

const nazvy = (m: readonly Pick<Miestnost, 'nazov'>[]) => zoznam(m.map((x) => x.nazov))

/** Dôvod za pomlčkou (karta aj oznam). */
const DOVOD = 'štart dáva veci iba do prvej miestnosti rovnakého druhu'

/**
 * Veta karty štartu (`cas: 'pred'`) a oznamu po štarte (`'po'`): `nic` = miestnosti nedostali zo štartu vôbec nič.
 * Pred: „Kúpeľňa 2 a WC 2 nedostanú nič – štart dáva veci iba do prvej miestnosti rovnakého druhu“, „Kúpeľňa 2 nedostane
 * to, čo Kúpeľňa – …“. Po: „Kúpeľňa 2 a WC 2 nedostali nič – …“, pri jednej miestnosti bez zhody s rodom „Do miestnosti
 * Kúpeľňa 2 sa nepridalo nič – …“.
 */
export function vetaRovnakehoDruhu(c: Pick<ChybaDruhu, 'miestnosti' | 'vzory'> & { nic: boolean }, cas: 'pred' | 'po' = 'pred'): string {
  const jedna = c.miestnosti.length === 1
  const co = c.nic ? 'nič' : `to, čo ${nazvy(c.vzory)}`
  if (cas === 'pred') return `${nazvy(c.miestnosti)} ${jedna ? 'nedostane' : 'nedostanú'} ${co} – ${DOVOD}`
  if (jedna) return `Do miestnosti ${nazvy(c.miestnosti)} sa nepridalo ${c.nic ? 'nič' : `to, čo do miestnosti ${nazvy(c.vzory)}`} – ${DOVOD}`
  return `${nazvy(c.miestnosti)} nedostali ${co} – ${DOVOD}`
}

/** Bod Kontroly pred odoslaním: „Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC: WC závesné, Umývadlo a Sprchový kút.“ */
export function vetaKontrolyDruhu(c: Pick<ChybaDruhu, 'miestnosti' | 'vzory' | 'veci'>): string {
  return `${nazvy(c.miestnosti)} ${c.miestnosti.length === 1 ? 'nemá' : 'nemajú'} to, čo ${nazvy(c.vzory)}: ${kratkyZoznam(c.veci.map((v) => v.nazov))}.`
}

/** Tlačidlo: „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ / „… do miestnosti Kúpeľňa 2“. */
export function tlacidloDruhu(c: Pick<ChybaDruhu, 'miestnosti'>): string {
  return `Pridať to isté aj do ${c.miestnosti.length === 1 ? 'miestnosti' : 'miestností'} ${nazvy(c.miestnosti)}`
}

/** Oznam výsledku (s Vrátiť): „Pridané aj do miestností Kúpeľňa 2 a WC 2: WC závesné, Umývadlo a ďalšie 2“. */
export function oznamDruhu(c: Pick<ChybaDruhu, 'miestnosti' | 'veci'>): string {
  return `Pridané aj do ${c.miestnosti.length === 1 ? 'miestnosti' : 'miestností'} ${nazvy(c.miestnosti)}: ${kratkyZoznam(c.veci.map((v) => v.nazov))}`
}
