'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberFirmy } from '@/components/zakazky/VyberFirmy'
import { upravZakazku } from '@/lib/data/zakazky'
import { nazovFirmy, ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { cisloPonukyZakazky } from '@/lib/klient/zostav'
import { trasaSpravy } from '@/lib/pohlady/sprava'

/** Firma zákazky a firmy na výber pre pás „Dodávateľ ponuky“ (zostaví server stránky Ponuka). */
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
  /** Admin – zobrazí odkaz na číselník firiem */
  admin?: boolean
  /** oznam do riadku stavu obrazovky („Dodávateľ ponuky: …“ s „Vrátiť“, chyba) */
  onHlasenie: (h: Hlasenie | null) => void
  /** firma zákazky sa zmenila – prekresliť hlavičku a kontrolu (`router.refresh()`), náhľad načítať znova */
  onZmena: () => void
  className?: string
}

/** Veta s názvom firmy na konci: bodka sa nezdvojí („… s. r. o.“). */
const veta = (text: string) => (text.endsWith('.') ? text : `${text}.`)

/** Čistý riadok bez prepínania (Čitateľ alebo už odoslaná/uzamknutá verzia ponuky). */
function Veta({ sloveso, nazov, className }: { sloveso: string; nazov: string; className?: string }) {
  return (
    <div
      data-rz="firma-ponuky"
      className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-card bg-card px-4 py-3 text-[14px] font-semibold text-ink-2 ramik', className)}
    >
      <Icon name="domov" size={16} className="shrink-0 text-accent-ink" />
      <span>{sloveso}:</span>
      <span className="font-extrabold text-ink [overflow-wrap:anywhere]">{nazov}</span>
    </div>
  )
}

/**
 * Karta **Dodávateľ ponuky** na Ponuke a v náhľade pre klienta – vždy viditeľná, aby bolo pri každom vystavení ponuky
 * jednoznačné a 1 klikom prepínateľné, ktorá firma ponuku vystavuje:
 * - Admin a Rozpočtár: čipy firiem (`VyberFirmy`), zmena jedným klikom bez potvrdzovania → `upravZakazku`
 *   s `firmaId`, oznam s novým číslom ponuky a „Vrátiť“; pre Admina aj priamy vstup do číselníka firiem;
 * - Len na čítanie: prehľadná karta s názvom dodávateľa ponuky;
 * - odoslaná (uzamknutá) verzia: „Dodávateľ ponuky (vystavila): <firma zo snímky>“.
 */
export function FirmaPonuky({
  firmy,
  firmaId,
  vystavila,
  zakazkaId,
  verziaRiadku,
  cisloVerzie,
  menit,
  admin = false,
  onHlasenie,
  onZmena,
  className,
}: FirmaPonukyProps) {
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

  if (vystavila !== null) return <Veta sloveso="Dodávateľ ponuky (vystavila)" nazov={vystavila} className={className} />
  if (!ukazatVyberFirmy(firmy, firmaId)) return null
  const nazov = (id: string) => nazovFirmy(firmy.find((f) => f.id === id) ?? { nazov: '' })
  if (!menit) return <Veta sloveso="Dodávateľ ponuky" nazov={nazov(firmaId)} className={className} />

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
        text: `${veta(`Dodávateľ ponuky je ${nazov(novaId)}`)} Číslo ponuky je teraz ${cislo}.`,
        akcia: { text: 'Vrátiť', onClick: () => void zmen(predosla, true) },
      })
    }
    onZmena()
  }

  return (
    <div
      ref={koren}
      data-rz="firma-ponuky"
      className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-card bg-card px-4 py-3 ramik', className)}
    >
      <VyberFirmy
        firmy={firmy}
        value={vybrana}
        onVyber={(id) => void zmen(id, false)}
        aktualnaId={firmaId}
        rozlozenie="riadok"
        popis="Dodávateľ ponuky"
      />
      {admin && (
        <Link
          href={trasaSpravy('firma')}
          className="ml-auto inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-accent-soft"
        >
          <span>Číselník firiem</span>
          <Icon name="chevron" size={14} strokeWidth={2.4} />
        </Link>
      )}
    </div>
  )
}
