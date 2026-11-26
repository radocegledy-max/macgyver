/**
 * Kontrola súvislostí v dynamickom konfigurátore – „Pridať prácu“ namiesto „Pridať položku“ (kolo k12;
 * docs/KONFIGURATOR-DYNAMICKY.md §6.5, docs/AGENT.md §11). Keď konfigurátor má na chýbajúcu vec prácu (dlaždicu),
 * riadok súvislosti ponúkne jej zapnutie – klik ako na dlaždicu (`zapniDlazdice`), s množstvom aj cenou z generátora.
 *
 * **Nič sa nehádá.** Práca sa ponúkne iba vtedy, keď jej zapnutie požiadavku naozaj splní – skúsi sa nasucho: dlaždica
 * sa zapne ako klik (`zapniDlazdice`), generátor vyrobí riadky (`generujModul`) a tá istá požiadavka sa vyhodnotí tým
 * istým porovnaním ako `lib/ai/suvislosti.ts` (`stavPoziadaviek`). Navyše ju musí splniť **hlavný riadok** novej práce –
 * práca je tou chýbajúcou vecou, nie ju iba prinesie ako súčasť („Špárovanie dlažby“, súčasť Dlažby, by inak „splnilo“
 * špárovanie obkladu).
 *
 * Kandidáti = dlaždice definície, ktoré nie sú zapnuté (skrytá v Správe nie, vlastné práce zákazky nie), v poradí
 * konfigurátora. Pre každú požiadavku, ktorú by pridal návrh „Pridať položku“ (chýba celkom a patrí do otvoreného
 * konfigurátora): práve jedna dlaždica vyhovuje → tá; viac → prvá v poradí konfigurátora, iba ak sú všetky v tom istom
 * kroku, inak žiadna (zapíše sa do `viac`); žiadna → ostáva „Pridať položku“. Riadok ponúkne prácu prvej požiadavky
 * pravidla, ktorá ju má; po kliku sa riadok vyhodnotí znova (zvyšok ukáže sám).
 *
 * Súčasti prác (prepínač „Špárovanie“ v Obklade) sa tu nezapínajú – požiadavku, ktorú by splnila iba súčasť, ostáva
 * „Pridať položku“. Čisté funkcie, bez peňazí – rozhodujú iba predmety generovaných riadkov.
 */
import { pravidlaModulu, stavPoziadaviek, zodpoveda, type Poziadavka, type Pravidlo } from '@/lib/ai/suvislosti'
import type { Rozpocet } from '@/lib/kalkulacia'
import { dlazdiceModulu, generujModul, polozkaZRiadku, type DlazdicaVKroku, type VstupGenerovania } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, GenerovanyRiadok, Id, KonfigModulu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, konfigModulu, type KontextAkcie } from './akcie'
import { zapniDlazdice } from './prace'

/** Práca, ktorú riadok súvislosti ponúkne: dlaždica, jej názov a krok, kódy požiadaviek pravidla, ktoré splní. */
export type PracaSuvislosti = { dlazdica: Id; nazov: string; krok: string; poziadavky: string[] }

/** Požiadavka, ktorú spĺňa viac dlaždíc: ktoré (v poradí konfigurátora) a ktorá sa ponúkla (null = žiadna). */
export type ViacPrac = { pravidlo: string; poziadavka: string; dlazdice: Id[]; ponuknuta: Id | null }

export type VysledokPracSuvislosti = {
  /** pravidlo → práca, ktorú riadok ponúkne („Pridať prácu“); bez záznamu ostáva „Pridať položku“ */
  prace: ReadonlyMap<string, PracaSuvislosti>
  viac: ViacPrac[]
}

export type VstupPracSuvislosti = {
  rozpocet: Rozpocet
  /** otvorený dynamický konfigurátor */
  modulKod: string
  definicia: DefiniciaKonfiguratora
  /** revízia definície pre modul bez volieb (prvý klik ju zapíše) */
  definiciaId: Uuid
  /** iba tieto pravidlá (napr. tie, ktoré majú „Pridať položku“); vynechané = všetky pravidlá konfigurátora */
  pravidla?: readonly string[]
  /**
   * stav zdrojových konfigurátorov závislej definície (`zdrojeGenerovania`, materiál 02); vynechané = `{}` – skupiny
   * materiálu nemajú hlavný riadok, súvislosti ich tak či tak neponúkajú
   */
  zdroje?: VstupGenerovania['zdroje']
}

const PRAZDNY: VysledokPracSuvislosti = { prace: new Map(), viac: [] }

/** Sekcia generovaných riadkov nasucho (pre porovnanie nerozhoduje). */
const SEKCIA_NASUCHO = 'nasucho'

/** Rozpočet s modulom, ktorého generované riadky sú z volieb `konfig` (ručné položky ostávajú, ako sú). */
function sVolbami(r: Rozpocet, modulKod: string, konfig: KonfigModulu, riadky: readonly GenerovanyRiadok[]): Rozpocet {
  return {
    ...r,
    moduly: r.moduly.map((m) =>
      m.kod !== modulKod
        ? m
        : {
            ...m,
            konfig,
            polozky: [
              ...m.polozky.filter((p) => p.konfigKluc === null),
              ...riadky.map((g, i) => polozkaZRiadku(g, { id: `${SEKCIA_NASUCHO}:${g.konfigKluc}`, sekciaId: SEKCIA_NASUCHO, poradie: i + 1 })),
            ],
          },
    ),
  }
}

