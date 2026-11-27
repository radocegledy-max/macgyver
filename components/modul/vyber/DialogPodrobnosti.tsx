'use client'

import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { najdiVCenniku } from '@/lib/cennik'
import type { Polozka } from '@/lib/kalkulacia'
import { indexKrokuSekcie } from '@/lib/konfigurator/skladanie'
import { sekciaPredKrokom } from '@/lib/konfigurator/vyber'
import { ulozDoCennika } from '@/lib/sprava/akcie'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { ItemDetail } from '../ItemDetail'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import type { SpolocneTabulky } from './TabulkaPoloziek'
import { useAkcieVyberu } from './useAkcieVyberu'

/**
 * „Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“ pri položke mimo cenníka (server založí položku alebo cenu;
 * Admin a Rozpočtár). Výsledok sa povie pri tlačidle aj čítačke. Pri položke s vlastnou prirážkou (04) povie veta
 * servera, že nákup ostal a zmenila sa prirážka – ukáže ju dialóg (`poUlozeni`), lebo tlačidlo po uložení zmizne
 * (položka už je v cenníku).
 */
function UlozitDoCennika({ polozka, maCenu, poUlozeni }: { polozka: Polozka; maCenu: boolean; poUlozeni: (veta: string | null) => void }) {
  const obchod = useObchod()
  const { kod, vykonaj, korenRef } = useKonfigurator()
  const data = useDataVyberu()
  const [stav, setStav] = useState<{ druh: 'nic' | 'uklada' | 'hotovo' } | { druh: 'chyba'; text: string }>({ druh: 'nic' })
  const existujuca = najdiVCenniku(polozka, [...data.cennikPodlaId.values()])
  if (!data.ulozitDoCennika || data.bezPravaCennika || data.cennik === null) return null
  if (existujuca && !maCenu) return null

  const uloz = async () => {
    setStav({ druh: 'uklada' })
    // server číta položku z databázy – najprv musí byť uložená
    await obchod.cakajNaUlozenie()
    const v = await ulozDoCennika({
      verziaId: data.verziaId,
      modulKod: kod,
      polozkaId: polozka.id,
      ciel: existujuca ? { druh: 'existujuca', katalogPolozkaId: existujuca.id } : { druh: 'nova', katalogPolozkaId: globalThis.crypto.randomUUID() },
    })
    if (!v.ok) {
      if (v.dovod === 'pristup') data.nastavBezPravaCennika()
      setStav({ druh: 'chyba', text: v.sprava })
      oznamCitacke(korenRef.current, v.sprava)
      return
    }
    setStav({ druh: 'hotovo' })
    // položka s vlastnou prirážkou (04): nákup ostal, zmenila sa prirážka – povie to veta servera
    poUlozeni(v.sprava ?? null)
    vykonaj(v.operacie)
    oznamCitacke(korenRef.current, v.sprava ?? (existujuca ? 'Cena je uložená v cenníku.' : 'Položka je uložená v cenníku.'))
  }

  return (
    <>
      <Button variant="secondary" size="md" data-rz="ulozit-do-cennika" disabled={stav.druh === 'uklada'} onClick={() => void uloz()}>
        {stav.druh === 'uklada' ? 'Ukladá sa…' : existujuca ? 'Aktualizovať cenník touto cenou' : 'Uložiť do cenníka'}
      </Button>
      <p role="status" className="basis-full text-sm empty:hidden">
        {stav.druh === 'chyba' ? <span className="font-medium text-error">{stav.text}</span> : null}
      </p>
    </>
  )
}

/**
 * Podrobnosti vybranej položky v dialógu (tiché „Upraviť“ – ceruzka – na konci riadku tabuľky položiek): doterajší
 * detail riadku – režim ceny, údaje,
 * miestnosť, poznámka, väzba na výmeru, presun do sekcie a „Odobrať z ponuky“; dole „Pridať ďalšiu“ (tá istá
 * položka cenníka ešte raz, napr. do inej miestnosti) a pri položke mimo cenníka „Uložiť do cenníka“. Iba na čítanie
 * (Čitateľ, odoslaná verzia) bez úprav. Dialóg patrí položke (`detail`), nie riadku – ostane otvorený aj po presune
 * do iného kroku.
 */
export function DialogPodrobnosti({ spolocne }: { spolocne: SpolocneTabulky }) {
  const { kod, detail, prepniDetail, upravy, kroky } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const p = useRozpocet((s) => (detail === null ? undefined : s.rozpocet.moduly.find((m) => m.kod === kod)?.polozky.find((x) => x.id === detail)))
  const v = useVysledok((x) => (detail === null ? undefined : x.moduly[kod]?.polozky[detail]))
  // veta po „Aktualizovať cenník touto cenou“ pri položke s vlastnou prirážkou (patrí položke, pri ktorej vznikla)
  const [vetaCennika, setVetaCennika] = useState<{ id: string; text: string } | null>(null)
  if (!p || !v) return null

  const nazov = p.predmet || 'Nová položka'
  const katalogova = p.katalogPolozkaId === null ? null : (data.cennikPodlaId.get(p.katalogPolozkaId) ?? null)
  const mimoCennika = p.katalogPolozkaId === null
  const zavri = () => prepniDetail(p.id)

  const pridajDalsiu = () => {
    if (!katalogova) return
    const i = indexKrokuSekcie(kroky, p.sekciaId)
    const krok = kroky[i]
    const id = akcie.pridajZCennika({ sekciaId: p.sekciaId, nazov: krok?.nazov ?? nazov, za: sekciaPredKrokom(kroky, i) }, katalogova, p.id)
    if (!id) return
    flushSync(zavri)
    akcie.fokusNaPolozku(id)
  }

  return (
    <Dialog
      otvoreny
      onZavri={zavri}
      nadpis={nazov}
      popis={mimoCennika ? 'Položka mimo cenníka – cena je iba v tejto zákazke.' : undefined}
      sirka="siroky"
      rz="podrobnosti-polozky"
      paticka={
        <>
          {upravy && katalogova && (
            <Button variant="secondary" size="md" data-rz="pridat-dalsiu" onClick={pridajDalsiu}>
              Pridať ďalšiu
            </Button>
          )}
          {upravy && mimoCennika && <UlozitDoCennika polozka={p} maCenu={!v.bezCeny} poUlozeni={(text) => setVetaCennika(text === null ? null : { id: p.id, text })} />}
          <Button variant="primary" size="md" onClick={zavri}>
            Hotovo
          </Button>
          {vetaCennika?.id === p.id && (
            <p className="basis-full text-sm font-medium text-ink-2" data-rz="veta-ulozenia-cennika">
              {vetaCennika.text}
            </p>
          )}
        </>
      }
    >
      <ItemDetail
        polozka={p}
        vysledok={v}
        prirazkaModulu={spolocne.prirazka}
        vymery={spolocne.vymery}
        nazovVymery={spolocne.nazovVymery}
        poOdstraneni={() => akcie.fokusPoOdobrati(p)}
        rozlozenie="dialog"
      />
    </Dialog>
  )
}
