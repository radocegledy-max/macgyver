import type { HTMLAttributes, ReactNode, Ref, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cx } from './cx'

/**
 * Tabuľka Vzhľadu B (§2, §4.1, predloha tabuľky položiek): box (biela plocha, rámik 1 px, polomer 12 px), hlavička
 * `#FAFAFD` so štítkami 11 px / 800 verzálkami a linkou pod sebou, riadky s oddeľovačom `#EEF0F6`, vybraný riadok
 * `#F5F5FF`, čísla vpravo tabulárnymi číslicami, vodorovný posun vo vlastnom boxe (stránka nepretečie).
 *
 * Dve podoby s tými istými triedami:
 *
 * 1. **`<table>`** – komponenty `Tabulka`, `TabulkaHlavicka`, `TabulkaStlpec`, `TabulkaRiadok`, `TabulkaBunka`:
 *
 * ```tsx
 * <Tabulka nazov="Zákazky" minSirka={720} pata={<…tiché činy…/>}>
 *   <TabulkaHlavicka>
 *     <TabulkaStlpec>Zákazka</TabulkaStlpec>
 *     <TabulkaStlpec cislo>Suma bez DPH</TabulkaStlpec>
 *   </TabulkaHlavicka>
 *   <tbody>
 *     <TabulkaRiadok vybrany={v}><TabulkaBunka>…</TabulkaBunka><TabulkaBunka cislo>1 160,83 €</TabulkaBunka></TabulkaRiadok>
 *   </tbody>
 * </Tabulka>
 * ```
 *
 * 2. **mriežka** (CSS grid – riadok s vlastným rozložením stĺpcov, napr. položky v skladaní): `BoxTabulky` + triedy
 *    `TABULKA.hlavicka`, `TABULKA.riadok`, `TABULKA.vybrany`, `TABULKA.cislo` na vlastných `div` riadkoch:
 *
 * ```tsx
 * const STLPCE = 'grid grid-cols-[44px_minmax(0,1fr)_130px_230px_120px] items-center gap-4 px-5'
 * <BoxTabulky minSirka={820} pata={…}>
 *   <div role="row" className={cx(STLPCE, TABULKA.hlavicka, 'py-2.5')}>…</div>
 *   <div role="row" className={cx(STLPCE, TABULKA.riadok, vybrana && TABULKA.vybrany, 'min-h-16 py-2.5')}>…</div>
 * </BoxTabulky>
 * ```
 */
export const TABULKA = {
  /**
   * box okolo tabuľky (posun je vo vnútri – `posun`); rámik je skutočný `border` ako v predlohe – `ramik` (inset tieň)
   * by prekryla plocha hlavičky a vybraného riadku; `relative` – absolútne prvky v posúvanej tabuľke (`sr-only`) inak
   * unikajú z posunu a na mobile rozšíria stránku
   */
  box: 'relative overflow-hidden rounded-card border border-line bg-card',
  /** vodorovný posun vo vlastnom boxe */
  posun: 'overflow-x-auto overscroll-x-contain',
  /** hlavička: plocha `hlavicka`, štítky 11 px / 800 verzálkami, linka pod ňou */
  hlavicka: 'border-b border-line bg-hlavicka stitok-stlpca text-ink-2',
  /** riadok: oddeľovač nad ním (okrem prvého), prechod farby plochy */
  riadok: 'border-t border-line-2 first:border-t-0 transition-colors duration-150',
  /** vybraný riadok (plocha `vybrany`) */
  vybrany: 'bg-vybrany',
  /** riadok, ktorý je celý odkaz / tlačidlo (prejdenie myšou) */
  aktivny: 'hover:bg-pas',
  /** číslo: vpravo, tabulárne číslice, nezalomí sa */
  cislo: 'text-right num whitespace-nowrap',
  /**
   * bunka: odsadenie predlohy (`.gr` 10 × 20 px) a výška riadku aspoň 64 px (`h-16` na bunke = najmenšia výška
   * riadku) – riadok s poľom alebo tlačidlom 44 px aj riadok iba s textom majú v celej aplikácii tú istú výšku
   */
  bunka: 'h-16 px-4 py-2.5 align-middle first:pl-5 last:pr-5',
  /** pätka boxu (tiché činy pod tabuľkou: „+ Vlastná položka“, „Hľadať v celom cenníku“) */
  pata: 'flex flex-wrap gap-1 border-t border-line-2 px-3 py-1.5',
} as const

