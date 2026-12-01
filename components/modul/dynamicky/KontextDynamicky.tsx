'use client'

import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { useMiestnostiZakazky } from '@/components/miestnosti/useMiestnostiZakazky'
import type { KonfiguratorModulu as DataKonfiguratora } from '@/lib/data/konfigurator'
import type { Modul, Rozpocet, VysledokModulu } from '@/lib/kalkulacia'
import { generujModul, modulyVazieb, obsahDefinicie, type PraceZdrojov, type VstupGenerovania } from '@/lib/kalkulacia/konfigurator'
import { modulyOdporucani, zdrojeDefinicie, zdrojeGenerovania, zdrojeMaterialu } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, KonfigModulu, ObsahZakazky, VysledokGenerovania } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModulu, zacatOdznova, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { podobaKonfiguratora, vPodobe } from '@/lib/konfigurator/dynamicky/podoba'
import { dovetokPlochInde, maPlochyInde, operaciePreviazania } from '@/lib/konfigurator/dynamicky/plochy-inde'
import { idPodlaKluca, povodnePolozky, praceZakladu, suhrny, viditelneKroky, zakladSum, type PovodnePolozkyModulu, type Suhrny, type ZakladPohladu, type ZakladSum } from '@/lib/konfigurator/dynamicky/pohlad'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { ChybaZosuladenia, operacieKonfiguratora, type Definicie } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import type { MoznostiVykonania } from '@/lib/store'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'

/**
 * Dáta dynamického konfigurátora zo servera (stránka modulu, `nacitajKonfiguratorModulu`) – bez samotnej definície:
 * definície zákazky prídu na klienta jedinou cestou, z rámu (`useKonfiguratoryZakazky`, layout); po zmene v Správe ich
 * `zapisSpravy` obnoví (`revalidatePath`).
 */
export type DataDynamicka = {
  konfigurator: Omit<DataKonfiguratora, 'definicia'>
  /** Admin – „Nastavenia konfigurátora“, „Uložiť do Správy“ */
  admin: boolean
  /** verzia zákazky (vstup „Uložiť do Správy“) */
  verziaId: string
}

/** Slot „Uložiť do Správy“ (`UlozitDoSpravy` zo Správy, zapojí ho `KonfiguratorModulu`; iba Admin). */
export type SlotUlozenia = (vstup: VstupUlozeniaDoSpravy) => ReactNode

/** Oznam s Vrátiť: krok histórie, ku ktorému patrí (`poslednyKrok` obchodu – kolo k18 R4). */
type Oznam = { text: string; krok: number | null; fokus: string | null; bezVratit?: true; cin?: MoznostiZmeny['cin'] }

export type MoznostiZmeny = {
  /** rovnaká značka do 900 ms = jeden krok Vrátiť (písanie do poľa, ťahanie farby) */
  znacka?: string
  /** oznam s Vrátiť v spodnej lište po vratnom čine */
  oznam?: string
  /** selektor prvku, na ktorý ide focus po Vrátiť z oznamu */
  fokus?: string
  /**
   * oznam povie aj karty iných konfigurátorov, ktoré sú bez plôch tohto (nielen tie, ktoré plochy stratili práve teraz) –
   * rýchly štart a „Začať odznova“ (kolo k23 a-B10)
   */
  plochyInde?: true
  /**
   * čin v ozname pred Vrátiť (kolo k24 a-A1 – „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ po štarte); platí, kým je
   * krok oznamu posledný
   */
  cin?: { text: string; onClick: () => void; rz?: string }
}

