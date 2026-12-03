'use client'

import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAgentAkJe, useAgentDlazdic, type ObsluhaDlazdic } from '@/components/agent/AgentKontext'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import { Stranka } from '@/components/ram/Stranka'
import { cx } from '@/components/ui/cx'
import { ButtonLink } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'
import type { DefiniciaKonfiguratora, Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { dlazdicaKonfigu, jeZapnuta, jeZlozita, konfigModulu, najdiVyskyt } from '@/lib/konfigurator/dynamicky/akcie'
import { vPodobe } from '@/lib/konfigurator/dynamicky/podoba'
import { dlazdicePrikazu as zoznamDlazdicPrikazu, predvoleneVolbyVyskytu, zapniDlazdice } from '@/lib/konfigurator/dynamicky/prace'
import { nicNiePridane } from '@/lib/kalkulacia/konfigurator'
import { detailyViditelne, jeVec, krokDlazdice, pasMiestnosti, ponukaDlazdicu, prazdnyKrokMaterialu, ukazanieZmeny, viditelneKroky, zoznamRozpoctu } from '@/lib/konfigurator/dynamicky/pohlad'
import { zZo } from '@/lib/konfigurator/skladanie'
import { cielPolozky, type ZiadostKonfiguratora } from '@/lib/konfigurator/skoky'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { TRIEDA_NADPISU } from '../Skladanie'
import { StavUkladania, TichyStavUkladania } from '../StavUkladania'
import { UpozorneniePrirazky } from '../UpozorneniePrirazky'
import { DlazdicaPrace, selDlazdice } from './DlazdicaPrace'
import { selBloku } from './EditorKarty'
import { KartyVolieb } from './KartyVolieb'
import { DynamickyProvider, useDynamicky, type DataDynamicka, type SlotUlozenia } from './KontextDynamicky'
import { KrokyKonfiguratora } from './KrokyKonfiguratora'
import { MriezkaVeci, viditelnyPrvok } from './MriezkaVeci'
import { Odporucania } from './Odporucania'
import { PasBezKusov, PasBezMiestnosti } from './PasBezMiestnosti'
import { PasDoplnenia } from './PasDoplnenia'
import { PasMiestnosti } from './PasMiestnosti'
import { PasNovejMiestnosti } from './PasNovejMiestnosti'
import { PasPlochInde } from './PasPlochInde'
import { PasPrepojenia } from './PasPrepojenia'
import { PasPrac } from './PasPrac'
import { PasZvycajnych } from './PasZvycajnych'
import { PoleVykonu } from './PoleVykonu'
import { RozpocetNazivo } from './RozpocetNazivo'
import { RychleStarty } from './RychleStarty'
import { SpodnaListaDynamicka } from './SpodnaListaDynamicka'
import { SuhrnRiadkov } from './SuhrnRiadkov'
import { VlastnaPraca, type ZiadostVlastnej } from './VlastnaPraca'

/** Od tejto šírky okna je rozpočet naživo pravý stĺpec (bočný panel 272 px + ≥ 1 008 px obsahu), inak dialóg. */
const SIROKE_OKNO = '(min-width: 80rem)'

/** Mriežka dlaždíc (predloha `.mriezka`): stĺpce aspoň 264 px, na mobile jeden. */
const MRIEZKA = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,264px),1fr))] items-start gap-3'

/**
 * Krok 3 Skladanie – **dynamický konfigurátor** (docs/KONFIGURATOR-DYNAMICKY.md §6, schválená ukážka
 * `docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`): modul s definíciou má vždy toto ovládanie, aj
 * s pôvodnými položkami (rozhodnutie 3). Prvý riadok rámu a nadpis, pás miestností, rýchle štarty (kým nič nie je
 * vybrané), pás krokov s ⋯, otázka kroku, odporúčania, mriežka dlaždíc, detaily kroku a vlastná práca; vpravo
 * rozpočet naživo (od 1 280 px, inak dialóg zo spodnej lišty – miesto mu dočasne zaberie panel Agent); spodná lišta.
 * Skoky zvonka (výskyt, bez ceny, pôvodná položka) vybaví obsluha žiadostí konfigurátora.
 */
