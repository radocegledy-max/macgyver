'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'

/**
 * Tlačidlá počas ukladania nie sú `disabled` (focus by spadol na `body`), ale `aria-disabled` a klik nič neurobí.
 *
 * Úprava riadku číselníka pod riadkom: polia, Uložiť / Zrušiť (Enter uloží, Esc zavrie a focus sa vráti na
 * „Upraviť“), stav riadku s jednou vetou, čo deaktivácia znamená, a tichý riadok hlásenia. S `onZmaz` aj „Zmazať“
 * s potvrdením (iba nepoužitý záznam – použitý server odmietne a hláška vysvetlí, že ho treba deaktivovať); „Nechať“
 * aj Esc vrátia focus na „Zmazať“. Bez `onZmaz` môže `bezZmazania` povedať, prečo sa záznam nedá zmazať (kolo k24
 * b-A3 – sekcia, do ktorej posiela riadky dlaždica). Záznamy číselníkov sú jednotka, miestnosť a sekcia – zámeno „ju“.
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
  bezZmazania,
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
  /** prečo sa záznam nedá zmazať (veta s odkazom) – iba bez `onZmaz` */
  bezZmazania?: ReactNode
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
        <div className="flex max-w-3xl flex-wrap items-start gap-4">{children}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            Uložiť
          </Button>
          <Button variant="quiet" onClick={zrus}>
            Zrušiť
          </Button>
        </div>
      </form>
      <RiadokStavu hlasenie={hlasenie} />
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-2 pt-3">
        <Button
          variant="secondary"
          aria-disabled={pracuje || undefined}
          onClick={() => {
            if (!pracuje) onPrepniAktivnu()
          }}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          {aktivna ? 'Deaktivovať' : 'Aktivovať'}
        </Button>
        <p className="min-w-0 flex-1 basis-60 text-[13px] font-medium text-ink-2">{popisStavu}</p>
        {onZmaz && !potvrdit && (
          <Button
            ref={zmazat}
            variant="quiet"
            aria-disabled={pracuje || undefined}
            onClick={() => !pracuje && setPotvrdit(true)}
            className="aria-disabled:cursor-default aria-disabled:opacity-50"
          >
            Zmazať
          </Button>
        )}
      </div>
      {!onZmaz && bezZmazania && (
        <div className="mt-2 text-[13px] font-medium text-ink-2" data-rz="bez-zmazania">
          {bezZmazania}
        </div>
      )}
      {onZmaz && potvrdit && (
        <Potvrdenie
          otazka={`Zmazať ${coZmazat ?? 'záznam'} natrvalo?`}
          popis="Dá sa iba, ak ju nič nepoužíva – inak ju deaktivujte."
          onZrus={() => setPotvrdit(false)}
          navrat={() => zmazat.current}
          className="mt-3"
        >
          <Button
            autoFocus
            onClick={() => {
              setPotvrdit(false)
              onZmaz()
            }}
          >
            Zmazať natrvalo
          </Button>
          <Button variant="quiet" onClick={() => setPotvrdit(false)}>
            Nechať
          </Button>
        </Potvrdenie>
      )}
    </>
  )
}

/**
 * Pridanie záznamu (nová jednotka, miestnosť, sekcia, zostava) za jedným klikom: vedľajšie tlačidlo „+ Nová …“ pod
 * zoznamom rozbalí formulár v boxe (biela plocha, rámik, polomer 12 px – polia so štítkami nad nimi, Pridať, Zrušiť).
 * Po pridaní formulár ostáva otvorený na ďalší záznam (polia vyprázdni volajúci), Zrušiť a Esc ho zbalia a vrátia
 * focus na tlačidlo.
 */
export function PridanieDoCiselnika({
  nazov,
  children,
  onPridaj,
  hlasenie,
  tlacidlo = 'Pridať',
}: {
  /** text tlačidla a názov formulára („Nová jednotka“) */
  nazov: string
  children: ReactNode
  onPridaj: () => void
  hlasenie: Hlasenie | null
  tlacidlo?: string
}) {
  const [otvorene, setOtvorene] = useState(false)
  const otvarac = useRef<HTMLButtonElement>(null)
  const formular = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    if (otvorene) formular.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [otvorene])
  const zavri = () => {
    setOtvorene(false)
    requestAnimationFrame(() => otvarac.current?.focus())
  }
  if (!otvorene) {
    return (
      <div className="mt-3">
        <Button ref={otvarac} variant="secondary" aria-expanded={false} onClick={() => setOtvorene(true)}>
          <Icon name="plus" />
          {nazov}
        </Button>
        <RiadokStavu hlasenie={hlasenie} />
      </div>
    )
  }
  return (
    <form
      ref={formular}
      noValidate
      aria-label={nazov}
      onSubmit={(e) => {
        e.preventDefault()
        if (hlasenie?.druh !== 'pracuje') onPridaj()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          zavri()
        }
      }}
      className="mt-3 rounded-card bg-card px-5 py-4 ramik"
    >
      <p aria-hidden="true" className="text-[15px] font-extrabold text-ink">
        {nazov}
      </p>
      <div className="mt-3 flex max-w-3xl flex-wrap items-start gap-4 [&>*]:min-w-0">{children}</div>
      <div className="-mx-5 mt-4 flex flex-wrap gap-2 border-t border-line-2 px-5 pt-3">
        <Button type="submit" variant="secondary" aria-disabled={hlasenie?.druh === 'pracuje' || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          {tlacidlo}
        </Button>
        <Button variant="quiet" onClick={zavri}>
          Zrušiť
        </Button>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}
