import Link from 'next/link'

export type SummaryTileProps = {
  href: string
  ikona: string
}

/**
 * Dlaždica-akcia Zhrnutie na konci rozcestníka (DOČASNE – Zhrnutie ako stránka zaniká, Koncept 3 §4.8): tichá plocha,
 * „Súhrn zákazky“, názov a jedna veta. Odkaz s prístupným názvom z viditeľného textu (R44, WCAG 2.5.3).
 */
export function SummaryTile({ href, ikona }: SummaryTileProps) {
  return (
    <div data-bunka className="relative">
      <Link href={href} data-tile="19" className="flex h-full items-center gap-3 rounded-card bg-card-2 p-3 text-left transition-colors duration-150 hover:bg-card-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- ilustrácia z public/assets (R15) */}
        <img data-icon src={ikona} alt="" width={72} height={72} loading="lazy" decoding="async" className="size-[72px] shrink-0 object-contain" />
        <span className="min-w-0">
          <span data-num className="block text-[13px] font-semibold text-ink-2">
            Súhrn zákazky
          </span>
          <span className="block text-[15px] font-semibold">Zhrnutie</span>
          <span className="mt-1 block text-[13px] leading-5 text-ink-2">Celá zákazka po konfigurátoroch a skupinách, DPH a exporty.</span>
        </span>
      </Link>
    </div>
  )
}
