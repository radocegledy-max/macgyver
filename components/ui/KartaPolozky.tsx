import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

export type KartaPolozkyProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** vybraná položka: rámik 2 px akcentom (rozloženie sa neposunie) */
  vybrana?: boolean
  /** obrázok položky (napr. `<NahladObrazka className="h-24 w-full rounded-[10px]" …/>`); `true` = tichá zástupná plocha */
  obrazok?: ReactNode | true
  /** názov položky (600) – nadpis karty, ak je `nadpisUroven` */
  nazov?: ReactNode
  /** úroveň nadpisu názvu (predvolene 3); `null` = obyčajný text */
  nadpisUroven?: 2 | 3 | 4 | null
  /** tichý riadok údajov pod názvom (dodávateľ · rozmer · farba); drží výšku aj prázdny */
  udaje?: ReactNode
  /** štítky vedľa údajov („mimo cenníka“, „z výmery“) */
  stitky?: ReactNode
  /** cena za MJ – veľké číslo (20 px / 700) */
  cena?: ReactNode
  /** jednotka za cenou („m²“) – zobrazí sa ako „ / m²“ */
  jednotka?: ReactNode
  /** tichý riadok tesne pod cenou (napr. interné údaje „nákup 27,68 € · prirážka 20,0 %“) */
  podCenou?: ReactNode
  /** spodok karty (zarovnaný dole): „Pridať“ alebo stepper so sumou riadku a „Upraviť“ */
  children?: ReactNode
  as?: 'div' | 'article' | 'li'
  ref?: Ref<HTMLElement>
}

/**
 * **Doterajší prvok – Vzhľad B ho nahrádza riadok `Tabulka` so `Zaskrtnutie` a `PoleMnozstva`.** Ostáva, kým ho
 * skladanie nevymení.
 *
 * Karta položky (krok 3 Skladanie, predloha `.item` a `.ph`): biela plocha s rámikom 1 px, polomer 14 px, odsadenie
 * 16 px; nahor obrázok alebo zástupná plocha 96 px, pod ním názov, tichý riadok údajov, cena / MJ a dole činy
 * (`children`, prilepené k spodku – karty v rade majú rovnakú výšku). Vybraná = rámik 2 px akcentom.
 * Mriežka kariet: `grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5`.
 *
 * ```tsx
 * <KartaPolozky obrazok nazov="Dlažba" udaje="RAKO · 600 × 600 mm" cena="33,22 €" jednotka="m²" vybrana={q > 0}>
 *   {q > 0 ? <Stepper …/> : <Button variant="secondary" size="md" className="w-full" aria-label="Pridať Dlažba">Pridať</Button>}
 * </KartaPolozky>
 * ```
 */
export function KartaPolozky({
  vybrana = false,
  obrazok,
  nazov,
  nadpisUroven = 3,
  udaje,
  stitky,
  cena,
  jednotka,
  podCenou,
  children,
  as = 'div',
  className,
  ref,
  ...rest
}: KartaPolozkyProps) {
  const Prvok = as as 'div'
  const Nadpis = nadpisUroven ? (`h${nadpisUroven}` as const) : 'div'
  return (
    <Prvok
      ref={ref as Ref<HTMLDivElement> | undefined}
      className={cx('flex flex-col rounded-card bg-card p-4 transition-shadow duration-150', vybrana ? 'ramik-vybrany' : 'ramik', className)}
      {...rest}
    >
      {obrazok === true ? <ZastupnaPlocha /> : obrazok ? <div className="mb-3">{obrazok}</div> : null}
      {nazov !== undefined && <Nadpis className="text-[15px] font-bold leading-snug">{nazov}</Nadpis>}
      {(udaje !== undefined || stitky !== undefined) && (
        <div className="flex min-h-[21px] flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
          {udaje}
          {stitky}
        </div>
      )}
      {cena !== undefined && (
        <p className={cx('mt-2.5 num', podCenou === undefined ? 'mb-3.5' : 'mb-0.5')}>
          <span className="text-lg font-extrabold">{cena}</span>
          {jednotka !== undefined && <span className="text-sm text-ink-2"> / {jednotka}</span>}
        </p>
      )}
      {podCenou !== undefined && <div className="mb-3.5 text-sm text-ink-2 num">{podCenou}</div>}
      {children !== undefined && <div className="mt-auto">{children}</div>}
    </Prvok>
  )
}

/** Tichá zástupná plocha položky bez obrázka (96 px, `card-2`, ikona obrázka) – dekorácia. */
export function ZastupnaPlocha({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cx('mb-3 grid h-24 place-items-center rounded-[10px] bg-card-2 text-ink-3', className)}>
      <Icon name="obrazok" size={28} strokeWidth={1.8} />
    </div>
  )
}
