'use client'

import { useEffect, useRef, useState } from 'react'
import { cx } from '@/components/ui/cx'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberFirmy } from '@/components/zakazky/VyberFirmy'
import { upravZakazku } from '@/lib/data/zakazky'
import { nazovFirmy, ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { cisloPonukyZakazky } from '@/lib/klient/zostav'

/** Firma zákazky a firmy na výber pre riadok „Ponuku vystavuje“ (zostaví server stránky Ponuka). */
export type FirmaPonukyUdaje = {
  /** všetky firmy (`firmyNaVyber`) */
  firmy: readonly FirmaNaVyber[]
  /** firma zákazky */
  firmaId: string
  /**
   * uzamknutá verzia: názov firmy, ktorá ponuku vystavila (zo snímky z času odoslania); null = verzia sa kreslí
   * z firmy zákazky
   */
  vystavila: string | null
}

export type FirmaPonukyProps = FirmaPonukyUdaje & {
  zakazkaId: string
  /** verzia riadku zákazky, ktorú stránka načítala (súbežná úprava) */
  verziaRiadku: number
  /** číslo otvorenej verzie – oznam po zmene firmy povie nové číslo ponuky („AB-2026-003/1“) */
  cisloVerzie: number
  /** rola smie meniť zákazku (Admin, Rozpočtár) */
  menit: boolean
  /** oznam do riadku stavu obrazovky („Ponuku vystavuje …“ s „Vrátiť“, chyba) */
  onHlasenie: (h: Hlasenie | null) => void
  /** firma zákazky sa zmenila – prekresliť hlavičku a kontrolu (`router.refresh()`), náhľad načítať znova */
  onZmena: () => void
  className?: string
}

/** Veta s názvom firmy na konci: bodka sa nezdvojí („… s. r. o.“). */
const veta = (text: string) => (text.endsWith('.') ? text : `${text}.`)

/** Text riadku bez výberu: „Ponuku vystavuje: **Firma**“ (Čitateľ) / „Ponuku vystavila: **Firma**“ (odoslaná verzia). */
function Veta({ sloveso, nazov, className }: { sloveso: string; nazov: string; className?: string }) {
  return (
    <p data-rz="firma-ponuky" className={cx('text-[14px] font-semibold text-ink-2', className)}>
      {sloveso}: <span className="font-extrabold text-ink [overflow-wrap:anywhere]">{nazov}</span>
    </p>
  )
}

/**
 * Riadok **Ponuku vystavuje** na Ponuke a v náhľade pre klienta (kolo k9) – iba pri `ukazatVyberFirmy` (dve a viac
 * aktívnych firiem alebo neaktívna firma zákazky):
 * - Admin a Rozpočtár: čipy firiem (`VyberFirmy`), zmena **jedným klikom** bez potvrdzovania → `upravZakazku`
 *   s `firmaId`, oznam „Ponuku vystavuje <firma>. Číslo ponuky je teraz AB-2026-003/1.“ (kolo k10 – číslo z radu
 *   firmy) s „Vrátiť“ (vráti predošlú firmu aj jej číslo s verziou riadku z odpovede), potom `onZmena` (hlavička,
 *   kontrola, súčty a náhľad sa prekreslia);
 * - Len na čítanie: iba veta s názvom firmy;
 * - odoslaná (uzamknutá) verzia: „Ponuku vystavila: <firma zo snímky>“ (zmena firmy zákazky sa týka neodoslaných verzií).
 */
export function FirmaPonuky({ firmy, firmaId, vystavila, zakazkaId, verziaRiadku, cisloVerzie, menit, onHlasenie, onZmena, className }: FirmaPonukyProps) {
  const koren = useRef<HTMLDivElement>(null)
  // vybraná firma hneď po kliku (server ju potvrdí, inak sa vráti); nová firma zo servera (po obnovení) ju prepíše
  const [vybrana, setVybrana] = useState(firmaId)
  const [zoServera, setZoServera] = useState(firmaId)
  if (firmaId !== zoServera) {
    setZoServera(firmaId)
    setVybrana(firmaId)
  }
  const aktualna = useRef(firmaId)
  const verzia = useRef(verziaRiadku)
  const pracuje = useRef(false)
  useEffect(() => {
    verzia.current = Math.max(verzia.current, verziaRiadku)
  }, [verziaRiadku])
  useEffect(() => {
    aktualna.current = firmaId
  }, [firmaId])

  if (vystavila !== null) return firmy.length > 1 ? <Veta sloveso="Ponuku vystavila" nazov={vystavila} className={className} /> : null
  if (!ukazatVyberFirmy(firmy, firmaId)) return null
  const nazov = (id: string) => nazovFirmy(firmy.find((f) => f.id === id) ?? { nazov: '' })
  if (!menit) return <Veta sloveso="Ponuku vystavuje" nazov={nazov(firmaId)} className={className} />

  const zmen = async (novaId: string, vratenie: boolean) => {
    const predosla = aktualna.current
    if (pracuje.current || novaId === predosla) return
    pracuje.current = true
    aktualna.current = novaId
    setVybrana(novaId)
    let v: Awaited<ReturnType<typeof upravZakazku>> | null
    try {
      v = await upravZakazku(zakazkaId, { firmaId: novaId }, verzia.current)
    } catch {
      v = null
    }
    pracuje.current = false
    if (!v?.ok) {
      aktualna.current = predosla
      setVybrana(predosla)
      onHlasenie({ druh: 'chyba', text: v ? v.sprava : 'Firmu sa nepodarilo zmeniť. Skontrolujte pripojenie a skúste to znova.' })
      // konflikt (zákazku medzitým niekto zmenil) – čerstvá verzia riadku a firma zo servera
      if (v && !v.ok && v.dovod === 'konflikt') onZmena()
      return
    }
    verzia.current = v.verziaRiadku
    const cislo = cisloPonukyZakazky(v.cislo, cisloVerzie)
    if (vratenie) {
      onHlasenie({ druh: 'ok', text: `${veta(`Ponuku znova vystavuje ${nazov(novaId)}`)} Číslo ponuky je znova ${cislo}.` })
      // „Vrátiť“ zanikol – focus na vrátenú firmu
      koren.current?.querySelector<HTMLInputElement>(`input[value="${novaId}"]`)?.focus()
    } else {
      onHlasenie({
        druh: 'ok',
        text: `${veta(`Ponuku vystavuje ${nazov(novaId)}`)} Číslo ponuky je teraz ${cislo}.`,
        akcia: { text: 'Vrátiť', onClick: () => void zmen(predosla, true) },
      })
    }
    onZmena()
  }

  return (
    <div ref={koren} data-rz="firma-ponuky" className={className}>
      <VyberFirmy firmy={firmy} value={vybrana} onVyber={(id) => void zmen(id, false)} aktualnaId={firmaId} rozlozenie="riadok" />
    </div>
  )
}
