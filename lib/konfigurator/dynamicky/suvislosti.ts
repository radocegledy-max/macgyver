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
 * „Pridať položku“. Výnimka (kolo k16): dlaždica bez hlavného riadku s **hlavnou súčasťou** (`Sucast.hlavna` – Podložka
 * pod podlahu, Soklové lišty v 05) – riadok hlavnej súčasti je jej hlavný riadok, takže „Laminátová podlaha nemá
 * podložku …“ ponúkne zapnutie dlaždice Podložka (ako klik v kroku 2), nie ručnú položku vedľa konfigurátora.
 * Čisté funkcie, bez peňazí – rozhodujú iba predmety generovaných riadkov.
 */
import { POTREBY_POZNAMOK, pravidlaModulu, stavPoziadaviek, zodpoveda, type PotrebaPoznamky, type Poziadavka, type Pravidlo } from '@/lib/ai/suvislosti'
import { normalizuj } from '@/lib/ai/text'
import type { Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import {
  aktivneDlazdice,
  cislaMimoRozsahu,
  dlazdiceModulu,
  dlazdiceNaDoplnenie,
  generujModul,
  hodnotyVyskytu,
  kusyVyskytu,
  najdiDlazdicu,
  navrhPrepojenia,
  obsahDefinicie,
  platiVazba,
  modulyNaCitanie,
  platiPodmienkaVyskytu,
  platiStav,
  polozkaZRiadku,
  pridajZoStartu,
  startZOdporucania,
  volbyParametra,
  zdrojeGenerovania,
  type DlazdicaVKroku,
  type VstupGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import { vyhodnotVymery } from '@/lib/kalkulacia/vymery'
import type { DefiniciaKonfiguratora, Dlazdica, GenerovanyRiadok, Id, KonfigModulu, PodmienkaStavu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { adresaKroku, definiciaModulu, type KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { jeZapnuta, konfigModulu, prazdnyKonfig, type KontextAkcie } from './akcie'
import { konfiguratoryVTexte, otvorit, vKonfiguratore } from './poznamky'
import { zapniDlazdice } from './prace'
import { vetaMimoRozsahu } from './rozsah'
import type { Definicie } from './zosuladenie'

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
    // hlavné riadky výskytov práce (dlaždica bola vypnutá – všetky jej riadky sú nové); dlaždica bez hlavného riadku
    // s hlavnou súčasťou (`Sucast.hlavna` – Podložka a Soklové lišty v 05) má za hlavný riadok riadok tej súčasti –
    // inak by riadok ponúkol „Pridať položku“ (ručná položka vedľa konfigurátora) namiesto zapnutia jeho dlaždice;
    // 01 – 04 hlavnú súčasť nemajú
    const hlavna = x.dlazdica.sucasti.find((s) => s.hlavna === true)?.id
    const hlavneRiadky = riadky.filter((g) => g.dlazdica === x.dlazdica.id && (g.sucast === null || (hlavna !== undefined && g.sucast === hlavna)))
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

// ---------------------------------------------------------------------------------------------------------------
// Súvislosti prepojenia po miestnostiach (kolo k16 – docs/KONFIGURATOR-PODLAHA.md §8.2)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Súvislosť prepojenia: veta a čin – pás návrhu z iného konfigurátora (`prepojenie` = `pridajPodlaPrepojenia` tej
 * dlaždice, text tlačidla z definície) alebo odkaz na krok iného konfigurátora (`odkaz`).
 */
export type SuvislostPrepojenia = {
  kod: string
  text: string
  cin: CinSuvislosti
}

/**
 * Čin súvislosti: pás návrhu z iného konfigurátora (`prepojenie`), odkaz na krok iného konfigurátora (`odkaz`), kolo
 * k17 (súvislosti zákazky – J-N6-4): `odobrat` = vypnúť dlaždicu, ktorej sa zákazka už netýka (jedno Vrátiť),
 * `doplnit` = pás doplnenia (dlaždice, ktoré zákazka potrebuje a konfigurátor ešte nemá).
 */
export type CinSuvislosti =
  | { druh: 'prepojenie'; dlazdica: Id; text: string }
  | { druh: 'odkaz'; href: string; text: string }
  | { druh: 'odobrat'; dlazdica: Id; text: string }
  | { druh: 'doplnit'; text: string }

/** Prvé písmeno malým uprostred vety; skratka ostane („WC“, „LED pás“ – nie „wC“; fáza C k25). */
const malym = (t: string) => {
  const [a = '', b = ''] = [...t]
  return b !== '' && b === b.toLocaleUpperCase('sk') && b !== b.toLocaleLowerCase('sk') ? t : a.toLocaleLowerCase('sk') + t.slice(a.length)
}
const velkym = (t: string) => (t ? t.charAt(0).toLocaleUpperCase('sk') + t.slice(1) : t)
const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x.at(-1)}`)
/** „v miestnosti Kuchyňa“ / „v miestnostiach Kuchyňa a Chodba“ (názvy miestností sa neskloňujú). */
const vMiestnostiach = (nazvy: readonly string[]) => `${nazvy.length === 1 ? 'miestnosti' : 'miestnostiach'} ${zoznam(nazvy)}`

/**
 * Modul má pôvodné položky (riadky bez `konfigKluc` – zákazka spred dynamického konfigurátora): súvislosť o ňom
 * netvrdí „chýba“ / „neráta sa“, iba povie, kde to skontrolovať (kolo k19 A2).
 */
const maPovodne = (m: Pick<Rozpocet['moduly'][number], 'polozky'> | undefined) => m?.polozky.some((p) => p.konfigKluc === null) ?? false
/** „– v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: plávajúca podlaha“ (bez zhody v čísle). */
const skontrolujtePovodne = (nazovModulu: string, co: string) => `${vKonfiguratore(nazovModulu)} sú pôvodné položky, skontrolujte tam, či je medzi nimi: ${co}`
/** Dovetok súvislosti, ktorej čin je návrh v module s pôvodnými položkami. */
const NAVRH_K_POVODNYM = 'v tomto konfigurátore sú pôvodné položky, návrh sa pridá k nim'

/**
 * Súvislosti medzi kartami dlaždice s prepojením (05 Podlaha) a dlaždicou iného konfigurátora (01 plávajúca podlaha)
 * po miestnostiach – čo jeden konfigurátor má a druhý pre tú istú miestnosť nie:
 * - „V miestnosti Kuchyňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.“ – podlaha v
 *   miestnosti, kde sa v zapnutom zdroji neráta pokládka (odkaz na krok zdroja); pri pokládke s vlastným množstvom
 *   (miestnosti nevedno) sa nehlási;
 * - „V Stavbe – práca sa kladie plávajúca podlaha v miestnosti Chodba, ale podlaha pre ňu nie je.“ – pokládka
 *   v miestnosti bez podlahy (`navrhPrepojenia` – tlačidlo pásu návrhu, napr. „Laminát do tých istých miestností“).
 * Iba zapnutý modul s voľbami a zapnutý zdroj s voľbami; texty z definície (veta a tlačidlo prepojenia, názvy dlaždíc),
 * miestnosti v poradí zákazky. Čistá funkcia nad rozpočtom (panel asistenta, Kontrola pred odoslaním).
 */
export function suvislostiPrepojenia(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const konfig = m?.konfig ?? null
  const def = konfig ? definicie[konfig.definiciaId] : undefined
  if (!m?.zapnuty || !konfig || !def) return []
  const poradie = [...r.miestnosti].sort((a, b) => a.poradie - b.poradie)
  const nazvy = (kody: ReadonlySet<string>) => poradie.filter((x) => kody.has(x.kod)).map((x) => x.nazov)
  const out: SuvislostPrepojenia[] = []
  for (const { dlazdica: dl } of dlazdiceModulu(def, konfig)) {
    const p = dl.prepojenie
    if (!p) continue
    const zdroj = r.moduly.find((x) => x.kod === p.modul)
    const defZ = zdroj?.konfig ? definicie[zdroj.konfig.definiciaId] : undefined
    const dlZ = defZ ? najdiDlazdicu(defZ, p.dlazdica) : null
    if (!zdroj?.zapnuty || !zdroj.konfig || !defZ || !dlZ) continue
    const aktivna = aktivneDlazdice(defZ, zdroj.konfig).has(dlZ.id)
    const vyskytyZ = aktivna ? (zdroj.konfig.dlazdice[dlZ.id]?.vyskyty ?? []) : []
    // vec a plochy práce (kolo k17, J-N1-5) – vlastné vety; karty z miestností (05) ďalej ako v k16
    if (dl.mnozstvo.druh === 'kusyVMiestnostiach' || dl.mnozstvo.druh === 'plochyPrace') {
      out.push(...suvislostiVeciAPloch(r, definicie, def, konfig, dl, { kod: zdroj.kod, nazov: zdroj.nazov, definicia: defZ, konfig: zdroj.konfig, povodne: maPovodne(zdroj) }, dlZ, aktivna, nazvy, maPovodne(m)))
      continue
    }
    const pokladka = new Set(vyskytyZ.flatMap((v) => (v.vlastne === null ? v.miestnosti : [])))
    const stav = konfig.dlazdice[dl.id]
    const podlahy = new Set(stav?.zapnuta ? stav.vyskyty.flatMap((v) => (v.vlastne === null ? v.miestnosti : [])) : [])
    // podlaha bez pokládky (pri pokládke s vlastným množstvom miestnosti nevedno – nehlási sa); zdroj s pôvodnými
    // položkami pokládku môže mať medzi nimi – veta povie, kde to skontrolovať
    if (!vyskytyZ.some((v) => v.vlastne !== null)) {
      const bez = nazvy(new Set([...podlahy].filter((kod) => !pokladka.has(kod))))
      if (bez.length > 0) {
        out.push({
          kod: `prepojenie:${dl.id}:bezPokladky`,
          text: maPovodne(zdroj)
            ? `V ${vMiestnostiach(bez)} je nová ${malym(dl.nazov)} – ${skontrolujtePovodne(zdroj.nazov, malym(dlZ.nazov))}.`
            : `V ${vMiestnostiach(bez)} je nová ${malym(dl.nazov)}, ale ${vKonfiguratore(zdroj.nazov)} sa tam ${malym(dlZ.nazov)} neráta.`,
          cin: { druh: 'odkaz', href: adresaKroku(zdroj.kod, defZ, dlazdiceModulu(defZ, zdroj.konfig).find((x) => x.dlazdica.id === dlZ.id)?.krok.id ?? null), text: otvorit(zdroj.nazov) },
        })
      }
    }
    // pokládka bez podlahy – návrh z prepojenia (mapované voľby, miestnosti bez podlahy)
    const ine = zdrojeGenerovania(r, definicie, def, [p.modul])
    const navrh = navrhPrepojenia(def, konfig, dl, ine, r.miestnosti)
    if (navrh.length > 0) {
      const kody = new Set(navrh.flatMap((g) => g.kody))
      const n = nazvy(kody)
      const par = dl.parametre.find((x) => x.id === p.parameter)
      const volby = par && 'volby' in par ? volbyParametra(konfig, dl.id, par) : []
      const nazvyVolieb = navrh.map((g) => {
        const o = volby.find((x) => x.id === g.volba)
        return malym(o?.kratko ?? o?.nazov ?? g.volba)
      })
      out.push({
        kod: `prepojenie:${dl.id}:bezPodlahy`,
        text: maPovodne(m) ? `${p.veta} v ${vMiestnostiach(n)} – ${NAVRH_K_POVODNYM}.` : `${p.veta} v ${vMiestnostiach(n)}, ale ${malym(dl.nazov)} pre ${n.length === 1 ? 'ňu' : 'ne'} nie je.`,
        cin: { druh: 'prepojenie', dlazdica: dl.id, text: p.tlacidlo.replace('{volby}', velkym(zoznam(nazvyVolieb))) },
      })
    }
  }
  return out
}

/** Zdrojový konfigurátor prepojenia (zapnutý, s voľbami a definíciou); `povodne` = má pôvodné položky. */
type ZdrojSuvislosti = { kod: string; nazov: string; definicia: DefiniciaKonfiguratora; konfig: KonfigModulu; povodne: boolean }

/** „ňu“ / „ne“ podľa počtu miestností. */
const preNe = (n: readonly string[]) => (n.length === 1 ? 'ňu' : 'ne')

/**
 * Súvislosti prepojenia veci a plôch práce (kolo k17, J-N1-5) – obe strany z definície tohto konfigurátora:
 * - **tam bez tu** (`navrhPrepojenia` – to isté ako pás návrhu): „V Zdravotechnike sa montuje umývadlo v miestnosti
 *   Kúpeľňa, ale umývadlo pre ňu nie je.“, „V Stavbe – práca sa kladie dlažba v miestnosti Kuchyňa, ale dlažba pre ňu nie
 *   je.“ – tlačidlo pásu (text z prepojenia); kusy iba pod „Inde“: „…, ale vešiak tu nie je.“;
 * - **tu bez tam** (iba vec ↔ vec po miestnostiach): „V miestnosti Kúpeľňa je vaňa, ale v konfigurátore Zdravotechnika sa
 *   tam vaňa neráta.“ – odkaz na krok zdroja (vec tu v miestnosti, kde zdroj nemá kus; „Inde“ sa nehlási; voľba
 *   „nenavrhovať“ – napr. bez batérie – nevadí).
 * Modul s pôvodnými položkami (kolo k19 A2) netvrdí „nie je“ / „neráta sa“: tu „… – v tomto konfigurátore sú pôvodné
 * položky, návrh sa pridá k nim.“, zdroj „… – v konfigurátore Zdravotechnika sú pôvodné položky, skontrolujte tam, či je
 * medzi nimi: vaňa.“
 */
function suvislostiVeciAPloch(
  r: Rozpocet,
  definicie: Definicie,
  def: DefiniciaKonfiguratora,
  konfig: KonfigModulu,
  dl: Dlazdica,
  zdroj: ZdrojSuvislosti,
  dlZ: Dlazdica,
  aktivna: boolean,
  nazvy: (kody: ReadonlySet<string>) => string[],
  povodneTu: boolean,
): SuvislostPrepojenia[] {
  const p = dl.prepojenie as NonNullable<Dlazdica['prepojenie']>
  const out: SuvislostPrepojenia[] = []
  const ine = zdrojeGenerovania(r, definicie, def, [p.modul])
  const navrh = navrhPrepojenia(def, konfig, dl, ine, r.miestnosti)
  if (navrh.length > 0) {
    const n = nazvy(new Set(navrh.flatMap((g) => g.kody)))
    const par = p.parameter === undefined ? undefined : dl.parametre.find((x) => x.id === p.parameter)
    const volby = par && 'volby' in par ? volbyParametra(konfig, dl.id, par) : []
    const nazvyVolieb = [...new Set(navrh.map((g) => {
      const o = volby.find((x) => x.id === g.volba)
      return o ? malym(o.kratko ?? o.nazov) : malym(dl.nazov)
    }))]
    const kde = n.length > 0 ? ` v ${vMiestnostiach(n)}` : ''
    out.push({
      kod: `prepojenie:${dl.id}:tamBezTu`,
      text: povodneTu ? `${p.veta}${kde} – ${NAVRH_K_POVODNYM}.` : n.length > 0 ? `${p.veta}${kde}, ale ${malym(dl.nazov)} pre ${preNe(n)} nie je.` : `${p.veta}, ale ${malym(dl.nazov)} tu nie je.`,
      cin: { druh: 'prepojenie', dlazdica: dl.id, text: p.tlacidlo.replace('{volby}', velkym(zoznam(nazvyVolieb))) },
    })
  }
  // tu bez tam – iba vec ↔ vec (kusy po miestnostiach na oboch stranách)
  if (dl.mnozstvo.druh !== 'kusyVMiestnostiach' || dlZ.mnozstvo.druh !== 'kusyVMiestnostiach') return out
  const stav = konfig.dlazdice[dl.id]
  const tu = new Set((stav?.zapnuta ? stav.vyskyty : []).flatMap((v) => kusyVyskytu(v, r.miestnosti).podla.map(([kod]) => kod)))
  const tam = new Set((aktivna ? (zdroj.konfig.dlazdice[dlZ.id]?.vyskyty ?? []) : []).flatMap((v) => kusyVyskytu(v, r.miestnosti).podla.map(([kod]) => kod)))
  const bez = nazvy(new Set([...tu].filter((kod) => !tam.has(kod))))
  if (bez.length > 0) {
    out.push({
      kod: `prepojenie:${dl.id}:tuBezTam`,
      text: zdroj.povodne
        ? `V ${vMiestnostiach(bez)} je ${malym(dl.nazov)} – ${skontrolujtePovodne(zdroj.nazov, malym(dlZ.nazov))}.`
        : `V ${vMiestnostiach(bez)} je ${malym(dl.nazov)}, ale ${vKonfiguratore(zdroj.nazov)} sa tam ${malym(dlZ.nazov)} neráta.`,
      cin: { druh: 'odkaz', href: adresaKroku(zdroj.kod, zdroj.definicia, dlazdiceModulu(zdroj.definicia, zdroj.konfig).find((x) => x.dlazdica.id === dlZ.id)?.krok.id ?? null), text: otvorit(zdroj.nazov) },
    })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Zhoda počtov s iným konfigurátorom (kolo k17, U19 – docs/KONFIGURATOR-OKNA-DVERE.md J-N3-2)
// ---------------------------------------------------------------------------------------------------------------

/** Kusy dlaždice tu: vec = kusy po miestnostiach aj „Inde“, kusy = kusy výskytov, vypínač = 1 za výskyt; inak 0. */
function kusyDlazdice(konfig: KonfigModulu, dl: Dlazdica, r: Rozpocet): ReturnType<typeof d> {
  const stav = konfig.dlazdice[dl.id]
  if (!stav?.zapnuta) return d('0')
  return stav.vyskyty.reduce((n, v) => {
    const z = dl.mnozstvo
    if (z.druh === 'kusyVMiestnostiach') return n.plus(d(kusyVyskytu(v, r.miestnosti).spolu))
    if (z.druh === 'kusy') return n.plus(d(v.kusy ?? z.predvolene))
    if (z.druh === 'vypinac') return n.plus(1)
    return n
  }, d('0'))
}

/**
 * Zhoda počtov (`DefiniciaKonfiguratora.zhodyPoctov`): kusy dlaždíc tu vs. množstvo položiek cenníka v inom
 * konfigurátore (riadky podľa položky – aj ručné „Pôvodné položky“; množstvo naviazané na výmeru sa vyhodnotí). Iba
 * keď sú oba počty kladné a líšia sa (chýbajúcu prácu hlásia pravidlá k12): „Okná – tu 4, v Stavbe – práca 2.“ +
 * „Otvoriť Stavbu – práca“ (krok dlaždice tam, ak ju zhoda pomenuje). Iný konfigurátor vypnutý = nič.
 */
export function suvislostiZhody(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const konfig = m?.konfig ?? null
  const def = konfig ? definicie[konfig.definiciaId] : undefined
  if (!m?.zapnuty || !konfig || !def?.zhodyPoctov) return []
  let vymery: ReturnType<typeof vyhodnotVymery> | null = null
  const out: SuvislostPrepojenia[] = []
  for (const z of def.zhodyPoctov) {
    const tamModul = r.moduly.find((x) => x.kod === z.modul)
    if (!tamModul?.zapnuty) continue
    const tu = z.dlazdice.reduce((n, id) => {
      const dl = najdiDlazdicu(def, id)
      return dl ? n.plus(kusyDlazdice(konfig, dl, r)) : n
    }, d('0'))
    const polozky = new Set(z.polozky)
    const tam = tamModul.polozky.reduce((n, p) => {
      if (!p.zapocitana || p.katalogPolozkaId === null || !polozky.has(p.katalogPolozkaId)) return n
      let q: string | null = p.mnozstvo
      if (p.vazba !== null && !p.vazbaPrerusena) {
        vymery ??= vyhodnotVymery(r.vymery)
        const v = vymery.vymery[p.vazba]
        q = v && !v.chyba ? v.hodnota : null
      }
      return q === null ? n : n.plus(d(q))
    }, d('0'))
    if (!tu.gt(0) || !tam.gt(0) || tu.eq(tam)) continue
    const defTam = tamModul.konfig ? definicie[tamModul.konfig.definiciaId] : undefined
    const krokTam = defTam && z.dlazdicaTam ? (dlazdiceModulu(defTam, tamModul.konfig as KonfigModulu).find((x) => x.dlazdica.id === z.dlazdicaTam)?.krok.id ?? null) : null
    const tamText = vKonfiguratore(tamModul.nazov)
    out.push({
      kod: `zhoda:${z.id}`,
      text: `${z.nazov} – tu ${fcislo(tu.toString(), 0, 2)}, ${tamText} ${fcislo(tam.toString(), 0, 2)}.`,
      cin: { druh: 'odkaz', href: adresaKroku(tamModul.kod, defTam ?? null, krokTam), text: otvorit(tamModul.nazov) },
    })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Súvislosti zákazky (kolo k17, U20 – docs/KONFIGURATOR-REZIA.md J-N6-4)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Súvislosti dlaždíc s väzbou na obsah zákazky (`Dlazdica.kZakazke`) – iba zapnutý konfigurátor, ktorý už niečo má:
 * - zapnutá dlaždica, ktorej väzba neplatí: „Pri „Osádzanie okien“ v zákazke chýba, čoho sa to týka: okná.“ – čin
 *   „Odobrať“ (vypne dlaždicu, jedno Vrátiť);
 * - dlaždice, ktoré zákazka potrebuje a konfigurátor ešte nemá (pás doplnenia): „Podľa zákazky ešte chýba: Osádzanie
 *   okien (okná).“ – čin „Doplniť“.
 * Nič neblokuje (panel, Kontrola pred odoslaním). Väzba `vzdy` sa nehlási.
 */
export function suvislostiZakazky(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const konfig = m?.konfig ?? null
  const def = konfig ? definicie[konfig.definiciaId] : undefined
  if (!m?.zapnuty || !konfig || !def) return []
  const zapnute = dlazdiceModulu(def, konfig).filter((x) => !x.vlastna && konfig.dlazdice[x.dlazdica.id]?.zapnuta === true && (konfig.dlazdice[x.dlazdica.id]?.vyskyty.length ?? 0) > 0)
  if (zapnute.length === 0) return []
  const obsah = obsahDefinicie(r, def)
  const out: SuvislostPrepojenia[] = []
  for (const { dlazdica: dl } of zapnute) {
    const v = dl.kZakazke
    if (!v || 'vzdy' in v || platiVazba(v, obsah).plati) continue
    const co = [...new Set(v.obsah.map((o) => o.co))]
    out.push({ kod: `zakazka:${dl.id}:bezObsahu`, text: `Pri „${dl.nazov}“ v zákazke chýba, čoho sa to týka: ${zoznam(co)}.`, cin: { druh: 'odobrat', dlazdica: dl.id, text: 'Odobrať' } })
  }
  const doplnit = dlazdiceNaDoplnenie(def, konfig, obsah)
  if (doplnit.length > 0) {
    const casti = doplnit.map((x) => {
      const co = [...new Set(x.zdroje.map((z) => z.co))]
      return co.length > 0 ? `${x.nazov} (${zoznam(co)})` : x.nazov
    })
    // modul s pôvodnými položkami: čo zákazka potrebuje, môže byť medzi nimi – netvrdí „chýba“ (kolo k19 A2)
    const text = maPovodne(m) ? `Podľa zákazky by sa hodilo: ${casti.join(', ')} – ${NAVRH_K_POVODNYM}.` : `Podľa zákazky ešte chýba: ${casti.join(', ')}.`
    out.push({ kod: 'zakazka:doplnenie', text, cin: { druh: 'doplnit', text: 'Doplniť' } })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Súvislosti tichých viet (kolo k22 B6 – docs/KOLO-K22.md R6)
// ---------------------------------------------------------------------------------------------------------------

/** Začiatky slov veci dlaždice („Kazetová klimatizácia“ → kazet, klima) – položka cieľa ich musí menovať (`vec`). */
const slovaVeci = (dl: Pick<Dlazdica, 'nazov'>) => normalizuj(dl.nazov).split(' ').filter((w) => w.length >= 4).map((w) => w.slice(0, 5))

/** Položka spĺňa potrebu vety: vzor `hladat` a pri `vec` aj meno veci dlaždice. */
const splnaPotrebu = (predmet: string, potreba: PotrebaPoznamky, vec: readonly string[]) => zodpoveda(predmet, potreba.hladat) && (!potreba.vec || zodpoveda(predmet, { vzory: [...vec] }))

/**
 * Súvislosti tichých viet definície (kolo k22 B6, docs/KOLO-K22.md R6) – rozhoduje tvar definície: zapnutá dlaždica
 * s výskytom, pre ktorý veta platí (`ak`, `kym`), veta menuje iný konfigurátor zákazky (odkaz definície alebo názov vo vete
 * – `konfiguratoryVTexte`) a slovník `POTREBY_POZNAMOK` spozná, čo tam posiela. Kontroluje sa to, čo v cieľovom
 * konfigurátore je – položky zapnutého konfigurátora (aj ručné a vlastné práce), ktoré potrebu spĺňajú; ak ju spĺňa
 * niektorá, súvislosť mlčí:
 * - „V miestnostiach Obývačka a Spálňa je klimatizácia, ale v konfigurátore Elektroinštalácia sa elektrický prívod
 *   neráta.“ + „Otvoriť konfigurátor Elektroinštalácia“ (krok dlaždice cieľa, ktorej názov potrebu spĺňa – „Sadrokartónový
 *   strop“; inak začiatok);
 * - cieľ vypnutý: „…, ale konfigurátor Elektroinštalácia je v tejto zákazke vypnutý.“;
 * - cieľ s pôvodnými položkami: „… – v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: podhľad.“
 * Jedna súvislosť za potrebu a cieľ: klimatizácia aj kazetová bez prívodu = „V miestnostiach Obývačka a Spálňa sú
 * klimatizácia a kazetová klimatizácia, ale …“ (kľúč `poznamka:<potreba>:<cieľ>`). Veta, ktorej potrebu slovník nespozná,
 * kontrolu nemá (iba „Otvoriť“ v bloku – `vetyVyskytu`). Panel Agent aj Kontrola pred odoslaním (`suvislostiModulu`).
 */
export function suvislostiPoznamok(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const konfig = m?.konfig ?? null
  const def = konfig ? definicie[konfig.definiciaId] : undefined
  if (!m?.zapnuty || !konfig || !def) return []
  const poradie = [...r.miestnosti].sort((a, b) => a.poradie - b.poradie)
  // jedna súvislosť za potrebu a cieľové konfigurátory – dlaždice (klimatizácia aj kazetová) a ich miestnosti sa zlúčia
  const skupiny = new Map<string, { potreba: PotrebaPoznamky; ciele: Rozpocet['moduly']; dlazdice: Dlazdica[]; kde: Set<string> }>()
  for (const { dlazdica: dl } of dlazdiceModulu(def, konfig)) {
    const stav = konfig.dlazdice[dl.id]
    if (!stav?.zapnuta || stav.vyskyty.length === 0 || !dl.poznamky) continue
    const vec = slovaVeci(dl)
    for (const p of dl.poznamky) {
      if (p.kym !== undefined && !platiStav(def, konfig, p.kym)) continue
      const vyskyty = stav.vyskyty.filter((v) => p.ak === undefined || platiPodmienkaVyskytu(p.ak, hodnotyVyskytu(konfig, dl, v)))
      if (vyskyty.length === 0) continue
      // konfigurátory zákazky, ktoré veta menuje (odkaz definície prvý)
      const kody = [...new Set([...(p.odkaz && p.odkaz.modul !== modulKod ? [p.odkaz.modul] : []), ...konfiguratoryVTexte(p.text, modulKod).map((x) => x.kod)])]
      const ciele = kody.flatMap((kod) => r.moduly.find((x) => x.kod === kod) ?? [])
      if (ciele.length === 0) continue
      for (const potreba of POTREBY_POZNAMOK) {
        if (!zodpoveda(p.text, potreba.veta)) continue
        // to, čo v cieli je: započítaná položka zapnutého konfigurátora, ktorá potrebu spĺňa
        if (ciele.some((c) => c.zapnuty && c.polozky.some((x) => x.zapocitana && splnaPotrebu(x.predmet, potreba, vec)))) continue
        const kluc = `poznamka:${potreba.kod}:${ciele.map((c) => c.kod).join('+')}`
        const g = skupiny.get(kluc) ?? { potreba, ciele, dlazdice: [], kde: new Set<string>() }
        if (!g.dlazdice.some((x) => x.id === dl.id)) g.dlazdice.push(dl)
        for (const v of vyskyty) {
          const kodyV = dl.mnozstvo.druh === 'kusyVMiestnostiach' ? kusyVyskytu(v, r.miestnosti).podla.map(([kod]) => kod) : v.vlastne === null ? v.miestnosti : []
          kodyV.forEach((kod) => g.kde.add(kod))
        }
        skupiny.set(kluc, g)
      }
    }
  }
  return [...skupiny].map(([kluc, { potreba, ciele, dlazdice, kde }]): SuvislostPrepojenia => {
    const nazvy = poradie.filter((x) => kde.has(x.kod)).map((x) => x.nazov)
    const veci = zoznam(dlazdice.map((dl) => malymNazov(dl.nazov)))
    const je = dlazdice.length === 1 ? 'je' : 'sú'
    const podmet = nazvy.length > 0 ? `V ${vMiestnostiach(nazvy)} ${je} ${veci}` : `${velkym(veci)} ${je} v zákazke`
    const vec = dlazdice.flatMap((dl) => slovaVeci(dl))
    const zapnute = ciele.filter((c) => c.zapnuty)
    const povodne = zapnute.find((c) => maPovodne(c))
    const text =
      zapnute.length === 0
        ? `${podmet}, ale ${ciele.length === 1 ? `konfigurátor ${ciele[0]?.nazov} je` : `konfigurátory ${zoznam(ciele.map((c) => c.nazov))} sú`} v tejto zákazke ${ciele.length === 1 ? 'vypnutý' : 'vypnuté'}.`
        : povodne
          ? `${podmet} – ${skontrolujtePovodne(povodne.nazov, potreba.nazov)}.`
          : `${podmet}, ale ${zapnute.map((c) => vKonfiguratore(c.nazov)).join(' ani ')} sa ${potreba.nazov} neráta.`
    // odkaz: zapnutý cieľ (s pôvodnými ten), krok dlaždice, ktorej názov potrebu spĺňa
    const ciel = povodne ?? zapnute[0] ?? (ciele[0] as (typeof ciele)[number])
    const defC = ciel.konfig ? definicie[ciel.konfig.definiciaId] : undefined
    const krok = defC ? (dlazdiceModulu(defC, ciel.konfig as KonfigModulu).find((x) => !x.vlastna && x.dlazdica.skryta !== true && splnaPotrebu(x.dlazdica.nazov, potreba, vec))?.krok.id ?? null) : null
    return { kod: kluc, text, cin: { druh: 'odkaz', href: adresaKroku(ciel.kod, defC ?? null, krok), text: otvorit(ciel.nazov) } }
  })
}

/**
 * Celá rodina súvislostí otvoreného dynamického konfigurátora (K7): prepojenie po miestnostiach (05, veci, plochy),
 * zhoda počtov, súvislosti zákazky a tichých viet (kolo k22 B6) – v tomto poradí. Čistá funkcia nad rozpočtom (panel
 * Agent, Kontrola pred odoslaním); nič neblokuje PDF ani odoslanie.
 */
export function suvislostiModulu(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  return [
    ...suvislostiPrepojenia(r, definicie, modulKod),
    ...suvislostiZhody(r, definicie, modulKod),
    ...suvislostiZakazky(r, definicie, modulKod),
    ...suvislostiPoznamok(r, definicie, modulKod),
    ...suvislostiRozsahu(r, definicie, modulKod),
  ]
}

/**
 * Čísla mimo rozsahu (kolo k25, R5): výskyt zapnutej dlaždice, ktorého číselný parameter je mimo `min` / `max`
 * („Poter (Obývačka): Hrúbka 10 cm je mimo 3 – 8 cm – overte.“) – bod v Kontrole pred odoslaním aj v paneli Agent so
 * skokom na krok dlaždice; ráta sa so zadaným číslom, nič sa neblokuje. Kľúč končí `:mimoRozsahu`.
 */
export function suvislostiRozsahu(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const def = m?.konfig ? definicie[m.konfig.definiciaId] : undefined
  if (!m?.zapnuty || !m.konfig || !def) return []
  const konfig = m.konfig
  const out: SuvislostPrepojenia[] = []
  for (const x of dlazdiceModulu(def, konfig)) {
    if (!jeZapnuta(konfig, x.dlazdica.id)) continue
    for (const v of konfig.dlazdice[x.dlazdica.id]?.vyskyty ?? []) {
      const nazvy = r.miestnosti.filter((mm) => v.miestnosti.includes(mm.kod)).map((mm) => mm.nazov)
      for (const c of cislaMimoRozsahu(x.dlazdica, hodnotyVyskytu(konfig, x.dlazdica, v))) {
        out.push({
          kod: `${modulKod}:${v.id}:${c.parameter}:mimoRozsahu`,
          text: `${x.dlazdica.nazov}${nazvy.length > 0 ? ` (${zoznam(nazvy)})` : ''}: ${vetaMimoRozsahu(c)}`,
          cin: { druh: 'odkaz', href: adresaKroku(modulKod, def, x.krok.id), text: otvorit(m.nazov) },
        })
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Spätná súvislosť prepojenia (kolo k18, R2 – docs/KOLO-K18.md)
// ---------------------------------------------------------------------------------------------------------------

/** Dlaždice, ktoré podmienka chce mať pridané (bez tých pod „nie“). */
function dlazdicePodmienky(p: PodmienkaStavu): Id[] {
  if ('dlazdica' in p) return [p.dlazdica]
  if ('vsetky' in p) return p.vsetky.flatMap(dlazdicePodmienky)
  if ('niektora' in p) return p.niektora.flatMap(dlazdicePodmienky)
  return []
}

/** Názov v strede vety malým (skratka „WC“ ostane). */
const malymNazov = (t: string) => (/^\p{Lu}\p{Ll}/u.test(t) ? malym(t) : t)

/**
 * Spätná súvislosť prepojenia v paneli **zdrojového** konfigurátora (kolo k18, R2): iný zapnutý konfigurátor zákazky má
 * z tohto čo navrhnúť a nič z toho ešte nemá – prepojenie dlaždice (`Dlazdica.prepojenie` na tento konfigurátor: pás
 * návrhu tam by niečo pridal, dlaždica tam nie je zapnutá) alebo odporúčanie z iného konfigurátora
 * (`Odporucanie.zKonfiguratora`: podmienka tu platí, odporúčanie sa tam ukáže a niečo pridá). Najviac jedna veta za cieľový
 * konfigurátor, z dát definícií: „V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu (Plávajúca podlaha).“ + odkaz
 * „Otvoriť konfigurátor Podlaha“ na krok prvej takej dlaždice (tam čaká pás návrhu alebo odporúčanie). **Iba panel
 * Agent** – Kontrola pred odoslaním a PDF ju nemajú (`suvislostiModulu` ju nevolá). Čistá funkcia nad rozpočtom.
 */
export function suvislostiSpatne(r: Rozpocet, konfiguratory: KonfiguratoryZakazky, modulKod: string): SuvislostPrepojenia[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const def = m ? definiciaModulu(m, konfiguratory) : null
  if (!m?.zapnuty || !m.konfig || !def) return []
  const konfig = m.konfig
  const aktivne = aktivneDlazdice(def, konfig)
  if (aktivne.size === 0) return []
  const out: SuvislostPrepojenia[] = []
  for (const c of [...r.moduly].sort((a, b) => a.poradie - b.poradie)) {
    if (c.kod === modulKod || !c.zapnuty) continue
    const defC = definiciaModulu(c, konfiguratory)
    if (!defC) continue
    const konfigC = c.konfig ?? prazdnyKonfig(konfiguratory.aktivne[c.kod] ?? '')
    const zdroje: Id[] = []
    const ciele: { dlazdica: Dlazdica; krok: Id }[] = []
    const pridaj = (z: readonly Id[], dl: Dlazdica, krok: Id) => {
      for (const id of z) if (!zdroje.includes(id)) zdroje.push(id)
      if (!ciele.some((x) => x.dlazdica.id === dl.id)) ciele.push({ dlazdica: dl, krok })
    }
    // prepojenie dlaždice tam na tento konfigurátor: pás návrhu by pridal a dlaždica tam nič nemá
    const tam = dlazdiceModulu(defC, konfigC)
    for (const { dlazdica: dl, krok } of tam) {
      const p = dl.prepojenie
      if (!p || p.modul !== modulKod || !aktivne.has(p.dlazdica) || jeZapnuta(konfigC, dl.id) || dl.skryta === true) continue
      if (navrhPrepojenia(defC, konfigC, dl, zdrojeGenerovania(r, konfiguratory.definicie, defC, [modulKod]), r.miestnosti).length === 0) continue
      pridaj([p.dlazdica], dl, krok.id)
    }
    // odporúčanie tam z tohto konfigurátora: ukáže sa (podmienky tu aj tam) a niečo pridá
    for (const krok of defC.kroky) {
      for (const o of krok.odporucania) {
        const z = o.zKonfiguratora
        const dl = tam.find((x) => x.dlazdica.id === o.dlazdica)?.dlazdica
        if (z?.modul !== modulKod || !dl || dl.skryta === true || jeZapnuta(konfigC, o.dlazdica)) continue
        if (!platiStav(def, konfig, z.podmienka) || !platiStav(defC, konfigC, o.podmienka)) continue
        if (o.vyskyt || o.aj) {
          const p = pridajZoStartu(defC, startZOdporucania(o), konfigC, r.miestnosti, r.vypocetMiestnosti, idNasucho(), zdrojeGenerovania(r, konfiguratory.definicie, defC), zdrojeGenerovania(r, konfiguratory.definicie, defC, modulyNaCitanie(defC)))
          if (p.pridane.length === 0) continue
        }
        pridaj(dlazdicePodmienky(z.podmienka).filter((id) => aktivne.has(id)), dl, krok.id)
      }
    }
    const prva = ciele[0]
    if (!prva || zdroje.length === 0) continue
    // bez zhody v čísle (názvy z dát môžu byť v množnom – „Parapety“): „… ešte chýba: …“, „čo je tu (…)“
    const nazvyTu = zdroje.flatMap((id) => najdiDlazdicu(def, id)?.nazov ?? [])
    const nazvyTam = [...new Set(ciele.map((x) => malymNazov(x.dlazdica.nazov)))]
    // cieľ s pôvodnými položkami (zákazka spred dynamického konfigurátora): okno môže byť medzi nimi – veta netvrdí
    // „chýba“, povie, kde to skontrolovať (kolo k19 A2)
    out.push({
      kod: `spatne:${c.kod}`,
      text: maPovodne(c)
        ? `${velkym(vKonfiguratore(c.nazov))} sú pôvodné položky – skontrolujte tam, či je medzi nimi: ${zoznam(nazvyTam)}.`
        : `${velkym(vKonfiguratore(c.nazov))} ešte chýba: ${zoznam(nazvyTam)} – podľa toho, čo je tu (${zoznam(nazvyTu)}).`,
      cin: { druh: 'odkaz', href: adresaKroku(c.kod, defC, prva.krok), text: otvorit(c.nazov) },
    })
  }
  return out
}
