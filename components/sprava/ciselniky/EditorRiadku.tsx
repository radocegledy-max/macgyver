'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'

/**
 * Tlačidlá počas ukladania nie sú `disabled` (focus by spadol na `body`), ale `aria-disabled` a klik nič neurobí.
 *
 * Úprava riadku číselníka pod riadkom: polia, Uložiť / Zrušiť (Enter uloží, Esc zavrie a focus sa vráti na
 * „Upraviť“), stav riadku s jednou vetou, čo deaktivácia znamená, a tichý riadok hlásenia. S `onZmaz` aj „Zmazať“
 * s potvrdením (iba nepoužitý záznam – použitý server odmietne a hláška vysvetlí, že ho treba deaktivovať); „Nechať“
 * aj Esc vrátia focus na „Zmazať“.
 */
export function EditorRiadku({
  nazov,
  children,
  onUloz,
  onZrus,
  aktivna,
  onPrepniAktivnu,
  popisStavu,
  hlasenie,
  onZmaz,
  coZmazat,
}: {
  /** názov formulára pre čítačky („Úprava jednotky m²“) */
  nazov: string
  /** polia */
  children: ReactNode
  onUloz: () => void
  onZrus: () => void
  aktivna: boolean
  onPrepniAktivnu: () => void
  /** čo znamená deaktivácia (pri aktívnej) alebo aktivácia (pri neaktívnej) */
  popisStavu: string
  hlasenie: Hlasenie | null
  /** zmazanie záznamu (vynechané = záznam sa nedá zmazať, iba deaktivovať) */
  onZmaz?: () => void
  /** čo sa zmaže – do otázky potvrdenia („jednotku „pár““) */
  coZmazat?: string
}) {
  const formular = useRef<HTMLFormElement>(null)
  const zmazat = useRef<HTMLButtonElement>(null)
  const [potvrdit, setPotvrdit] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  // focus do prvého poľa pri otvorení; po zatvorení (Uložiť, Zrušiť, Esc) späť na „Upraviť“ riadku, ak by inak
  // spadol na začiatok stránky
  useLayoutEffect(() => {
    const tlacidlo = formular.current?.closest('li')?.querySelector<HTMLButtonElement>('button[aria-expanded]')
    formular.current?.querySelector<HTMLInputElement>('input')?.focus()
    return () => {
      requestAnimationFrame(() => {
        if (tlacidlo?.isConnected && (document.activeElement === document.body || document.activeElement === null)) tlacidlo.focus()
      })
    }
  }, [])
  const zrus = () => {
    // focus späť na „Upraviť“ riadku (editor zmizne)
    const tlacidlo = formular.current?.closest('li')?.querySelector<HTMLButtonElement>('button[aria-expanded]')
    onZrus()
    requestAnimationFrame(() => tlacidlo?.focus())
  }
  return (
    <>
      <form
        ref={formular}
        noValidate
        aria-label={nazov}
        onSubmit={(e) => {
          e.preventDefault()
          if (!pracuje) onUloz()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            zrus()
          }
        }}
      >
        <div className="flex flex-wrap items-start gap-3">
          {children}
          <div className="mt-5 flex gap-2">
            <Button type="submit" size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
              Uložiť
            </Button>
            <Button variant="plain" size="md" onClick={zrus}>
              Zrušiť
            </Button>
          </div>
        </div>
      </form>
      <RiadokStavu hlasenie={hlasenie} />
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3">
        <Button
          variant="plain"
          size="md"
          aria-disabled={pracuje || undefined}
          onClick={() => {
            if (!pracuje) onPrepniAktivnu()
          }}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          {aktivna ? 'Deaktivovať' : 'Aktivovať'}
        </Button>
        <p className="min-w-0 flex-1 basis-60 text-xs text-ink-2">{popisStavu}</p>
        {onZmaz && !potvrdit && (
          <Button
            ref={zmazat}
            variant="plain"
            size="md"
            aria-disabled={pracuje || undefined}
            onClick={() => !pracuje && setPotvrdit(true)}
            className="aria-disabled:cursor-default aria-disabled:opacity-50"
          >
            Zmazať
          </Button>
        )}
      </div>
      {onZmaz && potvrdit && (
        <Potvrdenie
          otazka={`Zmazať ${coZmazat ?? 'záznam'} natrvalo?`}
          popis="Dá sa iba, ak ho nič nepoužíva – inak ho deaktivujte."
          onZrus={() => setPotvrdit(false)}
          navrat={() => zmazat.current}
          className="mt-3"
        >
          <Button
            size="md"
            autoFocus
            onClick={() => {
              setPotvrdit(false)
              onZmaz()
            }}
          >
            Zmazať natrvalo
          </Button>
          <Button variant="plain" size="md" onClick={() => setPotvrdit(false)}>
            Nechať
          </Button>
        </Potvrdenie>
      )}
    </>
  )
}

/** Pridanie záznamu na koniec číselníka: polia v riadku a „Pridať“ (na sivom podklade pod zoznamom). */
export function PridanieDoCiselnika({
  nazov,
  children,
  onPridaj,
  hlasenie,
  tlacidlo = 'Pridať',
}: {
  nazov: string
  children: ReactNode
  onPridaj: () => void
  hlasenie: Hlasenie | null
  tlacidlo?: string
}) {
  return (
    <form
      noValidate
      aria-label={nazov}
      onSubmit={(e) => {
        e.preventDefault()
        if (hlasenie?.druh !== 'pracuje') onPridaj()
      }}
      className="mt-4 rounded-2xl bg-card-2 p-3 md:p-4"
    >
      <p aria-hidden="true" className="text-sm font-semibold">
        {nazov}
      </p>
      <div className="mt-2 flex flex-wrap items-start gap-3 [&>div]:min-w-0">
        {children}
        <Button type="submit" size="md" aria-disabled={hlasenie?.druh === 'pracuje' || undefined} className="mt-5 aria-disabled:cursor-default aria-disabled:opacity-50">
          {tlacidlo}
        </Button>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}
