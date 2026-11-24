'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog, PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { zalozFirmu } from '@/lib/data/firmy'
import type { Firma } from '@/lib/firmy/vstupy'
import { trasaFirmy } from '@/lib/pohlady/sprava'
import { vetaNovejFirmy } from './texty'

export type NovaFirmaProps = {
  otvoreny: boolean
  onZavri: () => void
  /** predvolená firma – nová firma prevezme jej úvod, záver a platnosť ponuky */
  predvolena: Firma | null
}

/**
 * Dialóg „Nová firma“ (Pridať firmu): jediné pole Názov firmy a veta, čo nová firma prevezme. Bez ďalších otázok –
 * texty ponuky (úvod, záver, platnosť) prevezme z predvolenej firmy (firmy sa líšia údajmi a logom, texty býva
 * rovnaký), údaje a logo sa doplnia v úprave firmy, ktorá sa po pridaní hneď otvorí. Celú firmu (aj údaje a logo)
 * skopíruje „Vytvoriť kópiu“ pri firme.
 */
export function NovaFirma({ otvoreny, onZavri, predvolena }: NovaFirmaProps) {
  return (
    <Dialog otvoreny={otvoreny} onZavri={onZavri} nadpis="Nová firma" popis={vetaNovejFirmy(predvolena)} rz="nova-firma">
      <Formular predvolena={predvolena} onZrus={onZavri} />
    </Dialog>
  )
}

function Formular({ predvolena, onZrus }: { predvolena: Firma | null; onZrus: () => void }) {
  const router = useRouter()
  const pole = useRef<HTMLInputElement>(null)
  const [nazov, setNazov] = useState('')
  const [chyba, setChyba] = useState<string | undefined>()
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const pridaj = async () => {
    if (pracuje) return
    if (!nazov.trim()) {
      setChyba('Zadajte názov firmy.')
      pole.current?.focus()
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
    const v = await zalozFirmu({ nazov, adresa: '', ico: '', dic: '', icDph: '' }, predvolena ? { textyZ: predvolena.id } : {})
    if (!v.ok) {
      setHlasenie(null)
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
      <Pole
        ref={pole}
        popis="Názov firmy"
        value={nazov}
        onChange={(e) => {
          setNazov(e.currentTarget.value)
          setChyba(undefined)
        }}
        chyba={chyba}
        maxLength={200}
        autoComplete="organization"
        placeholder="napr. MacGuyver Interiéry s. r. o."
        data-autofocus
      />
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
