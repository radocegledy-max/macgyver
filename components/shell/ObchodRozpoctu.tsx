'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSkokVStavbe } from '@/components/modul/useSkokVStavbe'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import type { PolozkaPalety } from '@/lib/paleta'
import { plytkoRovnake, vytvorObchod, type PociatocnyStav } from '@/lib/store'
import { ObchodProvider, useRozpocet, useVysledok } from '@/lib/store/react'
import { ulozit } from '@/lib/store/transport'
import { usePolozkyPalety } from './PaletaProvider'
import { useNastavSumyShellu, useUdajeShellu } from './ShellProvider'

/**
 * Obchod rozpočtu pre celú skupinu (rozpocet): jeden stav pre hornú lištu (mini súčty), rozcestník pod prekrytím,
 * konfigurátory aj obrazovku Výmery. Dáta prídu zo servera (`nacitajAktivnyRozpocet`), zmeny idú cez `ulozit`
 * (lib/store/transport.ts).
 *
 * - iná zákazka alebo verzia zo servera → nový obchod (história a front sa neprenášajú), obrazovka pod ním sa však znova
 *   nepripája (Prehľad zákaziek si pri aktivovaní, archivácii či novej verzii drží otvorené panely a hlášky);
 * - iný režim úprav tej istej verzie → `nahradStav` (inak sa neuložené zmeny nezahadzujú);
 * - živé súčty zákazky → mini súčty v lište (`useNastavSumyShellu`), pretočia sa po každej zmene;
 * - položky Stavby v palete Ctrl K (od 2 znakov), výber skočí na riadok.
 */
export function ObchodRozpoctu({ pociatocny, children }: { pociatocny: PociatocnyStav | null; children: ReactNode }) {
  if (!pociatocny) return children
  return <Obchod pociatocny={pociatocny}>{children}</Obchod>
}

type DrzanyObchod = { verziaRozpoctuId: string; obchod: ReturnType<typeof vytvorObchod> }

function Obchod({ pociatocny, children }: { pociatocny: PociatocnyStav; children: ReactNode }) {
  const [drzany, setDrzany] = useState<DrzanyObchod>(() => ({ verziaRozpoctuId: pociatocny.verziaRozpoctuId, obchod: vytvorObchod(pociatocny, { ulozit }) }))
  let obchod = drzany.obchod
  if (drzany.verziaRozpoctuId !== pociatocny.verziaRozpoctuId) {
    // iná zákazka alebo verzia = nový obchod (odvodený stav počas vykreslenia, bez nového pripojenia obsahu)
    const novy = { verziaRozpoctuId: pociatocny.verziaRozpoctuId, obchod: vytvorObchod(pociatocny, { ulozit }) }
    setDrzany(novy)
    obchod = novy.obchod
  }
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
      <PolozkyStavbyVPalete />
      {children}
    </ObchodProvider>
  )
}

/** Súčty zákazky z enginu → mini súčty v hornej lište (iba keď sa líšia od zobrazených). */
function SumyDoListy() {
  const nastavSumy = useNastavSumyShellu()
  const zobrazene = useUdajeShellu().sumy
  const sumy = useVysledok((v) => ({ bezDph: v.predaj.zaokruhlene, sDph: v.dph.sDph, zisk: v.zisk.zaokruhlene }), plytkoRovnake)
  const odlisne = useEffectEvent(() => !plytkoRovnake(zobrazene, sumy))
  useEffect(() => {
    if (odlisne()) nastavSumy(sumy)
  }, [nastavSumy, sumy])
  return null
}

/** Položky Stavby v palete Ctrl K (Main:1515–1517): „Položka · Stavba – práca“, od 2 znakov dopytu. */
function PolozkyStavbyVPalete() {
  // id a predmet v poradí modulu ako jeden reťazec – paleta sa preregistruje iba pri zmene názvu alebo poradia
  const kluc = useVysledok((v) => v.moduly[KOD_STAVBY]?.poradiePoloziek.join(ODDELOVAC) ?? '')
  const nazvy = useRozpocet((s) => {
    const m = s.rozpocet.moduly.find((x) => x.kod === KOD_STAVBY)
    return m ? m.polozky.map((p) => p.id + ODDELOVAC + p.predmet).join(ODDELOVAC) : ''
  })
  const { skocNaPolozku } = useSkokVStavbe()
  const zoznam = useMemo<PolozkaPalety[]>(() => {
    const casti = nazvy ? nazvy.split(ODDELOVAC) : []
    const predmet = new Map<string, string>()
    for (let i = 0; i + 1 < casti.length; i += 2) predmet.set(casti[i] as string, casti[i + 1] as string)
    return (kluc ? kluc.split(ODDELOVAC) : []).map((id) => ({
      id: `polozka-${id}`,
      tag: '1',
      nazov: predmet.get(id) || 'Nová položka',
      druh: 'Položka · Stavba – práca',
      skupina: 'stavba',
      odZnakov: 2,
      ciel: { akcia: () => skocNaPolozku(id) },
    }))
  }, [kluc, nazvy, skocNaPolozku])
  usePolozkyPalety(zoznam)
  return null
}

const ODDELOVAC = '\u0000'