export type HodnotaDynamicka = {
  kod: string
  data: DataDynamicka
  definicia: DefiniciaKonfiguratora
  /** definície zákazky (rám) + definícia tohto modulu – zosúladenie, skoky */
  definicie: Definicie
  /** voľby modulu (bez uložených volieb prázdne s pripnutou revíziou) */
  konfig: KonfigModulu
  modul: Modul
  vm: VysledokModulu
  /** generovanie nad aktuálnymi voľbami (výsledky výskytov – rozpis, cena, súčasti, krátky popis) */
  gen: VysledokGenerovania
  /** id položky podľa `konfigKluc` */
  ids: ReadonlyMap<string, string>
  /**
   * základ súm výskytov, vecí a krokov: bez zlúčených riadkov `ids` a `vm`; pri zlúčených riadkoch (04) časti riadkov
   * (`zakladSum` – zlúčený riadok patrí viacerým veciam)
   */
  sumy: ZakladSum
  suhrny: Suhrny
  z: ZakladPohladu
  upravy: boolean
  interne: boolean
  /** kontext akcií (definícia, miestnosti, nové id; pri materiáli z prác aj stav zdrojov) */
  akcia: KontextAkcie
  /**
   * práce zdrojových konfigurátorov zo zákazky (materiál 02, plochy práce 09 – kolo k17 U1); definícia bez zdrojov (01)
   * null
   */
  prace: PraceZdrojov | null
  /**
   * definícia je materiál z prác (02 – `zdrojeMaterialu`): vlastný materiál, pás prác, počty riadkov v páse krokov; 09
   * (plochy práce 01) má práce, ale materiál nie je
   */
  material: boolean
  /** indexy krokov, ktoré sa kreslia (02 skryje kroky bez prác; 01 všetky) */
  viditelne: number[]
  /** nové voľby → zosúladená dávka (jedno Vrátiť); vráti, či sa uložila */
  zmen: (konfig: KonfigModulu, moznosti?: MoznostiZmeny) => boolean
  /**
   * „Začať odznova“ (kolo k23 a-B10): zmaže voľby a zapamätá si ich – rýchly štart alebo dlaždica potom karty iných
   * konfigurátorov z plôch práce naviaže na nové výskyty v tých istých miestnostiach (`operaciePreviazania`)
   */
  zacatOdznova: () => boolean
  /** oznam bez Vrátiť (nič sa nezmenilo – „Ceny sú aktuálne“); zmizne pri ďalšej zmene */
  oznamBezZmeny: (text: string) => void
  /** iné operácie (pôvodné položky, miestnosti) s oznamom */
  vykonajSOznamom: (operacie: readonly Operacia[], moznosti?: MoznostiZmeny & Pick<MoznostiVykonania, 'znacka'>) => boolean
  /** oznam pre spodnú lištu (s Vrátiť), kým sa nič ďalšie nezmenilo */
  oznam: Hlasenie | null
  /** zmena miestností z pásu miestností (ako v kroku 2: zosúladenie všetkých konfigurátorov, oznam s Vrátiť) */
  zmenMiestnosti: (ops: Operacia[], znacka?: string) => void
  /**
   * písanie do poľa čísla (`PoleCisla`): zápisy počas písania idú pod značkou poľa – jedno písanie = jeden krok
   * Vrátiť zmenu; `null` = písanie skončilo (iba ak ešte patrí tomu istému poľu)
   */
  pisanie: (znacka: string | null, predtym?: string) => void
  /** hĺbka histórie pri vstupe do poľa (Esc vráti písanie bez stopy v histórii) */
  hlbkaHistorie: () => number
  /**
   * Esc po písaní: vráti kroky histórie, ktoré písanie pridalo (Vrátiť zmenu potom nevracia „prázdny“ krok); ak
   * história nestačí (orezaná), zapíše voľby spred písania
   */
  vratPisanie: (hlbka: number, pred: KonfigModulu) => void
  /** rozbalený výskyt (jeden naraz, ako ukážka) */
  otvoreny: string | null
  otvor: (vyskyt: string | null) => void
  /**
   * id prázdneho stĺpca mriežky pre vec bez výskytu (`virtualnyKonfig`) – stabilné počas obrazovky, aby prvé číslo
   * v stĺpci a voľba v jeho editore „zhmotnili“ výskyt s tým istým id (editor ostane otvorený)
   */
  idStlpca: (dlazdica: string) => string
  /** otvorený formulár „+ vlastný …“ */
  vlastnaForma: { vyskyt: string; parameter: string } | null
  nastavVlastnuFormu: (f: { vyskyt: string; parameter: string } | null) => void
  ulozitDoSpravy: SlotUlozenia | undefined
}

const Kontext = createContext<HodnotaDynamicka | null>(null)

/**
 * Prekrytie hodnôt kontextu pre časť obrazovky – editor prázdneho stĺpca mriežky pracuje nad voľbami s prázdnym
 * výskytom (`virtualnyKonfig`): akcie editora ho zhmotnia jednou zmenou.
 */
export function PrekrytieDynamicky({ hodnota, children }: { hodnota: HodnotaDynamicka; children: ReactNode }) {
  return <Kontext value={hodnota}>{children}</Kontext>
}

