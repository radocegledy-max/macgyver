'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useRouter } from 'next/navigation'
import { PanelSpravy } from '@/components/sprava/dodavatelia/PanelSpravy'
import { Button } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { zmazPolozkuCennika } from '@/lib/sprava/akcie'
import { PoskytovatelNeplatnych, PoskytovatelPanela, useEditor, useNeplatnePolia, type KontextPanela } from './kontext'

export type PanelEditoraProps = {
  nadpis: ReactNode
  podnadpis?: ReactNode
  /** text tlačidla uloženia („Uložiť dlaždicu“) */
  tlacidlo: string
  /** sú neuložené zmeny */
  zmenene: boolean
  /** chyby overenia (ľudsky) – kým sú, neuloží sa */
  chyby: readonly string[]
  /** upozornenia overenia (mriežka bez veci …) – uloženiu nebránia, ukážu sa pri ňom */
  upozornenia?: readonly string[]
  hlasenie: Hlasenie | null
  /** uloženie; `zavriet` = z otázky pri zatvorení */
  onUloz: (zavriet: boolean) => void
  onZavri: () => void
  /** vedľajšie činy v pätke vľavo od Uložiť (Odstrániť) */
  dalsie?: ReactNode
  children: ReactNode
  rz: string
}

/** Otázka pri neuložených zmenách: zatvorenie krížikom (`ciel` null) alebo odchod odkazom na `ciel` (kolo k21 A1). */
type Otazka = { ciel: string | null }

/**
 * Panel editora definície (krok, dlaždica, rýchly štart): panel Správy sprava s pätkou ako `PataFormulara` – vľavo
 * „Neuložené zmeny“, vpravo vedľajšie činy a Uložiť (hlavné iba pri zmenách), pod tým chyby overenia a riadok stavu
 * (stará zelená veta „… je uložená“ zmizne pri novej zmene alebo chybe – k21 B7). Zatvorenie s neuloženými zmenami
 * sa opýta priamo v paneli (Uložiť a zavrieť / Zahodiť zmeny / Pokračovať) – ako panel zostavy; tú istú otázku
 * dostane odkaz z panela („Upraviť v cenníku“), ktorý po voľbe pokračuje na svoju adresu (k21 A1). Položku cenníka
 * založenú v tejto úprave, ktorú nič nepoužíva, zatvorenie bez uloženia zahodí aj z cenníka (k21 B1). Čísla, ktoré
 * sa nedajú prečítať, uloženie zastavia.
 */