export function SkladanieDynamicke({ data, definicia, ulozitDoSpravy }: { data: DataDynamicka; definicia: DefiniciaKonfiguratora; ulozitDoSpravy?: SlotUlozenia }) {
  return (
    <DynamickyProvider data={data} definicia={definicia} ulozitDoSpravy={ulozitDoSpravy}>
      <Obrazovka />
    </DynamickyProvider>
  )
}

function Obrazovka() {
  const obchod = useObchod()
  const { kod, katalog, index, prejdi, obsluhaZiadostiRef, skocNaPolozku, pridajPolozku, korenRef, dalsiaBezMnozstva } = useKonfigurator()
  const { definicia, definicie, konfig, interne, upravy, otvor, gen, modul, vm, akcia, zmen, data, prace, material } = useDynamicky()

  // práce pre panel Agent (kolo k11): „pridaj <práca>“ zapne dlaždicu ako klik (jedna dávka) a ukáže ju v jej kroku;
  // tou istou cestou ide „Pridať prácu“ z kontroly súvislostí (kolo k12); v 02 iba skupiny, ktorých práca je (k13)
  // zoznam pre panel Agent sa ráta s odloženými voľbami (kolo k15, výkon mriežky): písanie do bunky prekreslí obrazovku
  // hneď, zoznam a prihlásenie do panela (jeho prekreslenie) prídu v ďalšom, prerušiteľnom vykreslení – zapnutie
  // dlaždice príkazom aj tak číta uložený stav z obchodu
  const konfigAgenta = useDeferredValue(konfig)
  const dlazdicePrikazu = useMemo(
    // práce zdrojov z kontextu (jedno generovanie pre obrazovku aj pravidlo „pridaj <práca>“)
    // miestnosti zákazky: koľko kusov dá návrh veci (príklad „pridaj 4 radiátory“ pod poľom agenta); stav zdroja plôch:
    // kde má karta z plôch práce voľnú plochu (príklad „pridaj dlažbu do miestnosti …“ iba tam – kolo k21 C2)
    () => zoznamDlazdicPrikazu(definicia, konfigAgenta, prace, akcia.miestnosti, akcia),
    [definicia, konfigAgenta, prace, akcia],
  )
  // podoba definície obrazovky (kolo k24 b-B3 – prázdny konfigurátor na najnovšej): pravidlá agenta menia voľby v nej
  const podoba = konfig.definiciaId
  const obsluhaDlazdic = useMemo<ObsluhaDlazdic>(
    () => ({
      kod,
      dlazdice: dlazdicePrikazu,
      krok: definicia.kroky[index]?.nazov ?? null,
      zapni: (ids) => {
        const ulozeny = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
        if (!ulozeny) return null
        const z = zapniDlazdice(akcia, vPodobe(konfigModulu(ulozeny, podoba), podoba), ids)
        if (z.zapnute.length === 0) return { zapnute: [], ponechane: [] }
        if (!zmen(z.konfig)) return null
        const zapnute = z.zapnute.flatMap((id) => dlazdicePrikazu.find((d) => d.id === id) ?? [])
        const ponechane = z.zapnute.flatMap((id, i) => {
          const volby = predvoleneVolbyVyskytu(definicia, z.konfig, id, z.vyskyty[i] as string)
          if (volby.length === 0) return []
          return z.zapnute.length === 1 ? volby : [`${zapnute[i]?.nazov ?? id} – ${volby.join(', ')}`]
        })
        // posledná pridaná práca: jej krok a rozbalený výskyt (ako po kliku na zloženú dlaždicu)
        const posledna = z.zapnute.at(-1) as string
        const i = definicia.kroky.findIndex((k) => k.id === krokDlazdice(definicia, z.konfig, posledna))
        if (i >= 0 && i !== index) prejdi({ index: i }, { bezFokusu: true })
        const dl = dlazdicaKonfigu(definicia, z.konfig, posledna)?.dlazdica
        if (dl && jeZlozita(dl)) otvor(z.vyskyty.at(-1) ?? null)
        return { zapnute, ponechane }
      },
      // kontrola súvislostí (kolo k12): „Pridať prácu“ – nasucho nad touto definíciou
      definicia,
      definiciaId: podoba,
      // „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“ (kolo k14 B3): zmena volieb ako klik, výskyt v jeho kroku
      uprav: (zmena) => {
        const ulozeny = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
        if (!ulozeny) return 'chyba'
        const z = zmena(akcia, vPodobe(konfigModulu(ulozeny, podoba), podoba))
        if (!z) return 'nic'
        if (!zmen(z.konfig)) return 'chyba'
        const u = z.ukaz
        if (u) {
          // vec v mriežke (04): krok s mriežkou, editor stĺpca (nie pri `rozbalit: false` – „vyplň zvyčajné počty“) a
          // mriežka do pohľadu; mimo mriežky ako doteraz (`ZmenaPrikazu.ukaz` – panel agenta)
          const c = ukazanieZmeny(definicia, z.konfig, u)
          if (c.krok >= 0 && c.krok !== index) prejdi({ index: c.krok }, { bezFokusu: true })
          if (c.otvorit !== undefined) otvor(c.otvorit)
          if (c.mriezka) requestAnimationFrame(() => (korenRef.current ?? document).querySelector<HTMLElement>('[data-rz="mriezka"]')?.scrollIntoView({ block: 'nearest' }))
          // karty volieb (05): blok výskytu – otvorený tým istým `otvor` ako klik na kartu – do pohľadu
          const blok = c.blok
          if (blok) requestAnimationFrame(() => (korenRef.current ?? document).querySelector<HTMLElement>(selBloku(blok))?.scrollIntoView({ block: 'nearest' }))
        }
        return 'ulozene'
      },
      // fráza rýchleho štartu povie to isté, čo karta (čo nepridá pre chýbajúce označenie miestnosti – kolo k18 R3)
      sablony: data.konfigurator.sablonaMiestnosti,
    }),
    [kod, dlazdicePrikazu, obchod, akcia, podoba, data.konfigurator.sablonaMiestnosti, zmen, definicia, index, prejdi, otvor, korenRef],
  )
  useAgentDlazdic(obsluhaDlazdic)

  // materiál z prác: vstup na krok, ktorý sa nekreslí (Ďalej z 01 na prvý krok 02 bez prác, stará adresa), presmeruje
  // na najbližší viditeľný krok – iba pri vstupe; krok, ktorý sa vyprázdni počas práce, ostáva otvorený
  const vstup = useRef(true)
  useEffect(() => {
    if (!vstup.current) return
    vstup.current = false
    if (prace === null) return
    const prirodzene = viditelneKroky(definicia, konfig, upravy, -1, prace)
    if (prirodzene.length === 0 || prirodzene.includes(index)) return
    prejdi({ index: prirodzene.find((i) => i > index) ?? (prirodzene.at(-1) as number) }, { nahradit: true, bezFokusu: true })
  }, [prace, definicia, konfig, upravy, index, prejdi])
  // panel agenta pri pravom okraji zaberie miesto rozpočtu naživo
  const asistentOtvoreny = useAgentAkJe()?.otvoreny ?? false
  const [dialog, setDialog] = useState(false)
  // žiadosť o formulár vlastnej položky s názvom (kolo k23 a-B8) – `n` odlíši opakovaný ťuk
  const [vlastna, setVlastna] = useState<ZiadostVlastnej | null>(null)
  const krok = (definicia.kroky[index] ?? definicia.kroky[0]) as Krok

  // dialóg rozpočtu sa zavrie, keď sa okno rozšíri na pravý stĺpec
  useEffect(() => {
    if (!dialog || asistentOtvoreny) return
    const mq = window.matchMedia(SIROKE_OKNO)
    const zmena = () => {
      if (mq.matches) setDialog(false)
    }
    zmena()
    mq.addEventListener('change', zmena)
    return () => mq.removeEventListener('change', zmena)
  }, [dialog, asistentOtvoreny])

  /** Skok na výskyt: krok, rozbalenie, posun a focus (do poľa ceny výskytu alebo súčasti). */
  const skocNaVyskyt = (vyskyt: string, sucast: string | null, pole: boolean): boolean => {
    const n = najdiVyskyt(konfig, vyskyt)
    if (!n) return false
    const krokId = krokDlazdice(definicia, konfig, n.dlazdica)
    const i = definicia.kroky.findIndex((k) => k.id === krokId)
    flushSync(() => setDialog(false))
    if (i >= 0 && i !== index) prejdi({ index: i }, { bezFokusu: true })
    const dl = dlazdicaKonfigu(definicia, konfig, n.dlazdica)?.dlazdica
    if (dl && jeZlozita(dl)) flushSync(() => otvor(vyskyt))
    requestAnimationFrame(() => {
      const koren = korenRef.current ?? document
      const esc = CSS.escape(vyskyt)
      const ciel =
        (pole && sucast ? koren.querySelector<HTMLElement>(`[data-k="cena:${esc}:${CSS.escape(sucast)}"]`) : null) ??
        (pole ? koren.querySelector<HTMLElement>(`[data-k="cena:${esc}"]`) : null) ??
        koren.querySelector<HTMLElement>(`[data-rz="vyskyt"][data-vyskyt="${esc}"] [data-rz="riadok-vyskytu"]`) ??
        // stĺpec mriežky (04): hlavička stĺpca v tabuľke alebo tlačidlo veci nad kartami – to, ktoré je vidieť
        viditelnyPrvok(`[data-rz="hlavicka-stlpca"][data-vyskyt="${esc}"], [data-rz="vec-karty"][data-vyskyt="${esc}"]`) ??
        koren.querySelector<HTMLElement>(selDlazdice(n.dlazdica))
      if (!ciel) return
      ciel.scrollIntoView({ block: 'center' })
      ciel.focus({ preventScroll: true })
    })
    return true
  }

  const povodnaVTabulke = (id: string, fokus = true) => {
    flushSync(() => setDialog(false))
    prejdi({ pohlad: 'tabulka' })
    skocNaPolozku(id, { fokus })
  }

  /** „N bez ceny – doplňte“: prvý riadok bez ceny (generovaný → pole ceny výskytu, pôvodný → tabuľka). */
  const dalsiaBezCeny = () => {
    const z = zoznamRozpoctu(definicia, gen, modul.polozky, vm)
    const c = z.prvaBezCeny
    if (!c) return false
    if (c.druh === 'vyskyt') return skocNaVyskyt(c.vyskyt, c.sucast, true)
    povodnaVTabulke(c.id)
    return true
  }

  /**
   * „N bez množstva“ (kolo k19 B3): prvá položka bez množstva – generovaná → riadok výskytu, pôvodná → tabuľkový
   * pohľad s focusom do Množstva (ďalší ťuk ďalšia, ako stará lišta).
   */
  const dalsiaBezMnozstvaD = () => {
    const c = zoznamRozpoctu(definicia, gen, modul.polozky, vm).prvaBezMnozstva
    if (!c) return
    if (c.druh === 'vyskyt') {
      skocNaVyskyt(c.vyskyt, null, false)
      return
    }
    flushSync(() => setDialog(false))
    prejdi({ pohlad: 'tabulka' })
    dalsiaBezMnozstva()
  }

  // obsluha žiadostí zvonka (Ponuka, paleta, asistent, tabuľka „Upraviť v konfigurátore“) – aktuálne voľby v uzávere
  useLayoutEffect(() => {
    obsluhaZiadostiRef.current = (z: ZiadostKonfiguratora) => {
      switch (z.druh) {
        case 'vyskyt':
          return skocNaVyskyt(z.vyskyt, null, z.pole === 'cena')
        case 'bezCeny':
        case 'upozornenie':
          dalsiaBezCeny()
          return true
        case 'polozka': {
          const c = cielPolozky(obchod.stav().rozpocet, kod, z.id, { definicie, pole: z.fokus ? 'cena' : undefined })
          if (c?.druh === 'vyskyt') return skocNaVyskyt(c.vyskyt, c.sucast, z.fokus)
          if (c?.druh === 'tabulka') povodnaVTabulke(z.id, z.fokus)
          return true
        }
        case 'pridat':
          prejdi({ pohlad: 'tabulka' })
          pridajPolozku(z.sekciaId)
          return true
        case 'zostava':
          return true
        case 'vlastna': {
          // „Pridať položku“ zo súvislosti (kolo k23 a-B8, balík B2): krok a v ňom formulár vlastnej položky s názvom
          const i = definicia.kroky.findIndex((k) => k.id === z.krok)
          if (i < 0) return false
          flushSync(() => setDialog(false))
          if (i !== index) prejdi({ index: i }, { bezFokusu: true })
          setVlastna((x) => ({ krok: z.krok, nazov: z.nazov, n: (x?.n ?? 0) + 1 }))
          return true
        }
      }
    }
    return () => {
      obsluhaZiadostiRef.current = null
    }
  })

  const siroke = !asistentOtvoreny
  // pás miestností iba pri definícii, ktorá z miestností počíta – plochy (01) alebo kusy po miestnostiach (03, bez
  // plôch: štítky s oknom); 02 počíta z prác 01 – pás prác
  const pas = useMemo(() => pasMiestnosti(definicia), [definicia])
  return (
    <div className="flex min-w-0 flex-1" data-rz="skladanie-dynamicke">
      <div className="flex min-w-0 flex-1 flex-col">
        <Stranka>
          <HlavickaRamu akcie={<TichyStavUkladania className="hidden text-[13px] text-ink-3 md:block" />}>
            <div className="flex min-w-0 items-center gap-3.5">
              <IkonaKonfiguratora cislo={katalog.cislo} velkost="lg" />
              <h1 tabIndex={-1} className={TRIEDA_NADPISU} data-rz="nadpis-konfiguratora">
                {katalog.nazov}
              </h1>
            </div>
          </HlavickaRamu>
          <StavUkladania bezTichehoStavu />
          {interne && <UpozorneniePrirazky />}
          <div className="mt-5 flex flex-col gap-[18px]">
            {pas.ukaz && <PasMiestnosti plochy={pas.plochy} okna={pas.okna} />}
            {/* miestnosť pridaná neskôr, ktorá nie je v žiadnej práci, kým iná práca má celý byt (kolo k19 A5) */}
            <PasNovejMiestnosti />
            {/* práce bez miestností (skript alebo štart v zákazke bez miestností), kým zákazka miestnosti má (kolo k20 A3) */}
            <PasBezMiestnosti />
            {/* práce na kusy s 0 ks po takom skripte, kým má dlaždica návrh („podľa okien: 3“ – kolo k20, fáza C) */}
            <PasBezKusov />
            {/* karty iného konfigurátora z plôch prác tohto, ktoré plochy stratili (kolo k23 a-B10) */}
            <PasPlochInde />
            {material && <PasPrac />}
            {/* kým nie je nič pridané – prázdny stĺpec mriežky (04) nie je nič pridané (`nicNiePridane` jadra) */}
            {upravy && nicNiePridane(definicia, konfig) && <RychleStarty />}
            <section aria-label="Kroky konfigurátora" className="flex scroll-mt-3 flex-col gap-4">
              <KrokyKonfiguratora />
              <ObsahKroku krok={krok} vlastna={vlastna} onVlastna={() => setVlastna(null)} />
            </section>
          </div>
        </Stranka>
        <SpodnaListaDynamicka onRozpocet={() => setDialog(true)} rozpocetVzdy={!siroke} onBezCeny={dalsiaBezCeny} onBezMnozstva={dalsiaBezMnozstvaD} />
      </div>
      {siroke ? (
        <aside aria-label="Rozpočet naživo" className="sticky top-0 hidden h-dvh w-[360px] shrink-0 flex-col border-l border-line bg-card xl:flex" data-rz="rozpocet-stlpec">
          <RozpocetNazivo onDoplnCeny={dalsiaBezCeny} onDoplnMnozstvo={dalsiaBezMnozstvaD} onPovodnaVTabulke={povodnaVTabulke} />
        </aside>
      ) : (
        // otvorený panel Agent (460 px + 12 px od okraja) na širokom okne obsah neprekrýva – namiesto stĺpca rozpočtu
        // ostane prázdne miesto v šírke panela; užšie okno má panel ako zásuvku nad obsahom
        <div aria-hidden className="hidden w-[472px] shrink-0 xl:block" data-rz="miesto-agenta" />
      )}
      <Dialog otvoreny={dialog} onZavri={() => setDialog(false)} nadpis="Rozpočet naživo" vzhlad="harok" rz="dialog-rozpoctu">
        <RozpocetNazivo vDialogu onDoplnCeny={dalsiaBezCeny} onDoplnMnozstvo={dalsiaBezMnozstvaD} onPovodnaVTabulke={povodnaVTabulke} />
      </Dialog>
    </div>
  )
}

