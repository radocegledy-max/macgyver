'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/Icon'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { TRASY } from '@/lib/moduly'
import type { PohladHlavicky } from '@/lib/pohlady/rozcestnik'
import { ID_NADPISU_MODULU, ModuleHeader } from './ModuleHeader'

export type RamKonfiguratoraProps = {
  /** hlavička modulu (lib/pohlady/rozcestnik: pohladHlavickyModulu / pohladHlavickyZhrnutia) */
  hlavicka: PohladHlavicky
  /** obsah pod hlavičkou: konfigurátor modulu 1–18 (`Konfigurator`) alebo Zhrnutie */
  children: ReactNode
  /** prvky asistenta (panel) – vykreslia sa za obsahom; panel je pevný pri pravom okraji okna */
  plavajuce?: ReactNode
  /** skok na ďalšiu položku s upozornením (štítok stavu v hlavičke modulu ako tlačidlo) */
  naDalsiuSUpozornenim?: () => void
  /** vpravo v riadku s odkazom „Rozcestník“ (pohľad Konfigurátor od 1 280 px: prepínač pohľadu) */
  vpravoHore?: ReactNode
}

/**
 * Spoločný rám konfigurátora 1–18 a Zhrnutia – DOČASNE, kým ďalšia fáza nepostaví krok 3 Skladanie: obyčajná stránka
 * v ráme aplikácie (pod pásom krokov), nie prekrytie nad rozcestníkom – bez zdieľaného prechodu a nábehu (Koncept 3 §5).
 * Odkaz „Rozcestník“ (aj Esc) vedie na krok 1, pod ním hlavička modulu so súčtami a obsah modulu.
 *
 * `data-rz="ovl"` / `"ovl-scroll"` ostávajú na obaloch kvôli starším častiam konfigurátora (súhrn, panel asistenta),
 * ktoré podľa nich hľadajú svoj obal; posúva sa už celé okno. Obal je kontajner (`@container`) – triedy `@tab:` /
 * `@lap:` / `@desk:` v konfigurátore ostávajú platné.
 */
export function RamKonfiguratora({ hlavicka, children, plavajuce, naDalsiuSUpozornenim, vpravoHore }: RamKonfiguratoraProps) {
  const router = useRouter()
  useEsc(true, PRIORITA_ESC.modul, () => router.push(TRASY.rozcestnik))

  return (
    <main data-rz="ovl" aria-labelledby={ID_NADPISU_MODULU} className="@container mx-auto w-full max-w-[1400px] flex-1">
      <div data-rz="ovl-scroll" className="px-4 pb-16 pt-6 @tab:px-6 @desk:px-10">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={TRASY.rozcestnik}
            data-rz="back"
            aria-keyshortcuts="Escape"
            className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-[15px] font-semibold text-ink-2 hover:bg-card-2 hover:text-ink"
          >
            <Icon name="spat" />
            Rozcestník
          </Link>
          {vpravoHore}
        </div>
        <ModuleHeader hlavicka={hlavicka} naDalsiuSUpozornenim={naDalsiuSUpozornenim} />
        {children}
      </div>
      {plavajuce}
    </main>
  )
}