export function PanelEditora({ nadpis, podnadpis, tlacidlo, zmenene, chyby, upozornenia = [], hlasenie, onUloz, onZavri, dalsie, children, rz }: PanelEditoraProps) {
  const id = useId()
  const router = useRouter()
  const { definicia, data, oznam } = useEditor()
  const [otazka, setOtazka] = useState<Otazka | null>(null)
  const [zalozene, setZalozene] = useState<{ id: string; nazov: string }[]>([])
  // odchod odkazom po „Uložiť a zavrieť“: panel sa po úspešnom uložení zavrie (odmontuje) – až potom sa pokračuje
  // na adresu; chyba uloženia odchod zruší (panel ostáva otvorený)
  const odchod = useRef<{ ciel: string | null; router: typeof router }>({ ciel: null, router })
  const { pocet, nastav } = useNeplatnePolia()
  const pracuje = hlasenie?.druh === 'pracuje'
  const vsetkyChyby = pocet > 0 ? ['Opravte označené čísla.', ...chyby] : chyby

  useEffect(() => {
    odchod.current.router = router
  }, [router])
  useEffect(() => {
    const o = odchod.current
    return () => {
      if (o.ciel) o.router.push(o.ciel)
    }
  }, [])
  useEffect(() => {
    if (hlasenie?.druh === 'chyba') odchod.current.ciel = null
  }, [hlasenie])

  /**
   * Položky cenníka založené v tejto úprave, ktoré nepoužíva uložená definícia tohto ani iného konfigurátora, sa
   * zmažú existujúcou cestou cenníka (tá zmaže iba položku bez zákaziek a zostáv); čo zmazať nejde, ostane v cenníku
   * a stránka to povie.
   */
  const zahodZalozene = async () => {
    const pouzite = new Set([...katalogyDefinicie(definicia), ...(data.ine ?? []).flatMap((x) => katalogyDefinicie(x.definicia))])
    const ostali: string[] = []
    for (const p of zalozene.filter((x) => !pouzite.has(x.id))) {
      try {
        const v = await zmazPolozkuCennika(p.id)
        if (!v.ok) ostali.push(p.nazov)
      } catch {
        ostali.push(p.nazov)
      }
    }
    if (ostali.length === 0) return
    const jedna = ostali.length === 1
    oznam?.({ druh: 'ok', text: `${jedna ? 'Nová položka' : 'Nové položky'} ${ostali.map((n) => `„${n}“`).join(', ')} ${jedna ? 'ostala' : 'ostali'} v cenníku – ${jedna ? 'nájdete ju' : 'nájdete ich'} v Položkách a cenách.` })
  }

  /** Zatvorenie bez uloženia (Zahodiť zmeny, krížik bez zmien): položky z tejto úpravy preč, potom prípadný odchod. */
  const zahod = (ciel: string | null) => {
    if (zalozene.length > 0) void zahodZalozene()
    onZavri()
    if (ciel) router.push(ciel)
  }

  const pokusZavriet = () => {
    if (!zmenene) return zahod(null)
    flushSync(() => setOtazka({ ciel: null }))
    document.getElementById(`${id}-zatvorit`)?.focus()
  }
  const uloz = (zavriet: boolean) => {
    if (pracuje) return
    const ciel = otazka?.ciel ?? null
    setOtazka(null)
    if (vsetkyChyby.length > 0) return
    if (zavriet && ciel) odchod.current.ciel = ciel
    onUloz(zavriet)
  }
  const panel = useMemo<KontextPanela>(
    () => ({
      odist: (adresa) => {
        if (!zmenene) return false
        flushSync(() => setOtazka({ ciel: adresa }))
        document.getElementById(`${id}-zatvorit`)?.focus()
        return true
      },
      zalozena: (p) => setZalozene((z) => (z.some((x) => x.id === p.id) ? z : [...z, p])),
    }),
    [zmenene, id],
  )
  // stará zelená veta („Dlaždica je uložená.“) neplatí, keď prišla nová zmena alebo chyba
  const stav = hlasenie?.druh === 'ok' && (zmenene || vsetkyChyby.length > 0) ? null : hlasenie
  return (
    <PanelSpravy
      nadpis={nadpis}
      podnadpis={podnadpis}
      onZavri={pokusZavriet}
      rz={rz}
      paticka={
        <div className="w-full">
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {zmenene && (
              <span className="mr-auto inline-flex items-center gap-2 text-[13px] font-bold text-warn-ink" data-rz="neulozene">
                <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
                Neuložené zmeny
              </span>
            )}
            {dalsie}
            <Button
              variant={zmenene ? 'primary' : 'secondary'}
              size="md"
              data-rz="ulozit-panel"
              onClick={() => uloz(false)}
              aria-disabled={pracuje || vsetkyChyby.length > 0 || undefined}
              aria-describedby={vsetkyChyby.length > 0 ? `${id}-chyby` : undefined}
              className="aria-disabled:opacity-50"
            >
              {tlacidlo}
            </Button>
          </div>
          {vsetkyChyby.length > 0 && (
            <ul id={`${id}-chyby`} className="mt-2 grid gap-1 rounded-xl bg-error-soft px-3 py-2 text-sm font-semibold text-error" data-rz="chyby-definicie">
              {vsetkyChyby.slice(0, 4).map((c) => (
                <li key={c}>{c}</li>
              ))}
              {vsetkyChyby.length > 4 && <li>… a ďalšie ({vsetkyChyby.length - 4}).</li>}
            </ul>
          )}
          {vsetkyChyby.length === 0 && upozornenia.length > 0 && (
            <div className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn-ink" data-rz="upozornenia-definicie">
              <p>Upozornenie – uloží sa aj tak:</p>
              <ul className="mt-0.5 grid gap-1 font-medium">
                {upozornenia.slice(0, 3).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <RiadokStavu hlasenie={stav} />
        </div>
      }
    >
      {otazka && (
        <Potvrdenie
          otazka="Zmeny nie sú uložené."
          popis={otazka.ciel ? 'Uložte ich, alebo ich zahoďte – potom sa otvorí položka v cenníku.' : 'Uložte ich, alebo ich zahoďte – panel sa potom zavrie.'}
          onZrus={() => setOtazka(null)}
          className="mb-4"
        >
          <Button id={`${id}-zatvorit`} size="md" autoFocus onClick={() => uloz(true)}>
            Uložiť a zavrieť
          </Button>
          <Button variant="quiet" size="md" onClick={() => zahod(otazka.ciel)}>
            Zahodiť zmeny
          </Button>
          <Button variant="quiet" size="md" onClick={() => setOtazka(null)}>
            Pokračovať v úprave
          </Button>
        </Potvrdenie>
      )}
      <PoskytovatelPanela hodnota={panel}>
        <PoskytovatelNeplatnych nastav={nastav}>{children}</PoskytovatelNeplatnych>
      </PoskytovatelPanela>
    </PanelSpravy>
  )
}