export type BoxTabulkyProps = HTMLAttributes<HTMLDivElement> & {
  /** najmenšia šírka obsahu – pod ňou sa tabuľka posúva vo vlastnom boxe (px) */
  minSirka?: number
  /** pätka boxu pod tabuľkou (neposúva sa s ňou) */
  pata?: ReactNode
  /**
   * Posúvaný box ako zastávka klávesu Tab s názvom (`role="region"`) – iba pre tabuľku bez ovládacích prvkov, ktorú
   * by inak klávesnicou nebolo možné posunúť (WCAG 2.1.1). Tabuľka s odkazmi alebo tlačidlami ho netreba.
   */
  zastavka?: string
  ref?: Ref<HTMLDivElement>
}

/** Box tabuľky s vodorovným posunom (pre mriežku aj `<table>`). */
export function BoxTabulky({ minSirka, pata, zastavka, className, children, ref, ...rest }: BoxTabulkyProps) {
  return (
    <div ref={ref} className={cx(TABULKA.box, className)} {...rest}>
      <div
        className={TABULKA.posun}
        {...(zastavka ? { role: 'region', 'aria-label': zastavka, tabIndex: 0 } : {})}
      >
        <div style={minSirka ? { minWidth: minSirka } : undefined}>{children}</div>
      </div>
      {pata && <div className={TABULKA.pata}>{pata}</div>}
    </div>
  )
}

export type TabulkaProps = Omit<BoxTabulkyProps, 'children'> & {
  /** prístupný názov tabuľky (`aria-label` na `<table>`) */
  nazov: string
  /** obsah `<table>` (`TabulkaHlavicka`, `tbody`) */
  children: ReactNode
  /** triedy `<table>` */
  triedaTabulky?: string
}

/** `<table>` v boxe tabuľky (`BoxTabulky`) s prístupným názvom. */
export function Tabulka({ nazov, children, triedaTabulky, ...box }: TabulkaProps) {
  return (
    <BoxTabulky {...box}>
      <table aria-label={nazov} className={cx('w-full border-collapse text-left', triedaTabulky)}>
        {children}
      </table>
    </BoxTabulky>
  )
}

/** Hlavička `<table>`: jeden riadok štítkov stĺpcov (`TabulkaStlpec`). */
export function TabulkaHlavicka({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <thead>
      <tr className={cx(TABULKA.hlavicka, className)}>{children}</tr>
    </thead>
  )
}

export type TabulkaStlpecProps = ThHTMLAttributes<HTMLTableCellElement> & {
  /** stĺpec čísel – štítok vpravo */
  cislo?: boolean
}

/** Štítok stĺpca (`th scope="col"`, 11 px / 800 verzálkami). Prázdny stĺpec (zaškrtnutie, ⋯) daj s `<span className="sr-only">`. */
export function TabulkaStlpec({ cislo, className, ...rest }: TabulkaStlpecProps) {
  return <th scope="col" className={cx('px-4 py-2.5 font-extrabold first:pl-5 last:pr-5', cislo && 'text-right', className)} {...rest} />
}

export type TabulkaRiadokProps = HTMLAttributes<HTMLTableRowElement> & {
  /** vybraný riadok – plocha `vybrany` */
  vybrany?: boolean
  /** celý riadok je odkaz / tlačidlo – plocha pri prejdení myšou (čin daj ako `RiadokOdkaz` do prvej bunky) */
  aktivny?: boolean
  ref?: Ref<HTMLTableRowElement>
} & Record<`data-${string}`, string | undefined>

/** Riadok `<table>` s oddeľovačom (`TABULKA.riadok`). */
export function TabulkaRiadok({ vybrany, aktivny, className, ref, ...rest }: TabulkaRiadokProps) {
  return <tr ref={ref} className={cx(TABULKA.riadok, vybrany && TABULKA.vybrany, aktivny && cx(TABULKA.aktivny, 'relative'), className)} {...rest} />
}

export type TabulkaBunkaProps = TdHTMLAttributes<HTMLTableCellElement> & {
  /** číslo – vpravo, tabulárne číslice, bez zalomenia */
  cislo?: boolean
}

/** Bunka `<table>` s odsadením predlohy. */
export function TabulkaBunka({ cislo, className, ...rest }: TabulkaBunkaProps) {
  return <td className={cx(TABULKA.bunka, cislo && TABULKA.cislo, className)} {...rest} />
}

/**
 * Trieda hlavného činu riadku, ktorý má byť **celý klikateľný** (Zákazky): odkaz alebo tlačidlo v prvej bunke dostane
 * neviditeľný `::after` cez celý riadok (`TabulkaRiadok aktivny` je `relative`). Ďalšie ovládacie prvky v riadku (⋯)
 * daj nad neho triedou `TABULKA_NAD_RIADKOM`. Prístupný názov činu = jeho viditeľný text.
 */
export const RIADOK_CIN = "text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[2px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus"

/** Ovládací prvok v celom klikateľnom riadku (⋯) – nad neviditeľnou plochou činu riadku. */
export const TABULKA_NAD_RIADKOM = 'relative z-10'