/** Deterministické id výskytov nasucho (do zákazky sa nedostanú – skutočný klik pridelí nové). */
function idNasucho(): () => string {
  let n = 0
  return () => `nasucho-${++n}`
}

const kluc = (pravidlo: string, poziadavka: string) => `${pravidlo}\u0000${poziadavka}`

/**
 * Práce, ktoré nesplnené pravidlá súvislostí otvoreného dynamického konfigurátora naozaj splnia (overené nasucho).
 * Rozpočet = aktuálny stav obchodu (aj neuložené zmeny), voľby modulu z neho.
 */
export function praceSuvislosti(vstup: VstupPracSuvislosti): VysledokPracSuvislosti {
  const { rozpocet: r, modulKod, definicia } = vstup
  const modul = r.moduly.find((m) => m.kod === modulKod)
  if (!modul) return PRAZDNY
  // požiadavky, ktoré by pridal návrh „Pridať položku“ (v poradí pravidla)
  const chybajuce: { pravidlo: Pravidlo; poziadavky: Poziadavka[] }[] = []
  for (const p of pravidlaModulu(modulKod)) {
    if (vstup.pravidla && !vstup.pravidla.includes(p.kod)) continue
    const z = (stavPoziadaviek(r, modulKod, p) ?? []).filter((x) => x.stav === 'chyba' && x.doModulu).map((x) => x.poziadavka)
    if (z.length > 0) chybajuce.push({ pravidlo: p, poziadavky: z })
  }
  if (chybajuce.length === 0) return PRAZDNY

  const konfig = konfigModulu(modul, vstup.definiciaId)
  const k: KontextAkcie = { definicia, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti, noveId: idNasucho() }
  const kandidati = dlazdiceModulu(definicia, konfig).filter((x) => !x.vlastna && x.dlazdica.skryta !== true && !jeZapnuta(konfig, x.dlazdica.id))

  /** dlaždica → požiadavky (pravidlo + kód), ktoré jej zapnutie splní */
  const splna = new Map<Id, Set<string>>()
  for (const x of kandidati) {
    const z = zapniDlazdice(k, konfig, [x.dlazdica.id])
    if (z.zapnute.length === 0) continue
    const riadky = generujModul({ definicia, konfig: z.konfig, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti, zdroje: vstup.zdroje ?? {} }).riadky
    // hlavné riadky výskytov práce (dlaždica bola vypnutá – všetky jej riadky sú nové)
    const hlavneRiadky = riadky.filter((g) => g.dlazdica === x.dlazdica.id && g.sucast === null)
    // rýchle sito: hlavný riadok práce musí sedieť na niektorú chýbajúcu požiadavku (inak netreba nič vyhodnocovať)
    const moze = chybajuce.filter((c) => c.poziadavky.some((p) => hlavneRiadky.some((g) => zodpoveda(g.predmet, p))))
    if (moze.length === 0) continue
    const po = sVolbami(r, modulKod, z.konfig, riadky)
    for (const c of moze) {
      const stav = stavPoziadaviek(po, modulKod, c.pravidlo)
      for (const p of c.poziadavky) {
        const splnena = stav?.find((y) => y.poziadavka.kod === p.kod)?.stav === 'splnena'
        if (!splnena || !hlavneRiadky.some((g) => zodpoveda(g.predmet, p))) continue
        const s = splna.get(x.dlazdica.id) ?? new Set<string>()
        s.add(kluc(c.pravidlo.kod, p.kod))
        splna.set(x.dlazdica.id, s)
      }
    }
  }

  const prace = new Map<string, PracaSuvislosti>()
  const viac: ViacPrac[] = []
  for (const c of chybajuce) {
    for (const p of c.poziadavky) {
      const vyhovuju: DlazdicaVKroku[] = kandidati.filter((x) => splna.get(x.dlazdica.id)?.has(kluc(c.pravidlo.kod, p.kod)))
      if (vyhovuju.length === 0) continue
      const prva = vyhovuju[0] as DlazdicaVKroku
      const jedenKrok = vyhovuju.every((x) => x.krok.id === prva.krok.id)
      const vybrana = vyhovuju.length === 1 || jedenKrok ? prva : null
      if (vyhovuju.length > 1) viac.push({ pravidlo: c.pravidlo.kod, poziadavka: p.kod, dlazdice: vyhovuju.map((x) => x.dlazdica.id), ponuknuta: vybrana?.dlazdica.id ?? null })
      if (!vybrana || prace.has(c.pravidlo.kod)) continue
      const splnene = c.poziadavky.filter((q) => splna.get(vybrana.dlazdica.id)?.has(kluc(c.pravidlo.kod, q.kod))).map((q) => q.kod)
      prace.set(c.pravidlo.kod, { dlazdica: vybrana.dlazdica.id, nazov: vybrana.dlazdica.nazov, krok: vybrana.krok.nazov, poziadavky: splnene })
    }
  }
  return { prace, viac }
}
