'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { rovnakeMinimum, type MinimalnaPrirazka } from '@/lib/kalkulacia'
import type { KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { ChybaZosuladenia, doplnZavisle } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { polozkyModulovVPalete, type PolozkaModuluVPalete } from '@/lib/konfigurator/modul'
import { dlazdiceVPalete, type PolozkaPalety } from '@/lib/paleta'
import { plytkoRovnake, vytvorObchod, type PociatocnyStav } from '@/lib/store'
import { ObchodProvider, useRozpocet, useVysledok } from '@/lib/store/react'
import { ulozit } from '@/lib/store/transport'
import { KonfiguratoryZakazkyProvider, useKonfiguratoryZakazky } from './KonfiguratoryZakazky'
import { usePolozkyPalety } from './PaletaProvider'
import { useNastavSumyShellu, useUdajeShellu } from './ShellProvider'
import { cisloNaDveMiesta } from '@/lib/moduly'

/**
 * Obchod rozpočtu pre celú skupinu (rozpocet): jeden stav pre bočný panel (sumy konfigurátorov a Zákazka spolu),
 * krok 1, konfigurátory, Výmery aj Ponuku. Dáta prídu zo servera (`nacitajAktivnyRozpocet`), zmeny idú cez `ulozit`
 * (lib/store/transport.ts).
 *
 * - iná zákazka alebo verzia zo servera → nový obchod (história a front sa neprenášajú), obrazovka pod ním sa však znova
 *   nepripája (Prehľad zákaziek si pri aktivovaní, archivácii či novej verzii drží otvorené panely a hlášky);
 * - iný režim úprav tej istej verzie → `nahradStav` (inak sa neuložené zmeny nezahadzujú);
 * - živé súčty zákazky → mini súčty v lište (`useNastavSumyShellu`), pretočia sa po každej zmene;
 * - položky všetkých modulov v palete Ctrl K (od 2 znakov), výber otvorí modul a skočí na riadok (R52) – generovaný
 *   riadok dynamického konfigurátora na jeho výskyt; pred nimi dlaždice dynamických konfigurátorov (otvoria krok);
 * - definície dynamických konfigurátorov zákazky (`konfiguratory`) pre skoky a paletu (`useKonfiguratoryZakazky`);
 * - minimálna prirážka z Nastavení a Správy (spoločná aj konfigurátorov) ide do enginu obchodu (upozornenie „prirážka
 *   pod minimom“); keď ju admin zmení, vznikne nový obchod s novou hodnotou (ako pri inej verzii) – porovnáva sa
 *   hodnota, nie objekt (každé obnovenie stránky pošle nový objekt);
 * - platiteľ DPH firmy zákazky (kolo k10; rozpracovaná verzia zo živej firmy, odoslaná zo snímky) ide do enginu
 *   obchodu; zmena (iná firma zákazky, prepínač v Správe) prepočíta súčty v tom istom obchode – história Vrátiť ostane;
 * - doplnenie dávok (`nastavDoplnenieDavky`): zmena zapnutia alebo volieb zdrojového konfigurátora z ľubovoľnej
 *   obrazovky (krok 1, Ponuka, pravidlá agenta) pripojí zosúladenie závislých konfigurátorov s definíciami rámu
 *   (`doplnZavisle`, docs/KONFIGURATOR-MATERIAL.md §4.2); keď sa zosúladiť nedá, dávka ide bez neho (strážca → konflikt).
 */
export function ObchodRozpoctu({
  pociatocny,
  minimalnaPrirazka = null,
  platitelDph = true,
  konfiguratory = null,
  children,
}: {
  pociatocny: PociatocnyStav | null
  minimalnaPrirazka?: MinimalnaPrirazka
  /** firma zákazky je platiteľ DPH (`AktivnyRozpocet.platitelDph`) */
  platitelDph?: boolean
  /** definície dynamických konfigurátorov zákazky (`AktivnyRozpocet.definicie` a `aktivneDefinicie`) */
  konfiguratory?: KonfiguratoryZakazky | null
  children: ReactNode
}) {
  if (!pociatocny) return children
  return (
    <KonfiguratoryZakazkyProvider hodnota={konfiguratory}>
      <Obchod pociatocny={pociatocny} minimalnaPrirazka={minimalnaPrirazka} platitelDph={platitelDph}>
        {children}
      </Obchod>
    </KonfiguratoryZakazkyProvider>
  )
}

type DrzanyObchod = { verziaRozpoctuId: string; minimalnaPrirazka: MinimalnaPrirazka; obchod: ReturnType<typeof vytvorObchod> }

function novyObchod(pociatocny: PociatocnyStav, minimalnaPrirazka: MinimalnaPrirazka, platitelDph: boolean): DrzanyObchod {
  return { verziaRozpoctuId: pociatocny.verziaRozpoctuId, minimalnaPrirazka, obchod: vytvorObchod(pociatocny, { ulozit, minimalnaPrirazka, platitelDph }) }
}

function Obchod({
  pociatocny,
  minimalnaPrirazka,
  platitelDph,
  children,
}: {
  pociatocny: PociatocnyStav
  minimalnaPrirazka: MinimalnaPrirazka
  platitelDph: boolean
  children: ReactNode
}) {
  const [drzany, setDrzany] = useState<DrzanyObchod>(() => novyObchod(pociatocny, minimalnaPrirazka, platitelDph))
  let obchod = drzany.obchod
  if (drzany.verziaRozpoctuId !== pociatocny.verziaRozpoctuId || !rovnakeMinimum(drzany.minimalnaPrirazka, minimalnaPrirazka)) {
    // iná zákazka, verzia alebo minimálna prirážka = nový obchod (odvodený stav počas vykreslenia, bez nového pripojenia obsahu)
    const novy = novyObchod(pociatocny, minimalnaPrirazka, platitelDph)
    setDrzany(novy)
    obchod = novy.obchod
  }
  // iná firma zákazky alebo jej nastavenie DPH – prepočet v tom istom obchode (rovnaká hodnota nič nezmení)
  useEffect(() => obchod.nastavPlatitelaDph(platitelDph), [obchod, platitelDph])
  // závislé konfigurátory (materiál z prác) sa zosúladia v tej istej dávke ako zmena ich zdroja
  const { definicie } = useKonfiguratoryZakazky()
  useEffect(() => {
    obchod.nastavDoplnenieDavky((r, ops) => {
      try {
        return doplnZavisle(r, definicie, ops, () => globalThis.crypto.randomUUID())
      } catch (e) {
        if (e instanceof ChybaZosuladenia) return [...ops]
        throw e
      }
    })
    return () => obchod.nastavDoplnenieDavky(null)
  }, [obchod, definicie])
  const posledny = useRef(pociatocny)

  useEffect(() => {
    const pred = posledny.current
    posledny.current = pociatocny
    if (pred !== pociatocny && pred.verziaRozpoctuId === pociatocny.verziaRozpoctuId && pred.rezim !== pociatocny.rezim) {
      obchod.nahradStav(pociatocny)
    }
  }, [obchod, pociatocny])

  return (
    <ObchodProvider obchod={obchod}>
      <SumyDoListy />
      <PolozkyModulovVPalete />
      {children}
    </ObchodProvider>
  )
}

/** Súčty zákazky z enginu → sumy v bočnom paneli (iba keď sa líšia od zobrazených). */
function SumyDoListy() {
  const nastavSumy = useNastavSumyShellu()
  const zobrazene = useUdajeShellu().sumy
  const sumy = useVysledok((v) => ({ bezDph: v.predaj.zaokruhlene, sDph: v.dph.sDph, zisk: v.zisk.zaokruhlene, platitelDph: v.platitelDph }), plytkoRovnake)
  const odlisne = useEffectEvent(() => !plytkoRovnake(zobrazene, sumy))
  useEffect(() => {
    if (odlisne()) nastavSumy(sumy)
  }, [nastavSumy, sumy])
  return null
}

/**
 * Položky všetkých 18 modulov v palete Ctrl K (Main:1515–1517, R52): „Položka · Dvere“, od 2 znakov dopytu; výber
 * otvorí modul položky a skočí na riadok (generovaný riadok na výskyt v konfigurátore). Pred nimi dlaždice
 * dynamických konfigurátorov („Dlaždica · Stavba – práca“) – výber otvorí ich krok.
 */
function PolozkyModulovVPalete() {
  // zoznam ako reťazec – paleta sa preregistruje iba pri zmene názvu, poradia alebo počtu položiek, nie pri každej úprave
  const json = useRozpocet((s) => JSON.stringify(polozkyModulovVPalete(s.rozpocet, s.vysledok)))
  const konfiguratory = useKonfiguratoryZakazky()
  // dlaždice sa menia iba so zapnutím modulu, vlastnou prácou alebo detailmi kroku (adresy sú reťazce – JSON stačí)
  const jsonDlazdic = useRozpocet((s) => JSON.stringify(dlazdiceVPalete(s.rozpocet, konfiguratory)))
  const { skocNaPolozku } = useSkokVModule()
  const zoznam = useMemo<PolozkaPalety[]>(
    () => [
      ...(JSON.parse(jsonDlazdic) as PolozkaPalety[]),
      ...(JSON.parse(json) as PolozkaModuluVPalete[]).map((p) => ({
        id: `polozka-${p.id}`,
        // číslo konfigurátora dvojmiestne ako v bočnom paneli a v Ponuke („05“), nie „5“
        tag: cisloNaDveMiesta(p.cislo),
        nazov: p.nazov,
        druh: p.druh,
        skupina: p.skupina,
        odZnakov: 2,
        ciel: { akcia: () => skocNaPolozku(p.kod, p.id) },
      })),
    ],
    [json, jsonDlazdic, skocNaPolozku],
  )
  usePolozkyPalety(zoznam)
  return null
}