/**
 * Krok: „Krok 1 zo 7“ (poradie medzi viditeľnými krokmi), otázka (focus po Ďalej / Späť), odporúčania, mriežka dlaždíc
 * s vlastnou prácou, detaily. Materiál z prác (02): skupina sa ponúkne, iba keď jej práca v zákazke je; vlastný
 * materiál skupiny je v skupine; krok bez prác má vetu a „Upraviť práce“.
 */
function ObsahKroku({ krok, vlastna, onVlastna }: { krok: Krok; vlastna: ZiadostVlastnej | null; onVlastna: () => void }) {
  const { definicia, konfig, upravy, prace, viditelne } = useDynamicky()
  const { index } = useKonfigurator()
  const n = viditelne.length
  const poradie = Math.max(0, viditelne.indexOf(index))
  const vlastne = useMemo(() => konfig.vlastneDlazdice.filter((v) => v.krok === krok.id && v.skupina === undefined), [konfig.vlastneDlazdice, krok.id])
  // krok s mriežkou (04): veci sú stĺpce mriežky miestnosti × veci, ostatné dlaždice kroku sú pod ňou ako dlaždice
  const mriezka = krok.zobrazenie === 'mriezka'
  const veciMriezky = mriezka ? krok.dlazdice.filter((d) => jeVec(d) && ponukaDlazdicu(konfig, d, upravy, prace) && (upravy || jeZapnuta(konfig, d.id))) : []
  // dlaždica s kartami volieb (05): karty a bloky výskytov nad mriežkou dlaždíc – Čitateľ ich vidí, iba keď je zapnutá
  const karty = krok.dlazdice.filter((d) => d.kartyVolieb !== undefined && ponukaDlazdicu(konfig, d, upravy, prace))
  // skrytá dlaždica (Správa) sa neponúka – zákazka, ktorá ju má zapnutú, ju vidí ďalej; Čitateľ vidí iba zapnuté
  const hlavne = krok.dlazdice.filter((d) => ponukaDlazdicu(konfig, d, upravy, prace) && !(mriezka && jeVec(d)) && d.kartyVolieb === undefined)
  const vlastnePrace = vlastne.filter((v) => upravy || jeZapnuta(konfig, v.id))
  const detaily = krok.detaily && detailyViditelne({ definicia, konfig }, krok) ? krok.detaily.dlazdice.filter((d) => ponukaDlazdicu(konfig, d, upravy, prace)) : []
  const dlazdiceKroku = hlavne.length + vlastnePrace.length > 0 || (upravy && krok.vlastnaPraca)
  const prazdny = hlavne.length + vlastnePrace.length + detaily.length + veciMriezky.length + karty.length === 0
  const bezPrac = prazdny && prace !== null && upravy && krok.dlazdice.some((d) => d.mnozstvo.druh === 'zPrace') ? prazdnyKrokMaterialu(definicia) : null
  return (
    <div className="flex flex-col gap-3.5" data-rz="krok" data-krok={krok.id}>
      <div>
        <p className="text-[12.5px] font-bold text-ink-2">
          Krok {poradie + 1} {zZo(n)} {n}
        </p>
        <h2 tabIndex={-1} data-rz="nadpis-kroku" className={cx(NADPIS_CASTI, 'mt-0.5 outline-none')}>
          {krok.otazka}
        </h2>
      </div>
      <Odporucania krok={krok} />
      <PasDoplnenia />
      <PasPrepojenia krok={krok} />
      <PoleVykonu krok={krok} />
      {bezPrac ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-ramik bg-pas px-[18px] py-4 text-ink-2" data-rz="prazdny-krok">
          <p>{bezPrac.text}</p>
          <ButtonLink href={bezPrac.upravit} variant="secondary" size="sm" data-rz="upravit-prace">
            <Icon name="ceruzka" size={16} />
            Upraviť práce
          </ButtonLink>
        </div>
      ) : prazdny && !upravy ? (
        <p className="rounded-card bg-card px-[18px] py-4 text-ink-2 ramik" data-rz="prazdny-krok">
          V tomto kroku nie je nič vybrané.
        </p>
      ) : (
        <>
          {mriezka && <PasZvycajnych krok={krok} />}
          {mriezka && <MriezkaVeci krok={krok} />}
          {karty.map((d) => (
            <KartyVolieb key={d.id} dl={d} nadpis={karty.length > 1} />
          ))}
          {(!mriezka || dlazdiceKroku) && !(karty.length > 0 && !dlazdiceKroku) && (
            <div className={MRIEZKA} data-rz="mriezka-dlazdic">
              {hlavne.map((d) => (
                <DlazdicaPrace key={d.id} dl={d} vlastna={null} />
              ))}
              {vlastnePrace.map((v) => {
                const d = dlazdicaKonfigu(definicia, konfig, v.id)
                return d ? <DlazdicaPrace key={v.id} dl={d.dlazdica} vlastna={v} /> : null
              })}
              {upravy && krok.vlastnaPraca && <VlastnaPraca krok={krok.id} otvorit={vlastna?.krok === krok.id ? vlastna : null} onOtvorena={onVlastna} />}
            </div>
          )}
        </>
      )}
      {krok.suhrnRiadkov && <SuhrnRiadkov krok={krok} />}
      {detaily.length > 0 && krok.detaily && (
        <section aria-labelledby={`detaily-${krok.id}`} className="mt-1.5 flex flex-col gap-2.5" data-rz="detaily-kroku">
          <h3 id={`detaily-${krok.id}`} className="flex items-center gap-2.5 stitok-stlpca text-ink-2 after:h-px after:flex-1 after:bg-line after:content-['']">
            {krok.detaily.nazov}
          </h3>
          <div className={MRIEZKA}>
            {detaily.map((d) => (
              <DlazdicaPrace key={d.id} dl={d} vlastna={null} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
