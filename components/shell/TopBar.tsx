'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon } from '@/components/ui/Icon'
import { Kbd } from '@/components/ui/Kbd'
import { TRASY, bezPosunuDokumentu } from '@/lib/moduly'
import { NavPills } from './NavPills'
import { usePaleta } from './PaletaProvider'
import { useUdajeShellu } from './ShellProvider'
import { ThemeToggle } from './ThemeToggle'
import { TotalsMini } from './TotalsMini'

/**
 * Horná lišta (Main:22–65). Rozloženie cez media queries (R25): `md` 768, `lg` 1024, `xl` 1280, `min-[1360px]`
 * namiesto container queries `@tab`, `@desk`, `@min-[1360px]` z prototypu.
 *
 * 390 px: logo, lupa, téma; navigácia v druhom riadku · 768 px: + „Hľadať“ s Ctrl K · 1024 px: + navigácia v lište
 * (Koncept 2: 7 položiek, v dizajne od 768 px) · 1280 px: + zákazka · 1360 px: + mini súčty, „Hľadať“ a „rozpočet“
 * v „Nový rozpočet“ iba pre čítačku (inak sa lišta pri 1 440 px nezmestí). Zákazka sa zúži (názov sa skráti),
 * navigácia ani súčty nie. Bez aktívnej zákazky (prehľad zákaziek pri prázdnej databáze) sa zákazka ani súčty
 * nezobrazia. Na rozcestníku (výber konfigurátora) sú súčty skryté, no držia si miesto – lišta pri prechode
 * rozcestník ↔ konfigurátor neposkočí.
 */
export function TopBar({ sprava, novy = true }: { sprava: boolean; novy?: boolean }) {
  const { zakazka } = useUdajeShellu()
  const { otvor, otvorena } = usePaleta()
  const cesta = usePathname()

  return (
    <header className="sticky top-0 z-50 bg-bg dots">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-4 md:px-6 xl:gap-3 xl:px-10">
        <Link
          href={TRASY.rozcestnik}
          scroll={bezPosunuDokumentu(cesta, TRASY.rozcestnik) ? false : undefined}
          aria-label="rozpočet – späť na rozcestník"
          className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl pr-2"
        >
          <span aria-hidden="true" className="grid grid-cols-2 gap-[3px]">
            <span className="size-[9px] rounded-[3px] bg-stavba" />
            <span className="size-[9px] rounded-[3px] bg-povrchy" />
            <span className="size-[9px] rounded-[3px] bg-interier" />
            <span className="size-[9px] rounded-[3px] bg-rezia" />
          </span>
          <span className="font-display text-[19px] font-bold tracking-tight">rozpočet</span>
        </Link>

        {zakazka && (
          <Link
            href={TRASY.zakazky}
            className="hidden min-h-11 min-w-0 max-w-[250px] items-center gap-1.5 rounded-xl px-2.5 text-[13px] text-ink-2 hover:bg-card xl:flex"
          >
            <span className="truncate font-semibold text-ink">{zakazka.nazov}</span>
            <span className="shrink-0">· verzia {zakazka.verzia}</span>
            {/* verzia iba na čítanie (nad rámec dizajnu): „odoslaná“ / „staršia verzia“ farbou upozornenia */}
            {zakazka.oznacenie && <span className="shrink-0 font-semibold text-warn-ink">· {zakazka.oznacenie}</span>}
          </Link>
        )}

        <NavPills placement="bar" sprava={sprava} novy={novy} />

        <TotalsMini skryte={cesta === TRASY.rozcestnik} />

        <button
          type="button"
          onClick={otvor}
          aria-haspopup="dialog"
          aria-expanded={otvorena}
          aria-keyshortcuts="Control+K Meta+K"
          className="ml-auto flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-card px-3 text-sm text-ink-2 elev-card min-[1360px]:ml-1"
        >
          <Icon name="hladat" />
          {/* od 1 360 px (mini súčty a 7 položiek navigácie) iba lupa a Ctrl K – „Hľadať“ ostáva pre čítačku */}
          <span className="hidden md:inline min-[1360px]:sr-only">Hľadať</span>
          <Kbd className="hidden md:inline">Ctrl K</Kbd>
          <span className="sr-only md:hidden">Hľadať</span>
        </button>

        <ThemeToggle />
      </div>

      <NavPills placement="below" sprava={sprava} novy={novy} />
    </header>
  )
}
