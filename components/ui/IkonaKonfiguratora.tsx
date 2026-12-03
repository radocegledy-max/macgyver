import { ikonaModulu, POCET_IKON_MODULOV } from '@/lib/assety'
import { cx } from './cx'

export type VelkostIkonyKonfiguratora = 'xs' | 'sm' | 'md' | 'lg'

export type IkonaKonfiguratoraProps = {
  /** Číslo konfigurátora 1–18 (mapuje sa na `/assets/ikony/ikona-NN.webp` zo starého MacGyvera). */
  cislo: number
  /** Veľkosť rámu ilustrácie: `xs` 24 px (bočný panel, čipy), `sm` 32 px (ponuka, plán), `md` 38 px (zoznam), `lg` 52 px (hlavička). */
  velkost?: VelkostIkonyKonfiguratora
  /** Na aktívnej akcentovej ploche (napr. aktívna položka bočného panela) dostane svetlý biely podklad, aby 3D ilustrácia svietila. */
  aktivna?: boolean
  /** Na vybranej ploche (`bg-vybrany`) použije čistý biely podklad s jemným akcentovým rámikom. */
  vybrana?: boolean
  /** Tichý stav (vypnutý alebo skrytý konfigurátor). */
  ticha?: boolean
  className?: string
}

const ROZMERY: Record<VelkostIkonyKonfiguratora, { obal: string; obrazok: string; px: number }> = {
  xs: { obal: 'size-6 rounded-[7px] p-0.5', obrazok: 'size-5', px: 20 },
  sm: { obal: 'size-8 rounded-[9px] p-0.5', obrazok: 'size-7', px: 28 },
  md: { obal: 'size-[38px] rounded-[10px] p-1', obrazok: 'size-[30px]', px: 30 },
  lg: { obal: 'size-[52px] rounded-[14px] p-1.5', obrazok: 'size-10', px: 40 },
}

/**
 * Izometrická 3D ilustrácia konfigurátora (1–18) zo starého MacGyvera (`public/assets/ikony/ikona-NN.webp`)
 * zasadená do čistého Apple HIG / Geppetto zaobleného podkladu. Funguje na svetlom, tmavom aj aktívnom akcentovom pozadí.
 * Je čisto vizuálnym doplnkom vedľa názvu konfigurátora (`aria-hidden="true"`, `alt=""`).
 */
export function IkonaKonfiguratora({
  cislo,
  velkost = 'sm',
  aktivna = false,
  vybrana = false,
  ticha = false,
  className,
}: IkonaKonfiguratoraProps) {
  if (!Number.isInteger(cislo) || cislo < 1 || cislo > POCET_IKON_MODULOV) return null
  const r = ROZMERY[velkost]
  const zdroj = ikonaModulu(cislo)
  return (
    <span
      aria-hidden="true"
      data-rz="ikona-konfiguratora"
      data-cislo={cislo}
      className={cx(
        'grid shrink-0 place-items-center border transition-colors duration-150',
        r.obal,
        aktivna
          ? 'border-transparent bg-white/95'
          : vybrana
            ? 'border-accent/25 bg-card'
            : 'border-line/80 bg-card-2',
        ticha && 'opacity-60 saturate-50',
        className,
      )}
    >
      {/* statické 512 px WebP ilustrácie z public/assets/ikony (nie next/image) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={zdroj}
        alt=""
        width={r.px}
        height={r.px}
        loading="lazy"
        decoding="async"
        className={cx(r.obrazok, 'object-contain')}
      />
    </span>
  )
}
