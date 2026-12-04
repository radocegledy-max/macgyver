'use client'

import { useAgentAkJe, useAgentObrazovky, type RegistraciaObrazovky } from '@/components/agent/AgentKontext'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { PasUkladaniaSamostatny } from '@/components/ram/PasUkladania'
import { useAdresaKroku } from '@/components/ram/useKrokyZakazky'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button, ButtonLink, buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { TlacidloNovsejVerzie } from '@/components/zakazky/NovaVerzia'
import type { FokusUpravy } from '@/components/zakazky/UpravaZakazky'
import { VydanePonuky } from '@/components/zakazky/VydanePonuky'
import { odosliVerziu, vytvorNovuVerziu } from '@/lib/data/verzie'
import { nazovFirmy } from '@/lib/firmy/vstupy'
import { useInterneUdaje } from '@/lib/interne-udaje'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import {
  ADRESA_NAHLADU,
  ADRESA_XLSX,
  adresaPdf,
  nalezCien,
  nalezyHlavicky,
  obsahPonuky,
  oznacenieKonfiguratora,
  OZNAM_PRENESENIA,
  oznamNacitaniaCien,
  skokBrzdy,
  vetaStavuVerzie,
  zmenaPrenesenia,
  zmenaVPonuke,
  type Brzda,
  type ChybaHlavicky,
  type RiadokObsahu,
} from '@/lib/pohlady/ponuka'
import { adresaFirmyVSprave } from '@/lib/pohlady/sprava'
import { oznamVypnutia, oznamZapnutia, rozdielPonuky } from '@/lib/pohlady/vyber'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { DialogDph, DialogKlienta, DialogPrirazky } from './DialogyPonuky'
import { FirmaPonuky, type FirmaPonukyUdaje } from './FirmaPonuky'
import { BodCienVPaneli, KontrolaPonuky, type NalezDruhu, type NalezSuvislosti } from './KontrolaPonuky'
import { suvislostiModulu } from '@/lib/konfigurator/dynamicky/suvislosti'
import { chybaDruhuModulu, oznamDruhu, pridajToIste, tlacidloDruhu, vetaKontrolyDruhu } from '@/lib/konfigurator/dynamicky/druh'
import { ChybaZosuladenia, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { maInuCenu, nacitanieCien, type CenyCennika } from '@/lib/konfigurator/dynamicky/ceny'
import { OdkazStiahnutia, useStiahnutie } from './Stiahnutie'
import { TextyPonuky, type TextyPonuky as TextyPonukyTyp } from './TextyPonuky'
import { Vypnute, ZoznamPonuky } from './ZoznamPonuky'

export type { ChybaHlavicky } from '@/lib/pohlady/ponuka'

/** Hlavička ponuky na obrazovke (bez loga a údajov firmy – tie sú v náhľade a v PDF). */
export type HlavickaObrazovky = {
  zakazka: string
  klient: string
  adresa: string
  cisloPonuky: string
  /** „YYYY-MM-DD“ */
  datum: string
  platnostDo: string
  platnostDni: number
}

export type VerziaPonuky = {
  id: string
  cislo: number
  uzamknuta: boolean
  /** ISO 8601; null = neodoslaná */
  uzamknutaKedy: string | null
  /** najnovšia verzia zákazky (iba tá sa dá odoslať) */
  posledna: boolean
}

export type ObrazovkaPonukyProps = {
  hlavicka: HlavickaObrazovky
  verzia: VerziaPonuky
  /** zákazka pre úpravu údajov klienta */
  karta: KartaZakazky
  vydane: VydanaPonuka[]
  /** rola smie meniť zákazky (Admin, Rozpočtár) */
  upravy: boolean
  /** Admin – vo formulári klienta aj vypínač AI, údaje firmy a texty ponuky v Správe */
  admin: boolean
  /** firma, ktorá ponuku vystavuje (kolo k9): riadok „Ponuku vystavuje“ pri viacerých firmách, výber v úprave zákazky */
  firma: FirmaPonukyUdaje
  texty?: TextyPonukyTyp
  /** chýbajúce údaje hlavičky – vynechané = nekontroluje sa */
  chybaHlavicky?: ChybaHlavicky
  /**
   * hlavička a texty uzamknutej verzie sú zo snímky z času odoslania; false pri uzamknutej verzii = odoslaná pred
   * zavedením snímok (hlavička je z aktuálnych údajov)
   */
  zoSnimky?: boolean
  /** dve posledné verzie zákazky – zhrnutie zmien v paneli Agent (null / vynechané = jedna verzia) */
  porovnanieVerzii?: RegistraciaObrazovky['porovnanie']
  /**
   * dnešné ceny cenníka po konfigurátoroch (kolo k23 R7 – bod „N položiek má v cenníku inú cenu · Načítať všetky“);
   * iba rozpracovaná verzia s úpravami, inak null / vynechané
   */
  cenyCennika?: CenyCennika | null
}

type OtvorenyDialog = { druh: 'klient'; fokus: FokusUpravy } | { druh: 'dph' } | { druh: 'prirazka'; kod: string } | null

/**
 * „Jana Nováková · Hlavná 1, Bratislava · ponuka 2026-003/1“ – chýbajúce údaje klienta sa vynechajú (rieši ich
 * kontrola); číslo ponuky sa nezalomí pri spojovníku.
 */
function RiadokHlavicky({ h }: { h: HlavickaObrazovky }) {
  const klient = [h.klient !== ZASTUPNE.klient && h.klient, h.adresa !== ZASTUPNE.adresa && h.adresa].filter(Boolean)
  return (
    <span data-rz="hlavicka-ponuky">
      {klient.length > 0 && `${klient.join(' · ')} · `}
      <span className="whitespace-nowrap">ponuka {h.cisloPonuky}</span>
    </span>
  )
}

/** Id nových riadkov pri náhľade načítania cien (bod Kontroly – nič sa neukladá; ostré id dá čin). */
const idNahladu = () => {
  let n = 0
  return () => `nahlad-${++n}`
}

/** Tichý čin v boxe Odoslanie (Náhľad pre klienta, Excel): riadok cez celú šírku boxu s ikonou vpravo. */
const TICHY_CIN = '-mx-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-[14px] font-bold text-ink transition-colors duration-150 hover:bg-card-2'

/**
 * Krok 4 – Ponuka (Vzhľad B §4.5, Koncept 3 §4.5) pre aktívnu zákazku a verziu:
 * 1. nadpis „Ponuka pre klienta“, pod ním klient · adresa · číslo ponuky a tiché Upraviť (dialóg klienta a platnosti);
 *    pri odoslanej (alebo staršej) verzii box s jednou vetou stavu a „Vytvoriť novú verziu“, v staršej verzii namiesto
 *    neho „Otvoriť verziu 2 (rozpracovaná)“ (kolo k22 A2);
 * 2. box s tabuľkou konfigurátorov (`ZoznamPonuky`) a pod ňou v tom istom boxe prepínač „Zobraziť náklad a zisk“
 *    (interné údaje – voľbu si pamätá prehliadač, `lib/interne-udaje`) a súčty so **Spolu s DPH** 26 px / 800;
 *    vypnuté konfigurátory s položkami v tichom rozbalení pod boxom;
 * 3. vpravo od tabuľky (od 1 280 px, inak pod ňou; so zapnutými internými údajmi vždy pod ňou – tabuľka má celú
 *    šírku) úzky stĺpec: box **Kontrola pred odoslaním** (`KontrolaPonuky`) a box **Odoslanie** – Stiahnuť ponuku (PDF)
 *    hlavné, Odoslať klientovi (modálne potvrdenie, uzamkne verziu), tiché Náhľad pre klienta (`/ponuka?nahlad=1`)
 *    a Excel;
 * 4. Texty ponuky ako rozbalenie pod tabuľkou (úvod a záver zo Správy, poznámky, termín a platby po konfigurátoroch)
 *    a tiché „Späť na skladanie“; pod tým tabuľka Vydané ponuky.
 * Bez spodnej lišty. Rola Len na čítanie a odoslaná verzia: všetko iba na čítanie (PDF a náhľad áno).
 *
 * Kolo k9: pri viacerých firmách je pod hlavičkou riadok **Ponuku vystavuje** (`FirmaPonuky` – čipy, zmena jedným
 * klikom s „Vrátiť“; Čitateľ a odoslaná verzia iba názov); kontrola pred odoslaním upozorní, keď má verzia prenesenie
 * daňovej povinnosti a klient nemá platne overené IČ DPH (čin otvorí úpravu klienta s firemnými údajmi).
 *
 * Kolo k10: firma zákazky, ktorá nie je platiteľ DPH (odoslaná verzia podľa snímky), má v súčtoch jednu sumu „Spolu“
 * a vetu „<Firma> nie je platiteľ DPH – ponuka je bez DPH.“ namiesto DPH so „Zmeniť“; prenesenie daňovej povinnosti
 * sa neuplatní (ani upozornenie kontroly na IČ DPH klienta). Súčty počíta obchod (engine s platiteľom z rámu).
 */
export function ObrazovkaPonuky({ hlavicka: h, verzia, karta, vydane, upravy, admin, firma, texty = null, chybaHlavicky, zoSnimky = false, porovnanieVerzii = null, cenyCennika = null }: ObrazovkaPonukyProps) {
  const agent = useAgentAkJe()
  const router = useRouter()
  const obchod = useObchod()
  const konfiguratory = useKonfiguratoryZakazky()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const menitelna = useRozpocet((s) => s.rezim === 'uprava')
  // obchod drží inú verziu než stránka (niekto medzitým vytvoril novú – rám sa práve načítava znova, kolo k23 a-B6):
  // obsah z obchodu by patril inej verzii, než hovorí hlavička
  const inaVerzia = useRozpocet((s) => s.verziaRozpoctuId !== verzia.id)
  // prenesenie, ktoré sa naozaj uplatní (u neplatiteľa DPH nikdy – kolo k10; uložené na verzii ostáva)
  const prenesenie = useVysledok((v) => v.prenesenieDanovejPovinnosti)
  const obsah = useMemo(() => obsahPonuky(rozpocet, vysledok), [rozpocet, vysledok])
  const [interne, nastavInterne] = useInterneUdaje()
  const stiahni = useStiahnutie()
  const adresaSkladania = useAdresaKroku(3)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [dialog, setDialog] = useState<OtvorenyDialog>(null)
  const [potvrdit, setPotvrdit] = useState(false)
  const [textyOtvorene, setTextyOtvorene] = useState(false)
  const [otvoreneTexty, setOtvoreneTexty] = useState<ReadonlySet<string>>(() => new Set())
  const odoslat = useRef<HTMLButtonElement>(null)
  const vetaRef = useRef<HTMLDivElement>(null)
  const koren = useRef<HTMLDivElement>(null)
  // kam dať focus, keď sa prvok vykreslí (prvok, z ktorého čin prišiel, zanikol); po 5 s sa zabudne
  const fokusPo = useRef<{ selektor: string; do: number } | null>(null)
  const fokusNa = (selektor: string) => {
    fokusPo.current = { selektor, do: Date.now() + 5000 }
  }
  const fokusNaVetu = useRef(false)

  const pracuje = hlasenie?.druh === 'pracuje'
  // firma, ktorá ponuku vystavuje (odoslaná verzia zo snímky) – veta pri súčtoch neplatiteľa DPH, Admin s odkazom do Správy
  const firmaPonuky = {
    nazov: firma.vystavila ?? nazovFirmy(firma.firmy.find((f) => f.id === firma.firmaId) ?? { nazov: '' }),
    sprava: admin && !verzia.uzamknuta ? adresaFirmyVSprave(firma.firmaId) : null,
  }
  const smieOdoslatVerziu = verzia.posledna && !verzia.uzamknuta
  const smieOdoslat = upravy && smieOdoslatVerziu
  const veta = vetaStavuVerzie(verzia)
  const prazdna = obsah.vPonuke.length === 0
  // ceny v zákazke (kolo k23 R7): konfigurátory v ponuke, ktorých snímka má inú cenu než dnešný cenník (rozpracovaná verzia)
  const kodyVPonuke = obsah.vPonuke.map((r) => r.kod).join(' ')
  const nalezCenyZakazky = useMemo(
    () =>
      smieOdoslat && cenyCennika && kodyVPonuke && maInuCenu(rozpocet, cenyCennika, kodyVPonuke.split(' '))
        ? nalezCien(nacitanieCien(rozpocet, konfiguratory.definicie, cenyCennika, idNahladu(), kodyVPonuke.split(' ')))
        : null,
    [smieOdoslat, cenyCennika, kodyVPonuke, rozpocet, konfiguratory.definicie],
  )
  const nalezy = [...(smieOdoslatVerziu && chybaHlavicky ? nalezyHlavicky(chybaHlavicky, prenesenie, obsah.sucty.platitelDph) : []), ...(nalezCenyZakazky ? [nalezCenyZakazky] : [])]
  /** „Načítať všetky“ z panela Agent: ten istý čin ako v Kontrole, veta s Vrátiť vo výsledku panela (obrazovka ostane). */
  const nacitajCenyVPaneli = () => {
    if (!cenyCennika || !agent) return
    const n = nacitanieCien(obchod.stav().rozpocet, konfiguratory.definicie, cenyCennika, () => globalThis.crypto.randomUUID(), obsah.vPonuke.map((r) => r.kod))
    if (n.operacie.length > 0 && agent.vykonajZmenu(n.operacie, oznamNacitaniaCien(n), 'Načítať všetky ceny z cenníka')) setHlasenie(null)
  }

  // panel Agent: texty pre klienta (text ponuky, e-mail, zhrnutie zmien medzi dvoma poslednými verziami) a bod cien
  // tou istou vetou a tým istým činom ako v Kontrole (kolo k23 R7, fáza C) – oznam s Vrátiť je vo výsledku panela
  const castiAgenta = useAgentObrazovky({
    porovnanie: porovnanieVerzii,
    pocet: nalezCenyZakazky ? 1 : 0,
    casti: nalezCenyZakazky ? <BodCienVPaneli nalez={nalezCenyZakazky} onCin={nacitajCenyVPaneli} /> : null,
  })
  // súvislosti prepojenia po miestnostiach (kolo k16 – podlaha 05 a pokládka v 01) a kolo k17 celá rodina (veci,
  // plochy, zhoda počtov, súvislosti zákazky): skok do konfigurátora, kde sa rieši; nič neblokuje PDF ani odoslanie
  const suvislosti = useMemo<NalezSuvislosti[]>(
    () =>
      smieOdoslatVerziu
        ? obsah.vPonuke.flatMap((r) =>
            suvislostiModulu(rozpocet, konfiguratory.definicie, r.kod).map((x) => ({ kluc: x.kod, text: x.text, oznacenie: oznacenieKonfiguratora(r), href: x.cin.druh === 'odkaz' ? x.cin.href : TRASY.modul(r.kod) })),
          )
        : [],
    [smieOdoslatVerziu, obsah.vPonuke, rozpocet, konfiguratory.definicie],
  )
  // miestnosti rovnakého druhu bez vecí prvej miestnosti toho druhu (kolo k24 a-A1 – Kúpeľňa 2 a WC 2): tichý bod s činom
  // „Pridať to isté aj do …“; nebrzdí „Ponuka je pripravená“
  const druhy = useMemo<NalezDruhu[]>(
    () =>
      smieOdoslat
        ? obsah.vPonuke.flatMap((r) => {
            const ch = chybaDruhuModulu(rozpocet, konfiguratory, r.kod)
            return ch ? [{ kluc: r.kod, oznacenie: oznacenieKonfiguratora(r), text: vetaKontrolyDruhu(ch), cin: tlacidloDruhu(ch) }] : []
          })
        : [],
    [smieOdoslat, obsah.vPonuke, rozpocet, konfiguratory],
  )
  /** „Pridať to isté aj do …“ z Kontroly: nad aktuálnym stavom, jedna zmena so zosúladením, oznam s Vrátiť (a-A1). */
  const pridajDoDruhu = (kod: string) => {
    const pred = obchod.stav().rozpocet
    const m = pred.moduly.find((x) => x.kod === kod)
    const ch = chybaDruhuModulu(pred, konfiguratory, kod)
    if (!m?.konfig || !ch) return
    let operacie: Operacia[]
    try {
      operacie = operacieKonfiguratora(pred, konfiguratory.definicie, { modul: kod, konfig: pridajToIste(m.konfig, ch) }, () => globalThis.crypto.randomUUID())
    } catch (e) {
      if (!(e instanceof ChybaZosuladenia)) throw e
      return setHlasenie({ druh: 'chyba', text: 'Nepodarilo sa to pridať – načítajte stránku znova.' })
    }
    const v = obchod.vykonaj(operacie)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.chyba })
    const krok = obchod.poslednyKrok()
    const r = obsah.vPonuke.find((x) => x.kod === kod)
    // bod zmizne – focus na Vrátiť v hlásení
    fokusNa('[data-rz="hlasenie-ponuky"] button')
    setHlasenie({ druh: 'ok', text: `${r ? `${oznacenieKonfiguratora(r)}: ` : ''}${oznamDruhu(ch)}.`, akcia: { text: 'Vrátiť', onClick: () => vratKrok(krok) } })
  }
  // tichý bod (prenesenie daňovej povinnosti – kolo k23 a-B9) nebrzdí „Ponuka je pripravená“
  const pripravena = obsah.brzdy.length === 0 && nalezy.every((n) => n.tichy) && suvislosti.length === 0
  // chýbajúce údaje, ktoré klient v PDF uvidí ako zástupný text (upozornenie na IČ DPH pri prenesení, ceny „príklad“ ani
  // ceny, ktoré sa v cenníku zmenili, medzi ne nepatria – ponuka je s nimi úplná, len ich treba overiť)
  const chybaVPdf = obsah.brzdy.some((b) => !b.ibaPriklad) || nalezy.some((n) => n.kluc !== 'icDph' && n.kluc !== 'ceny' && !n.tichy)
  const medziKonfiguratormi = suvislosti.filter((x) => !x.kluc.endsWith(':mimoRozsahu'))
  const upozornuje = [
    obsah.brzdy.some((b) => b.ibaPriklad) && 'ceny označené „príklad“',
    nalezy.some((n) => n.kluc === 'ceny') && 'ceny, ktoré sa v cenníku zmenili',
    nalezy.some((n) => n.kluc === 'icDph') && 'IČ DPH klienta pri prenesení daňovej povinnosti',
    // kolo k16 iba podlahy a pokládka; kolo k17 aj veci, zhody počtov a súvislosti zákazky – veta podľa toho, čo je
    medziKonfiguratormi.length > 0 && (medziKonfiguratormi.every((x) => x.kluc.endsWith(':bezPokladky') || x.kluc.endsWith(':bezPodlahy')) ? 'podlahy a ich pokládku' : 'súvislosti medzi konfigurátormi'),
    // kolo k25 (R5): číslo mimo rozsahu pri práci (hrúbka poteru) – ráta sa, treba ho iba overiť
    suvislosti.length > medziKonfiguratormi.length && 'čísla mimo rozsahu',
  ].filter((x): x is string => typeof x === 'string')

  useEffect(() => {
    const ciel = fokusPo.current
    if (!ciel) return
    const prvok = koren.current?.querySelector<HTMLElement>(ciel.selektor)
    if (prvok) prvok.focus()
    if (prvok || Date.now() > ciel.do) fokusPo.current = null
  })
  // po odoslaní ide focus na vetu odoslanej verzie (tlačidlo „Odoslať klientovi“ zmizne)
  useEffect(() => {
    if (fokusNaVetu.current && verzia.uzamknuta) {
      fokusNaVetu.current = false
      vetaRef.current?.focus()
    }
  }, [verzia.uzamknuta])

  /**
   * Vypnúť / Zapnúť konfigurátor v ponuke: oznam povie, čo sa stalo, a o koľko sa zmenila ponuka bez DPH (rozdiel z enginu,
   * tie isté slová ako krok 1 – kolo k24 a-B1). Oznam obchodu pri spodku okna (`ohlas` – na telefóne viditeľný aj pod
   * tabuľkou), Vrátiť = krok späť, kým je jeho krok posledný.
   */
  const zmenVPonuke = (r: RiadokObsahu, vPonuke: boolean) => {
    const pred = obchod.stav().vysledok
    const v = obchod.vykonaj(zmenaVPonuke(r.kod, vPonuke))
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.chyba })
    const rozdiel = rozdielPonuky(pred, obchod.stav().vysledok)
    // tlačidlo „Zapnúť“ zanikne – focus na Upraviť v jeho riadku zoznamu; pri vypnutí riadok zanikne – focus na riadok
    // „Vypnuté konfigurátory“, kam sa konfigurátor presunul
    fokusNa(vPonuke ? `[data-rz="obsah-ponuky"] tr[data-modul="${r.kod}"] a, [data-rz="obsah-ponuky"] tr[data-modul="${r.kod}"] button` : '[data-rz="vypnute-z-ponuky"] button')
    setHlasenie(null)
    obchod.ohlas(vPonuke ? oznamZapnutia(r.nazov, rozdiel) : oznamVypnutia(r.nazov, rozdiel))
  }

  /** Vrátiť z hlásenia = krok späť, kým je jeho krok posledný (kolo k18 R4); inak iba skryje hlásenie. */
  const vratKrok = (krok: number | null) => {
    if (krok !== null && obchod.poslednyKrok() === krok) obchod.spat()
    setHlasenie(null)
  }

  /** Čin nálezu Kontroly (kolo k23): zapnúť prenesenie daňovej povinnosti, načítať dnešné ceny – jedna zmena s Vrátiť. */
  const cinNalezu = (kluc: 'prenesenie' | 'ceny') => {
    const pred = obchod.stav().rozpocet
    let text: string
    if (kluc === 'prenesenie') {
      const v = obchod.vykonaj(zmenaPrenesenia(pred, true))
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.chyba })
      text = OZNAM_PRENESENIA
    } else {
      if (!cenyCennika) return
      const n = nacitanieCien(pred, konfiguratory.definicie, cenyCennika, () => globalThis.crypto.randomUUID(), obsah.vPonuke.map((r) => r.kod))
      text = oznamNacitaniaCien(n)
      if (n.operacie.length === 0) return setHlasenie({ druh: 'ok', text })
      const v = obchod.vykonaj(n.operacie)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.chyba })
    }
    const krok = obchod.poslednyKrok()
    // nález zmizne – focus na Vrátiť v hlásení
    fokusNa('[data-rz="hlasenie-ponuky"] button')
    setHlasenie({ druh: 'ok', text, akcia: { text: 'Vrátiť', onClick: () => vratKrok(krok) } })
  }

  const opravBrzdu = (b: Brzda) => {
    // dynamický konfigurátor: generovaný riadok → výskyt v jeho kroku (pole ceny), pôvodná položka → tabuľkový pohľad
    const skok = skokBrzdy(obchod.stav().rozpocet, b, konfiguratory)
    if (skok) {
      if (!poziadajModul(b.kod, skok.ziadost)) router.push(skok.adresa, { scroll: false })
      return
    }
    switch (b.ciel) {
      case 'upozornenie':
        // prvá položka bez ceny / množstva v poradí konfigurátora (focus do Množstva, ak chýba, inak do Nákup / MJ)
        if (!poziadajModul(b.kod, { druh: 'upozornenie', odZaciatku: true })) router.push(TRASY.modul(b.kod), { scroll: false })
        return
      case 'polozka':
        if (!b.polozkaId || !poziadajModul(b.kod, { druh: 'polozka', id: b.polozkaId, fokus: false })) router.push(TRASY.modul(b.kod), { scroll: false })
        return
      case 'splatky':
        setTextyOtvorene(true)
        setOtvoreneTexty((o) => new Set([...o, b.kod]))
        fokusNa(`[data-splatky="${b.kod}"] [data-k="pl:0"], [data-splatky="${b.kod}"] [data-rz="pridat-splatku"]`)
        return
      case 'prirazka':
        setDialog({ druh: 'prirazka', kod: b.kod })
        return
      case 'modul':
        router.push(TRASY.modul(b.kod), { scroll: false })
    }
  }

  const odosli = async () => {
    setPotvrdit(false)
    setHlasenie({ druh: 'pracuje', text: `Odosiela sa verzia ${verzia.cislo}…` })
    try {
      await obchod.cakajNaUlozenie()
    } catch {
      // chyba siete – stav ukladania ju ukáže; neodoslané zmeny by v uzamknutej verzii chýbali
    }
    if (obchod.stav().ukladanie.cakajuce > 0) {
      return setHlasenie({ druh: 'chyba', text: 'Rozpracované zmeny sa nepodarilo uložiť – verziu zatiaľ neodosielam. Skúste uloženie znova.' })
    }
    const o = await odosliVerziu(verzia.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    // správu o odoslaní ukáže (a oznámi) veta odoslanej verzie po obnovení – nie ďalší riadok stavu
    setHlasenie(null)
    fokusNaVetu.current = true
    router.refresh()
  }

  const novaVerzia = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(karta.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    fokusNa('[data-rz="odoslat-klientovi"]')
    router.refresh()
  }

  // paleta Ctrl K: činy ponuky
  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () => [
      { id: 'ponuka-pdf', tag: '€', nazov: 'Stiahnuť ponuku (PDF)', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { akcia: () => void stiahni(adresaPdf()) } },
      { id: 'ponuka-nahlad', tag: '€', nazov: 'Náhľad ponuky pre klienta', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { href: ADRESA_NAHLADU } },
    ],
    [stiahni],
  )
  usePolozkyPalety(polozkyPalety)

  return (
    <div ref={koren} data-rz="ponuka" data-verzia={verzia.cislo} data-uzamknuta={verzia.uzamknuta || undefined}>
      <HlavickaObrazovky
        nadpis="Ponuka pre klienta"
        popis={
          <span className="flex flex-wrap items-center gap-x-1">
            <RiadokHlavicky h={h} />
            {upravy && (
              <Button variant="quiet" size="tight" className="-my-2" onClick={() => setDialog({ druh: 'klient', fokus: 'nazov' })} aria-label="Upraviť údaje klienta a platnosť ponuky">
                Upraviť
              </Button>
            )}
          </span>
        }
      />

      <FirmaPonuky
        {...firma}
        zakazkaId={karta.id}
        verziaRiadku={karta.verziaRiadku}
        cisloVerzie={verzia.cislo}
        menit={upravy}
        admin={admin}
        onHlasenie={setHlasenie}
        onZmena={() => router.refresh()}
        className="mt-4"
      />

      <div role="status" data-rz="stav-verzie">
        {veta && (
          <TichyBlok ref={vetaRef} tabIndex={-1} ikona="fajka" className="mt-6">
            <p className="min-w-0 flex-[1_1_320px] font-bold">{veta}</p>
            {verzia.uzamknuta && verzia.posledna && upravy && (
              <Button variant="secondary" disabled={pracuje} onClick={() => void novaVerzia()}>
                Vytvoriť novú verziu
              </Button>
            )}
            {/* staršia verzia: odkaz na najnovšiu (kolo k22 A2) */}
            <TlacidloNovsejVerzie />
          </TichyBlok>
        )}
      </div>
      <StavUkladania bezVerzie={verzia.uzamknuta || !verzia.posledna} />
      {/* oznam s Vrátiť po čine, ktorý server odmietol (verziu medzitým odoslal iný – kolo k23 a-B6), už neplatí */}
      <div data-rz="hlasenie-ponuky">
        <RiadokStavu hlasenie={hlasenie?.akcia && !menitelna ? null : hlasenie} />
      </div>

      {inaVerzia ? (
        <p role="status" data-rz="nacitava-verziu" className="mt-6 text-sm font-medium text-ink-2">
          Načítava sa verzia {verzia.cislo}…
        </p>
      ) : prazdna ? (
        <>
          <TichyBlok data-rz="prazdna-ponuka" className="mt-6 p-6">
            <p className="text-[15px] font-bold">V ponuke zatiaľ nič nie je.</p>
            {menitelna ? (
              <>
                <p className="mt-1 text-sm font-medium text-ink-2">Položky pridáte v skladaní – tu sa z nich zostaví ponuka pre klienta.</p>
                <ButtonLink href={adresaSkladania} className="mt-4">
                  Začať skladať
                  <Icon name="sipkaVpravo" size={16} strokeWidth={2.4} />
                </ButtonLink>
              </>
            ) : (
              <p className="mt-1 text-sm font-medium text-ink-2">Položky do ponuky pridáva správca alebo rozpočtár v skladaní.</p>
            )}
          </TichyBlok>
          <Vypnute obsah={obsah} menitelna={menitelna} onZapni={(r) => zmenVPonuke(r, true)} />
        </>
      ) : (
        <div className={cx('mt-6 grid items-start gap-x-6 gap-y-5', !interne && 'xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-[auto_1fr]')}>
          <div className={cx('min-w-0', !interne && 'xl:col-start-1 xl:row-start-1')}>
            <ZoznamPonuky
              obsah={obsah}
              interne={interne}
              menitelna={menitelna}
              prepinac={
                <div className="-my-1.5 flex items-center gap-2.5">
                  <Prepinac zapnuty={interne} onPrepni={nastavInterne} oznacenie="ponuka-interne-udaje" rz="interne-udaje" className="-ml-2" />
                  <span id="ponuka-interne-udaje" className="text-[14px] font-semibold text-ink-2">
                    Zobraziť náklad a zisk (vidíte iba vy, klient nie)
                  </span>
                </div>
              }
              onVypni={(r) => zmenVPonuke(r, false)}
              onPrirazka={(r) => setDialog({ druh: 'prirazka', kod: r.kod })}
              onDph={() => setDialog({ druh: 'dph' })}
              onPdf={(href) => void stiahni(href)}
              firma={firmaPonuky}
            />
            <Vypnute obsah={obsah} menitelna={menitelna} onZapni={(r) => zmenVPonuke(r, true)} />
          </div>

          <div className={cx('grid min-w-0 items-start gap-5', interne ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:grid-cols-1')}>
            {smieOdoslatVerziu && (
              <KontrolaPonuky
                brzdy={obsah.brzdy}
                hlavicka={nalezy}
                suvislosti={suvislosti}
                upravy={upravy}
                admin={admin}
                firmaId={firma.firmaId}
                onBrzda={opravBrzdu}
                onKlient={(pole) => setDialog({ druh: 'klient', fokus: pole })}
                onCin={cinNalezu}
                druhy={druhy}
                onDruh={pridajDoDruhu}
              />
            )}
            <section aria-labelledby="odoslanie-ponuky" data-rz="ciny-ponuky" className="rounded-card border border-line border-t-[3px] border-t-accent bg-card px-5 pb-4 pt-4">
              <h2 id="odoslanie-ponuky" className={NADPIS_CASTI}>
                Odoslanie
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-ink-2">Klient dostane PDF bez nákladu, prirážky a zisku.</p>
              <div className="mt-3 rounded-xl bg-pas px-3.5 py-2.5 text-[13px] ramik" data-rz="dodavatel-odoslania">
                <p className="stitok-stlpca text-ink-2">Dodávateľ ponuky</p>
                <p className="mt-0.5 font-extrabold text-ink [overflow-wrap:anywhere]">{firmaPonuky.nazov}</p>
              </div>
              <div className="mt-4 grid gap-2">
                <OdkazStiahnutia href={adresaPdf()} className={buttonClass({ variant: 'primary', className: 'w-full' })}>
                  <Icon name="sipkaDole" size={18} strokeWidth={2.2} />
                  Stiahnuť ponuku (PDF)
                </OdkazStiahnutia>
                {smieOdoslat && (
                  <Button ref={odoslat} variant="secondary" data-rz="odoslat-klientovi" disabled={pracuje} onClick={() => setPotvrdit(true)} className="w-full">
                    Odoslať klientovi
                  </Button>
                )}
              </div>
              {potvrdit && (
                // Zrušiť aj Esc vrátia focus na „Odoslať klientovi“
                <Potvrdenie
                  otazka={`Odoslať verziu ${verzia.cislo} za dodávateľa „${firmaPonuky.nazov}“ a uzamknúť ju?`}
                  popis={`PDF klientovi pošlete sami. Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii).${
                    pripravena
                      ? ''
                      : chybaVPdf
                        ? ' Kontrola pred odoslaním ešte niečo našla – klient v PDF uvidí chýbajúce údaje.'
                        : ` Kontrola pred odoslaním upozorňuje na ${upozornuje.join(' a na ')}.`
                  }`}
                  onZrus={() => setPotvrdit(false)}
                  navrat={() => odoslat.current}
                  rz="potvrdenie-odoslania"
                  className="mt-3"
                >
                  <Button autoFocus onClick={() => void odosli()}>
                    Odoslať a uzamknúť
                  </Button>
                  <Button variant="quiet" onClick={() => setPotvrdit(false)}>
                    Zrušiť
                  </Button>
                </Potvrdenie>
              )}
              <div className="mt-3 grid border-t border-line-2 pt-1.5">
                <Link href={ADRESA_NAHLADU} className={TICHY_CIN}>
                  Náhľad pre klienta
                  <Icon name="sipkaVpravo" size={16} className="text-ink-2" />
                </Link>
                <Link href={TRASY.harmonogram} className={TICHY_CIN} data-rz="otvorit-harmonogram">
                  Harmonogram prác
                  <Icon name="kalendar" size={16} className="text-ink-2" />
                </Link>
                {upravy && (
                  <OdkazStiahnutia href={ADRESA_XLSX} className={TICHY_CIN} aria-label="Excel – interný rozpočet s nákupom a prirážkami">
                    <span>
                      Excel <span className="font-medium text-ink-2">· interný rozpočet</span>
                    </span>
                    <Icon name="sipkaDole" size={16} className="text-ink-2" />
                  </OdkazStiahnutia>
                )}
              </div>
            </section>
          </div>

          <div className={cx('min-w-0', !interne && 'xl:col-start-1 xl:row-start-2')}>
            <TextyPonuky
              texty={texty}
              konfiguratory={obsah.vPonuke}
              admin={admin}
              firmaId={firma.firmaId}
              otvorene={textyOtvorene}
              onPrepni={setTextyOtvorene}
              otvoreneKonfiguratory={otvoreneTexty}
              onPrepniKonfigurator={(kod, o) =>
                setOtvoreneTexty((s) => {
                  const n = new Set(s)
                  if (o) n.add(kod)
                  else n.delete(kod)
                  return n
                })
              }
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <ButtonLink href={adresaSkladania} variant="quiet" size="tight" data-rz="spat-na-skladanie">
                <Icon name="spat" size={16} strokeWidth={2.2} />
                Späť na skladanie
              </ButtonLink>
              <ButtonLink href={TRASY.harmonogram} variant="secondary" size="md" data-rz="dalej-harmonogram">
                Ďalej: Harmonogram prác
                <Icon name="sipkaVpravo" size={16} strokeWidth={2.2} />
              </ButtonLink>
            </div>
          </div>
        </div>
      )}

      {vydane.length > 0 && (
        <section aria-labelledby="vydane-ponuky" data-rz="vydane-ponuky" className="mt-8">
          <h2 id="vydane-ponuky" className={NADPIS_CASTI}>
            Vydané ponuky
          </h2>
          <VydanePonuky ponuky={vydane} className="mt-3" />
        </section>
      )}

      {dialog?.druh === 'klient' && (
        <DialogKlienta
          karta={karta}
          admin={admin}
          firmy={firma.firmy}
          fokus={dialog.fokus}
          hlavicka={h}
          verzia={{ cislo: verzia.cislo, uzamknuta: verzia.uzamknuta, zoSnimky }}
          onHotovo={(sprava) => {
            setDialog(null)
            if (sprava) {
              setHlasenie({ druh: 'ok', text: verzia.uzamknuta ? `${sprava} Odoslaná verzia ${verzia.cislo} ostáva bez zmeny.` : sprava })
              router.refresh()
            }
          }}
        />
      )}
      {dialog?.druh === 'dph' && <DialogDph onZavri={() => setDialog(null)} />}
      {dialog?.druh === 'prirazka' && <DialogPrirazky kod={dialog.kod} onZavri={() => setDialog(null)} />}
      {/* Ponuka nemá spodnú lištu – stav ukladania a hláška obchodu pri spodku okna (kolo k23 a-A2, a-A3) */}
      <PasUkladaniaSamostatny className="mt-6" />
      {castiAgenta}
    </div>
  )
}