/** Kontext, ak je (prvok použiteľný aj samostatne – `PoleCisla` v teste prvkov). */
export function useDynamickyAkJe(): HodnotaDynamicka | null {
  return use(Kontext)
}

export function useDynamicky(): HodnotaDynamicka {
  const h = use(Kontext)
  if (!h) throw new Error('Dynamický konfigurátor: komponent musí byť vnútri <DynamickyProvider>.')
  return h
}

const uuid = () => globalThis.crypto.randomUUID()

/** Definícia bez skupín materiálu (01) nemá zdroje – stabilný prázdny objekt (generovanie sa nepočíta zbytočne). */
const BEZ_ZDROJOV: VstupGenerovania['zdroje'] = {}

/**
 * Stav obrazovky dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6): voľby modulu z obchodu, generovanie
 * a sumy z enginu, `zmen` = `operacieKonfiguratora` → `vykonaj` (jedno kliknutie = jedna dávka = jedno Vrátiť zmenu),
 * oznam s Vrátiť, rozbalený výskyt a formulár vlastnej voľby. Musí byť vnútri `KonfiguratorProvider`.
 */
export function DynamickyProvider({ data, definicia, ulozitDoSpravy, children }: { data: DataDynamicka; definicia: DefiniciaKonfiguratora; ulozitDoSpravy?: SlotUlozenia; children: ReactNode }) {
  const obchod = useObchod()
  const ramu = useKonfiguratoryZakazky()
  const { kod, upravy, interne, korenRef, index } = useKonfigurator()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)) as Modul
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  const vypocet = useRozpocet((s) => s.rozpocet.vypocetMiestnosti)
  const vm = useVysledok((v) => v.moduly[kod]) as VysledokModulu
  // krok navrchu histórie: oznam s Vrátiť platí, kým je jeho krok posledný (Vrátiť = krok späť ako Ctrl Z – kolo k18 R4)
  const posledny = useRozpocet((s) => s.poslednyKrok)
  const { cenyDefinicie } = data.konfigurator
  const ulozenyKonfig = modul.konfig
  // podoba definície (kolo k24 b-B3): konfigurátor bez obsahu z dlaždíc v upraviteľnej verzii ukáže a pri prvej zmene
  // uloží najnovšiu aktívnu podobu; s obsahom pripnutú (tú istú rozhodne `KonfiguratorModulu` pre `definicia`)
  const najnovsia = ramu.aktivne[kod]
  const definiciaId = podobaKonfiguratora(ulozenyKonfig, data.konfigurator.definiciaId, najnovsia, upravy, ramu.definicie)
  const konfig = useMemo(() => (ulozenyKonfig ? vPodobe(ulozenyKonfig, definiciaId) : konfigModulu({ konfig: null }, definiciaId)), [ulozenyKonfig, definiciaId])
  const definicie = useMemo<Definicie>(() => ({ ...ramu.definicie, [definiciaId]: definicia }), [ramu.definicie, definiciaId, definicia])
  // materiál z prác (02): stav zdrojových konfigurátorov zo zákazky; 01 zdroje nemá (moduly sa vôbec nesledujú)
  const zavisla = useMemo(() => zdrojeDefinicie(definicia).length > 0, [definicia])
  // odporúčania z iného konfigurátora (03: „V Stavbe – práca sa stierkuje a maľuje …“) – stav tých modulov iba na čítanie
  const odporucaniaZInych = useMemo(() => modulyOdporucani(definicia), [definicia])
  // väzby dlaždíc na obsah zákazky (kolo k17 U11 – réžia „Podľa zákazky“, pás doplnenia): položky iných modulov
  const vazby = useMemo(() => modulyVazieb(definicia).length > 0, [definicia])
  const material = useMemo(() => zdrojeMaterialu(definicia).length > 0, [definicia])
  const sledovatModuly = zavisla || odporucaniaZInych.length > 0 || vazby
  const moduly = useRozpocet((s) => (sledovatModuly ? s.rozpocet.moduly : null))
  const vymery = useRozpocet((s) => (vazby ? s.rozpocet.vymery : null))
  const obsah = useMemo<ObsahZakazky | undefined>(() => (moduly === null || vymery === null ? undefined : obsahDefinicie({ moduly, vymery }, definicia)), [moduly, vymery, definicia])
  const zdroje = useMemo(() => (moduly === null || !zavisla ? BEZ_ZDROJOV : zdrojeGenerovania({ moduly }, definicie, definicia)), [moduly, definicie, definicia, zavisla])
  const ine = useMemo(
    () => (moduly === null || odporucaniaZInych.length === 0 ? undefined : zdrojeGenerovania({ moduly }, definicie, definicia, odporucaniaZInych)),
    [moduly, definicie, definicia, odporucaniaZInych],
  )
  const gen = useMemo(() => generujModul({ definicia, konfig, miestnosti, vypocet, zdroje }), [definicia, konfig, miestnosti, vypocet, zdroje])
  const ids = useMemo(() => idPodlaKluca(modul.polozky), [modul.polozky])
  // sumy vecí a krokov z častí zlúčených riadkov (04); bez zlúčenia tie isté `ids` a `vm`
  const zaklad = useMemo(() => zakladSum(gen, ids, vm, modul.prirazka), [gen, ids, vm, modul.prirazka])
  const sumy = useMemo(() => suhrny(definicia, gen, zaklad.ids, zaklad.vm, { riadky: material }), [definicia, gen, zaklad, material])
  const stlpce = useRef(new Map<string, string>())
  const idStlpca = useCallback((dlazdica: string) => {
    let id = stlpce.current.get(dlazdica)
    if (id === undefined) {
      id = uuid()
      stlpce.current.set(dlazdica, id)
    }
    return id
  }, [])
  // šablóny miestností firmy: rýchly štart povie, čo nepridá do miestnosti bez označenia jej šablóny (kolo k18 R3)
  const sablony = data.konfigurator.sablonaMiestnosti
  // pôvodné položky modulu (kolo k19 A1, A2): veta pri štartoch, oznam po prvom pridaní, návrhy povedia, že sa pridajú
  // k nim; objekt sa mení, iba keď sa zmení počet alebo suma (pohľad sa neprepočíta pri každej zmene ceny)
  const povodneTeraz = povodnePolozky(modul.polozky, vm)
  const pocetPovodnych = povodneTeraz?.pocet ?? 0
  const sumaPovodnych = povodneTeraz?.suma ?? ''
  const povodne = useMemo<PovodnePolozkyModulu | null>(() => (pocetPovodnych === 0 ? null : { pocet: pocetPovodnych, suma: sumaPovodnych }), [pocetPovodnych, sumaPovodnych])
  // iné konfigurátory s pôvodnými položkami (fáza C k19): karta štartu o nich nepovie „zatiaľ nie je nič“; reťazec kódov,
  // aby sa pohľad neprepočítal pri každej zmene iného modulu
  const povodneInychKody = useMemo(() => (moduly === null || odporucaniaZInych.length === 0 ? '' : moduly.filter((m) => odporucaniaZInych.includes(m.kod) && m.polozky.some((p) => p.konfigKluc === null)).map((m) => m.kod).join(' ')), [moduly, odporucaniaZInych])
  const povodneIne = useMemo(() => (povodneInychKody === '' ? undefined : new Set(povodneInychKody.split(' '))), [povodneInychKody])
  const z = useMemo<ZakladPohladu>(
    () => ({ definicia, konfig, miestnosti, vypocet, prirazka: modul.prirazka, cenyDefinicie, sablony, povodne, ...(zavisla ? { zdroje } : {}), ...(ine ? { ine } : {}), ...(obsah ? { obsah } : {}), ...(povodneIne ? { povodneIne } : {}) }),
    [definicia, konfig, miestnosti, vypocet, modul.prirazka, cenyDefinicie, sablony, povodne, zdroje, zavisla, ine, obsah, povodneIne],
  )
  // stav iných konfigurátorov aj do akcií (05: štart „ako pokládka“, pás návrhu – `pridajPodlaPrepojenia`); iba na čítanie
  const akcia = useMemo<KontextAkcie>(
    () => ({ definicia, miestnosti, vypocet, noveId: uuid, ...(zavisla ? { zdroje } : {}), ...(ine ? { ine } : {}), ...(obsah ? { obsah } : {}) }),
    [definicia, miestnosti, vypocet, zdroje, zavisla, ine, obsah],
  )
  const prace = useMemo(() => praceZakladu(z), [z])
  const viditelne = useMemo(() => viditelneKroky(definicia, konfig, upravy, index, prace), [definicia, konfig, upravy, index, prace])
  const pisanieRef = useRef<string | null>(null)
  const pisanie = useCallback((znacka: string | null, predtym?: string) => {
    if (znacka !== null || predtym === undefined || pisanieRef.current === predtym) pisanieRef.current = znacka
  }, [])

  const [oznamStav, setOznam] = useState<Oznam | null>(null)
  const [otvoreny, otvor] = useState<string | null>(null)
  const [vlastnaForma, nastavVlastnuFormu] = useState<{ vyskyt: string; parameter: string } | null>(null)

  // miestnosti z pásu: ten istý hák ako krok 2 (zosúladenie, oznam „Pridaná / Odobratá miestnosť“ s Vrátiť – kým je
  // jeho krok posledný, Vrátiť = krok späť); oznam platí, kým je krok navrchu – ďalšia zmena ho nahradí ako oznamy volieb
  const miestnostiZakazky = useMiestnostiZakazky(definicie)
  const [krokMiestnosti, setKrokMiestnosti] = useState<number | null>(null)
  const zmenMiestnosti = useCallback(
    (ops: Operacia[], znacka?: string) => {
      miestnostiZakazky.zmen(ops, znacka)
      setOznam(null)
      setKrokMiestnosti(obchod.poslednyKrok())
    },
    [miestnostiZakazky, obchod],
  )

  /**
   * Po čine: oznam patrí kroku, ktorý čin pridal (bez zmeny rozpočtu krok nevznikol – oznam nie je). Karty iných
   * konfigurátorov z plôch práce tohto, ktoré čin previazal alebo nechal bez plôch, dostanú dovetok (kolo k23 a-B10).
   */
  const poCine = useCallback(
    (moznosti: MoznostiZmeny | undefined, pred: Rozpocet) => {
      const krok = obchod.poslednyKrok()
      const po = obchod.stav().rozpocet
      const dovetok = krok !== null && po !== pred && maPlochyInde(po, definicie, kod) ? dovetokPlochInde(pred, po, definicie, kod, moznosti?.plochyInde === true) : null
      const text = moznosti?.oznam && dovetok ? `${moznosti.oznam}${/[.!?]$/.test(moznosti.oznam) ? '' : '.'} ${dovetok}` : (moznosti?.oznam ?? dovetok ?? '')
      if (text && krok !== null && po !== pred) {
        setOznam({ text, krok, fokus: moznosti?.fokus ?? null, ...(moznosti?.cin ? { cin: moznosti.cin } : {}) })
        oznamCitacke(korenRef.current, text)
      } else setOznam(null)
    },
    [obchod, korenRef, definicie, kod],
  )

  // voľby pred „Začať odznova“ – štart alebo dlaždica potom karty iných konfigurátorov naviaže na nové výskyty (a-B10)
  const predOdznova = useRef<KonfigModulu | null>(null)
  const zmen = useCallback(
    (novy: KonfigModulu, moznosti?: MoznostiZmeny) => {
      const pred = obchod.stav().rozpocet
      let operacie: Operacia[]
      try {
        operacie = operacieKonfiguratora(pred, definicie, { modul: kod, konfig: novy }, uuid, { ceny: cenyDefinicie })
        // karty iných konfigurátorov z plôch práce: zaniknutý výskyt → nový v tých istých miestnostiach (jedna dávka)
        const stary = maPlochyInde(pred, definicie, kod) ? (predOdznova.current ?? pred.moduly.find((m) => m.kod === kod)?.konfig ?? null) : null
        const v = stary ? aplikujDavku(pred, operacie) : null
        if (stary && v?.ok) operacie = [...operacie, ...operaciePreviazania(v.rozpocet, definicie, kod, stary, uuid)]
      } catch (e) {
        if (e instanceof ChybaZosuladenia) return false
        throw e
      }
      const znacka = moznosti?.znacka ?? pisanieRef.current
      const v = obchod.vykonaj(operacie, znacka ? { znacka } : undefined)
      if (!v.ok) return false
      poCine(moznosti, pred)
      return true
    },
    [obchod, definicie, kod, cenyDefinicie, poCine],
  )

  const zacatOdznovaKontext = useCallback(() => {
    const pred = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)?.konfig ?? null
    // prázdny konfigurátor prejde na najnovšiu aktívnu podobu (kolo k24 b-B3); Vrátiť vráti aj pôvodnú
    const nova = upravy && najnovsia !== undefined && ramu.definicie[najnovsia] ? najnovsia : undefined
    if (!zmen(zacatOdznova(konfig, nova), { oznam: 'Všetko odobraté', plochyInde: true })) return false
    predOdznova.current = pred
    return true
  }, [obchod, kod, konfig, zmen, upravy, najnovsia, ramu.definicie])

  const oznamBezZmeny = useCallback(
    (text: string) => {
      setOznam({ text, krok: obchod.poslednyKrok(), fokus: null, bezVratit: true })
      oznamCitacke(korenRef.current, text)
    },
    [obchod, korenRef],
  )

  const hlbkaHistorie = useCallback(() => obchod.stav().historia.spat, [obchod])
  const vratPisanie = useCallback(
    (hlbka: number, pred: KonfigModulu) => {
      while (obchod.stav().historia.spat > hlbka) if (!obchod.spat().ok) break
      const teraz = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)?.konfig ?? null
      if (teraz !== null && JSON.stringify(teraz) !== JSON.stringify(pred)) zmen(pred)
      setOznam(null)
    },
    [obchod, kod, zmen],
  )

  const vykonajSOznamom = useCallback(
    (operacie: readonly Operacia[], moznosti?: MoznostiZmeny) => {
      if (operacie.length === 0) return false
      const pred = obchod.stav().rozpocet
      const v = obchod.vykonaj(operacie, moznosti?.znacka ? { znacka: moznosti.znacka } : undefined)
      if (!v.ok) return false
      poCine(moznosti, pred)
      return true
    },
    [obchod, poCine],
  )

  // oznam platí, kým je jeho krok posledný v histórii (Vrátiť zmenu, Ctrl Z alebo ďalšia zmena ho skryjú) – jeho Vrátiť
  // je preto vždy krok späť (to isté ako Ctrl Z; Ctrl Z potom pokračuje starším krokom)
  const oznamVolieb = useMemo<Hlasenie | null>(() => {
    if (!oznamStav || oznamStav.krok !== posledny) return null
    if (oznamStav.bezVratit) return { druh: 'ok', text: oznamStav.text }
    return {
      druh: 'ok',
      text: oznamStav.text,
      ...(oznamStav.cin ? { dalsia: oznamStav.cin } : {}),
      akcia: {
        text: 'Vrátiť',
        onClick: () => {
          const fokus = oznamStav.fokus
          obchod.spat()
          setOznam(null)
          requestAnimationFrame(() => {
            const ciel = fokus ? document.querySelector<HTMLElement>(fokus) : null
            ;(ciel ?? document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]'))?.focus({ preventScroll: Boolean(ciel) })
          })
        },
      },
    }
  }, [oznamStav, posledny, obchod])
  const oznam = oznamVolieb ?? (miestnostiZakazky.oznam && (miestnostiZakazky.oznam.druh === 'chyba' || (krokMiestnosti !== null && krokMiestnosti === posledny)) ? miestnostiZakazky.oznam : null)

  const hodnota = useMemo<HodnotaDynamicka>(
    () => ({
      kod,
      data,
      definicia,
      definicie,
      konfig,
      modul,
      vm,
      gen,
      ids,
      sumy: zaklad,
      suhrny: sumy,
      z,
      upravy,
      interne,
      akcia,
      prace,
      material,
      viditelne,
      zmen,
      zacatOdznova: zacatOdznovaKontext,
      oznamBezZmeny,
      vykonajSOznamom,
      oznam,
      zmenMiestnosti,
      pisanie,
      hlbkaHistorie,
      vratPisanie,
      otvoreny,
      otvor,
      idStlpca,
      vlastnaForma,
      nastavVlastnuFormu,
      ulozitDoSpravy: data.admin ? ulozitDoSpravy : undefined,
    }),
    [kod, data, definicia, definicie, konfig, modul, vm, gen, ids, zaklad, sumy, z, upravy, interne, akcia, prace, material, viditelne, zmen, zacatOdznovaKontext, oznamBezZmeny, vykonajSOznamom, oznam, zmenMiestnosti, pisanie, hlbkaHistorie, vratPisanie, otvoreny, idStlpca, vlastnaForma, ulozitDoSpravy],
  )
  return <Kontext value={hodnota}>{children}</Kontext>
}
