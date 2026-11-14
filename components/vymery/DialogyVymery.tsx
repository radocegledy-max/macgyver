'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Pole } from '@/components/ui/Pole'
import type { KartaVymery, NavrhZmeny } from '@/lib/pohlady/vymery'
import { EditorVyrazu } from './EditorVyrazu'

/**
 * Premenovanie výmery („Premenovať“ v ponuke ⋯ riadku výmery) v malom dialógu: pole s focusom, Enter uloží, Esc
 * zatvorí (focus sa vráti na ⋯). Chyba (prázdny alebo rovnaký názov ako iná výmera) je pri poli – dialóg ostane.
 */
export function DialogNazvu({ vymera, onUloz, onZavri }: { vymera: Pick<KartaVymery, 'kod' | 'nazov'>; onUloz: (text: string) => NavrhZmeny; onZavri: () => void }) {
  const [nazov, setNazov] = useState(vymera.nazov)
  const [chyba, setChyba] = useState<string | null>(null)
  const uloz = () => {
    const z = onUloz(nazov)
    if (z.ok) onZavri()
    else setChyba(z.chyba)
  }
  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Premenovať výmeru"
      popis={vymera.nazov}
      rz="dialog-nazvu-vymery"
      paticka={
        <>
          <Button type="submit" form={`nazov-${vymera.kod}`}>
            Uložiť názov
          </Button>
          <Button variant="quiet" onClick={onZavri}>
            Zrušiť
          </Button>
        </>
      }
    >
      <form
        id={`nazov-${vymera.kod}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          uloz()
        }}
      >
        <Pole
          popis="Nový názov výmery"
          data-autofocus=""
          value={nazov}
          chyba={chyba ?? undefined}
          onChange={(e) => {
            setNazov(e.target.value)
            setChyba(null)
          }}
        />
      </form>
    </Dialog>
  )
}

/**
 * Editor výrazu odvodenej výmery („Upraviť výraz“ v ponuke ⋯) v dialógu: pole výrazu s focusom, pod ním výmery na
 * vloženie (klik vloží kód na miesto kurzora), chyba parsera pri poli s podčiarknutým úsekom. Enter uloží, Esc zruší.
 */
export function DialogVyrazu({
  vymera,
  cipy,
  onUloz,
  onZavri,
}: {
  vymera: Pick<KartaVymery, 'kod' | 'nazov' | 'vyraz'>
  cipy: { kod: string; text: string }[]
  onUloz: (text: string) => NavrhZmeny
  onZavri: () => void
}) {
  return (
    <Dialog otvoreny onZavri={onZavri} nadpis="Upraviť výraz" popis={vymera.nazov} rz="dialog-vyrazu" sirka="siroky">
      <EditorVyrazu
        pociatocny={vymera.vyraz ?? ''}
        cipy={cipy}
        popis="Výraz"
        tlacidlo="Uložiť výraz"
        autoFocus
        onUloz={(text) => {
          const z = onUloz(text)
          if (z.ok) onZavri()
          return z
        }}
        onZrus={onZavri}
      />
    </Dialog>
  )
}
