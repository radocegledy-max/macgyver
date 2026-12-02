'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog, PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'
import { Pole, TRIEDA_STITKU } from '@/components/ui/Pole'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { zalozFirmu } from '@/lib/data/firmy'
import { firmaSPredponou, navrhPredpony, type CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { trasaFirmy } from '@/lib/pohlady/sprava'
import { chybaPredponyVoFormulari, PolePredpony } from './PolePredpony'
import { vetaPlatitela, VETA_NOVEJ_FIRMY } from './texty'

export type NovaFirmaProps = {
  otvoreny: boolean
  onZavri: () => void
  /** rok, počítadlá čísel a predpony firiem – návrh predpony a ukážka čísla ďalšej ponuky */
  cislovanie: CislovanieFiriem
}

/**
 * Dialóg „Nová firma“ (Pridať dodávateľa ponuky do číselníka): Názov firmy, nepovinné IČO / IČ DPH,
 * prepínač Platiteľ DPH (Apple Switch) a Predpona čísla ponuky s návrhom z názvu. Po uložení sa hneď
 * otvorí detail novej firmy na doplnenie adresy, loga a textov ponuky.
 */
export function NovaFirma({ otvoreny, onZavri, cislovanie }: NovaFirmaProps) {
  return (
    <Dialog otvoreny={otvoreny} onZavri={onZavri} nadpis="Nová firma (dodávateľ ponuky)" popis={VETA_NOVEJ_FIRMY} rz="nova-firma">
      <Formular cislovanie={cislovanie} onZrus={onZavri} />
    </Dialog>
  )
}

function Formular({ cislovanie, onZrus }: { cislovanie: CislovanieFiriem; onZrus: () => void }) {
  const router = useRouter()
  const id = useId()
  const pole = useRef<HTMLInputElement>(null)
  const poleIco = useRef<HTMLInputElement>(null)
  const poleIcDph = useRef<HTMLInputElement>(null)
  const polePredpony = useRef<HTMLDivElement>(null)
  const [nazov, setNazov] = useState('')
  const [ico, setIco] = useState('')
  const [icDph, setIcDph] = useState('')
  const [platitelDph, setPlatitelDph] = useState(true)
  // null = predpona sa navrhuje z názvu (používateľ ju ešte neprepísal)
  const [vlastna, setVlastna] = useState<string | null>(null)
  const [chyba, setChyba] = useState<string | undefined>()
  const [chybaIco, setChybaIco] = useState<string | undefined>()
  const [chybaIcDph, setChybaIcDph] = useState<string | undefined>()
  const [chybaPredpony, setChybaPredpony] = useState<string | undefined>()
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const navrh = navrhPredpony(nazov, cislovanie.firmy.map((f) => f.predpona))
  const predpona = vlastna ?? navrh
  // prázdna predpona, ktorú už má iná firma → server použije návrh
  const pouzita = predpona === '' && firmaSPredponou(cislovanie, '', null) ? navrh : predpona
  const zivaChyba = predpona === '' ? null : chybaPredponyVoFormulari(predpona, cislovanie, null)
  const fokusPredpony = () => polePredpony.current?.querySelector<HTMLInputElement>('input')?.focus()

  const pridaj = async () => {
    if (pracuje) return
    if (!nazov.trim()) {
      setChyba('Zadajte názov firmy.')
      pole.current?.focus()
      return
    }
    if (zivaChyba) return fokusPredpony()
    setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
    const v = await zalozFirmu({ nazov, adresa: '', ico, dic: '', icDph, platitelDph, predponaCisla: predpona })
    if (!v.ok) {
      setHlasenie(null)
      if (v.pole === 'predponaCisla') {
        setChybaPredpony(v.sprava)
        return fokusPredpony()
      }
      if (v.pole === 'ico') {
        setChybaIco(v.sprava)
        return poleIco.current?.focus()
      }
      if (v.pole === 'icDph') {
        setChybaIcDph(v.sprava)
        return poleIcDph.current?.focus()
      }
      setChyba(v.sprava)
      return pole.current?.focus()
    }
    router.push(`${trasaFirmy(v.firma.id)}?nova=pridana`)
  }

  return (
    <form
      noValidate
      aria-label="Nová firma"
      onSubmit={(e) => {
        e.preventDefault()
        void pridaj()
      }}
    >
      <div className="grid gap-4">
        <Pole
          ref={pole}
          popis="Názov firmy"
          value={nazov}
          onChange={(e) => {
            setNazov(e.currentTarget.value)
            setChyba(undefined)
            if (vlastna === null) setChybaPredpony(undefined)
          }}
          chyba={chyba}
          maxLength={200}
          autoComplete="organization"
          placeholder="napr. RSNET s. r. o."
          data-autofocus
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Pole
            ref={poleIco}
            popis="IČO (nepovinné)"
            value={ico}
            onChange={(e) => {
              setIco(e.currentTarget.value)
              setChybaIco(undefined)
            }}
            chyba={chybaIco}
            inputMode="numeric"
            placeholder="napr. 36631221"
          />
          <Pole
            ref={poleIcDph}
            popis="IČ DPH (nepovinné)"
            value={icDph}
            onChange={(e) => {
              setIcDph(e.currentTarget.value)
              setChybaIcDph(undefined)
            }}
            chyba={chybaIcDph}
            placeholder="napr. SK7120002153"
          />
        </div>
        <div className="flex items-center justify-between gap-4 rounded-xl bg-pas px-3.5 py-2.5 ramik">
          <div className="min-w-0">
            <p id={`${id}-dph`} className={TRIEDA_STITKU}>
              Platiteľ DPH
            </p>
            <p id={`${id}-dph-veta`} className="mt-0.5 text-xs font-medium text-ink-2">
              {vetaPlatitela(platitelDph)}
            </p>
          </div>
          <Prepinac zapnuty={platitelDph} onPrepni={setPlatitelDph} oznacenie={`${id}-dph`} popis={`${id}-dph-veta`} className="-mr-2" />
        </div>
        <div ref={polePredpony}>
          <PolePredpony
            value={predpona}
            onChange={(p) => {
              setVlastna(p)
              setChybaPredpony(undefined)
            }}
            cislovanie={cislovanie}
            chyba={chybaPredpony ?? zivaChyba ?? undefined}
            pouzita={pouzita}
          />
        </div>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
      <div className={PATA_DIALOGU_V_TELE}>
        <Button variant="quiet" onClick={onZrus}>
          Zrušiť
        </Button>
        <Button type="submit" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          Pridať firmu
        </Button>
      </div>
    </form>
  )
}
