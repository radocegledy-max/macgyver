import { useId, type FormEventHandler, type HTMLAttributes, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { BoxTabulky as BoxTabulkyB, TABULKA as TABULKA_B } from '@/components/ui/Tabulka'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { Zaskrtnutie as ZaskrtnutieB } from '@/components/ui/Zaskrtnutie'

/**
 * Spoločné prvky obrazoviek Správy vo Vzhľade B (§2, §4.7 – ten istý systém ako predloha skladania). `TABULKA`,
 * `BoxTabulky` a `Zaskrtnutie` sú tenké obaly prvkov z `components/ui` (Tabulka, Zaskrtnutie) s doterajším API Správy –
 * vzhľad je jeden v celej aplikácii. Časť stránky
 * s nadpisom 18 px / 800, tabuľka v boxe (biela plocha, rámik 1 px, polomer 12 px, hlavička `hlavicka` so štítkami
 * 11 px / 800 verzálkami, riadky s oddeľovačom `line-2`, čísla vpravo; široká tabuľka sa posúva vo vlastnom boxe),
 * formulár v boxe so štítkami nad poľami a pätkou (Uložiť · Neuložené zmeny · stav), zaškrtnutie s vetou a prázdny
 * stav ako tichý box (`TichyBlok`). Polia sú `Pole`, `VyberPola`, `TextovePole` z components/ui.
 *
 * ```tsx
 * <CastSpravy nadpis="Spoločné prirážky a DPH" popis="Platia pre nové zákazky.">
 *   <FormularSpravy onSubmit={…} aria-label="…">
 *     <div className="grid gap-5 sm:grid-cols-3">…polia…</div>
 *     <PataFormulara tlacidlo="Uložiť" hlasenie={h} zmenene={z} variant="secondary" />
 *   </FormularSpravy>
 * </CastSpravy>
 * <BoxTabulky nazov="Tabuľka dodávateľov" minSirka={720} pata={<…stránkovanie…/>}>
 *   <table className={TABULKA.tabulka}>
 *     <thead><tr><th scope="col" className={TABULKA.hlavicka}>Dodávateľ</th>…</tr></thead>
 *     <tbody><tr className={TABULKA.riadok}><td className={TABULKA.bunka}>…</td></tr></tbody>
 *   </table>
 * </BoxTabulky>
 * ```
 */

// ---------------------------------------------------------------------------------------------------------------
// Časť stránky
// ---------------------------------------------------------------------------------------------------------------

/** Nadpis časti stránky (18 px / 800 – o stupeň pod nadpisom obrazovky 30 px). */
export const NADPIS_CASTI = 'text-lg font-extrabold leading-7 tracking-[-0.01em] text-ink'

export type CastSpravyProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** nadpis časti (h2, 18 px / 800) */
  nadpis: ReactNode
  /** jedna veta pod nadpisom */
  popis?: ReactNode
  /** tlačidlá vpravo od nadpisu (na mobile pod ním) */
  akcie?: ReactNode
  /** úroveň nadpisu – v paneli alebo záložke `h3` */
  uroven?: 2 | 3
  children?: ReactNode
}

/**
 * Časť stránky Správy: nadpis (18 px / 800), voliteľná veta a obsah – box formulára (`FormularSpravy`), tabuľky
 * (`BoxTabulky`) alebo tichý box (`TichyBlok`). Časti za sebou oddeľuje medzera 40 px (prvá bez nej).
 */
export function CastSpravy({ nadpis, popis, akcie, uroven = 2, children, className, ...rest }: CastSpravyProps) {
  const id = useId()
  const Nadpis = uroven === 2 ? 'h2' : 'h3'
  return (
    <section aria-labelledby={`${id}-n`} className={cx('mt-10 scroll-mt-24 first:mt-0', className)} {...rest}>
      <div className={cx(akcie !== undefined && 'flex flex-wrap items-end justify-between gap-x-6 gap-y-3')}>
        <div className="min-w-0 max-w-3xl">
          <Nadpis id={`${id}-n`} className={NADPIS_CASTI}>
            {nadpis}
          </Nadpis>
          {popis && <p className="mt-1 text-[13px] font-medium text-ink-2">{popis}</p>}
        </div>
        {akcie !== undefined && <div className="flex flex-wrap items-center gap-2">{akcie}</div>}
      </div>
      {children !== undefined && <div className="mt-3.5">{children}</div>}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Tabuľka
// ---------------------------------------------------------------------------------------------------------------

/**
 * Triedy tabuliek Správy (`<table>` v `BoxTabulky`) – `TABULKA` z `components/ui/Tabulka` (predloha) pre bunky
 * `<th>` / `<td>` (štítok stĺpca s odsadením ako `TabulkaStlpec`, bunka ako `TabulkaBunka`): hlavička
 * `hlavicka` so štítkami 11 px / 800 verzálkami a linkou pod sebou, riadky s oddeľovačom `line-2`, bunky 16 / 20 px
 * od okraja boxu, čísla vpravo tabulárnymi číslicami. Stĺpec čísel dostane v hlavičke aj v bunke `text-right`.
 */
export const TABULKA = {
  /** `<table>` (zarovnanie vľavo dedia aj štítky stĺpcov) */
  tabulka: 'w-full border-collapse text-left text-base',
  /** `<th scope="col">` v hlavičke */
  hlavicka: cx(TABULKA_B.hlavicka, 'whitespace-nowrap px-4 py-2.5 align-middle font-extrabold first:pl-5 last:pr-5'),
  /** riadok tela (oddeľovač nad ním, prvý v `tbody` bez neho) */
  riadok: TABULKA_B.riadok,
  /** bunka tela */
  bunka: TABULKA_B.bunka,
  /** bunka s ovládacím prvkom 44 px (pole v riadku, čin riadku) – menšie zvislé odsadenie, riadok má okolo 60 px */
  bunkaOvladaca: 'px-4 py-2 align-middle first:pl-5 last:pr-5',
  /** číselná bunka (vpravo, tabulárne číslice, bez zalomenia) */
  cislo: TABULKA_B.cislo,
  /** vybraný (označený) riadok – plocha `vybrany` */
  vybrany: TABULKA_B.vybrany,
  /** celý riadok je čin (otvorí panel) – plocha pri prejdení myšou; čin riadku má `RIADOK_CIN` (components/ui/Tabulka) */
  aktivny: cx(TABULKA_B.aktivny, 'relative'),
  /** podfarbený riadok skupiny (konfigurátor · sekcia) cez celú šírku tabuľky – linka `line` nad ním */
  skupina: 'border-t border-line bg-hlavicka text-left',
} as const

export type BoxTabulkyProps = HTMLAttributes<HTMLDivElement> & {
  /** prístupný názov posuvnej oblasti (napr. „Tabuľka položiek cenníka“) */
  nazov: string
  children: ReactNode
  /** najmenšia šírka obsahu – pod ňou sa tabuľka posúva vo vlastnom boxe (px) */
  minSirka?: number
  /** pätka boxu pod tabuľkou (stránkovanie, tiché činy) – neposúva sa s tabuľkou */
  pata?: ReactNode
}

/**
 * Box tabuľky Správy = `BoxTabulky` z components/ui (predloha `.box`: biela plocha, rámik 1 px, polomer 12 px,
 * vodorovný posun vo vlastnom boxe, `pata` pod tabuľkou) s posuvnou oblasťou ako zastávkou klávesu Tab s názvom
 * (`zastavka` = `nazov`, `role="region"`, WCAG 2.1.1). Pri focuse oblasti dostane obrys celý box (vnútri by ho orezal
 * polomer). Box je `relative` – texty `sr-only` (absolútne) v bunkách stránku nerozťahujú.
 */
export function BoxTabulky({ nazov, children, minSirka, pata, className, ...rest }: BoxTabulkyProps) {
  return (
    <BoxTabulkyB
      zastavka={nazov}
      minSirka={minSirka}
      pata={pata}
      className={cx(
        'relative has-[>[role=region]:focus-visible]:outline-2 has-[>[role=region]:focus-visible]:outline-offset-2 has-[>[role=region]:focus-visible]:outline-focus',
        className,
      )}
      {...rest}
    >
      {children}
    </BoxTabulkyB>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Formulár
// ---------------------------------------------------------------------------------------------------------------

export type ZaskrtnutieProps = {
  popis: ReactNode
  /** veta pod popisom (`aria-describedby`) */
  napoveda?: ReactNode
  checked: boolean
  onChange: (zapnute: boolean) => void
  disabled?: boolean
  className?: string
  rz?: string
}

/**
 * Zaškrtnutie s viditeľným popisom 14 px / 700 a tichou vetou pod ním: `Zaskrtnutie` z components/ui (22 px, cieľ
 * dotyku 44 px) a vedľa neho štítok (`label for` – klik naň prepne, je to prístupný názov) s vetou ako
 * `aria-describedby`. Štvorec stojí na ľavej línii polí formulára.
 */
export function Zaskrtnutie({ popis, napoveda, checked, onChange, disabled, className, rz }: ZaskrtnutieProps) {
  const id = useId()
  return (
    <div className={cx('flex gap-1.5', className)} data-rz={rz}>
      <ZaskrtnutieB
        id={id}
        // prístupný názov dáva viditeľný štítok (aria-labelledby má prednosť pred aria-label)
        popis={typeof popis === 'string' ? popis : ''}
        aria-labelledby={`${id}-l`}
        aria-describedby={napoveda ? `${id}-n` : undefined}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="-ml-[11px]"
      />
      <span className="min-w-0 py-2.5">
        <label id={`${id}-l`} htmlFor={id} className="block text-base font-bold leading-6 text-ink">
          {popis}
        </label>
        {napoveda && (
          <span id={`${id}-n`} className="mt-0.5 block text-[13px] font-medium text-ink-2">
            {napoveda}
          </span>
        )}
      </span>
    </div>
  )
}

export type PataFormularaProps = {
  /** text hlavného tlačidla (Uložiť …) */
  tlacidlo: ReactNode
  hlasenie: Hlasenie | null
  /** formulár má neuložené zmeny */
  zmenene?: boolean
  /** ďalšie tlačidlá vedľa (Vrátiť, Zrušiť) */
  dalsie?: ReactNode
  /** vzhľad tlačidla – v Správe najčastejšie vedľajšie (hlavné plné je jedno na obrazovke) */
  variant?: 'primary' | 'secondary'
}

/**
 * Pätka formulára: Uložiť, „Neuložené zmeny“ (bodka upozornenia) a riadok stavu. V `FormularSpravy` je to pätka
 * boxu – linka `line-2` nad ňou cez celú šírku boxu, ako pätka tabuľky v predlohe. Tlačidlo počas ukladania nereaguje.
 */
export function PataFormulara({ tlacidlo, hlasenie, zmenene = false, dalsie, variant = 'primary' }: PataFormularaProps) {
  const pracuje = hlasenie?.druh === 'pracuje'
  return (
    <div data-pata-formulara="" className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          {tlacidlo}
        </Button>
        {dalsie}
        {zmenene && (
          <span className="inline-flex items-center gap-2 text-[13px] font-bold text-warn-ink" data-rz="neulozene">
            <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
            Neuložené zmeny
          </span>
        )}
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}

export type FormularSpravyProps = Omit<HTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
  onSubmit: FormEventHandler<HTMLFormElement>
  children: ReactNode
}

/** Pätka formulára (`PataFormulara`) ako pätka boxu: cez celú šírku boxu, linka nad ňou. */
const PATA_V_BOXE =
  '[&>[data-pata-formulara]]:-mx-5 [&>[data-pata-formulara]]:-mb-5 [&>[data-pata-formulara]]:border-t [&>[data-pata-formulara]]:border-line-2 [&>[data-pata-formulara]]:px-5 [&>[data-pata-formulara]]:py-3 md:[&>[data-pata-formulara]]:-mx-6 md:[&>[data-pata-formulara]]:-mb-6 md:[&>[data-pata-formulara]]:px-6'

/**
 * Formulár Správy v boxe (biela plocha, rámik 1 px, polomer 12 px, odsadenie 20 / 24 px; najviac 768 px), štítky
 * nad poľami, bez natívnej validácie (hlášky pri poliach). `PataFormulara` ako posledné dieťa je pätka boxu.
 */
export function FormularSpravy({ className, children, ...rest }: FormularSpravyProps) {
  return (
    <form noValidate className={cx('max-w-3xl rounded-card bg-card p-5 ramik md:p-6', PATA_V_BOXE, className)} {...rest}>
      {children}
    </form>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Prázdny stav
// ---------------------------------------------------------------------------------------------------------------

/** Prázdny stav ako tichý box (`TichyBlok`): tučná veta, tichý text a voliteľne činy. */
export function PrazdnySpravy({ nadpis, text, children, className, rz }: { nadpis?: ReactNode; text?: ReactNode; children?: ReactNode; className?: string; rz?: string }) {
  return (
    <TichyBlok role="status" className={className} data-rz={rz}>
      {nadpis && <p className="font-extrabold text-ink">{nadpis}</p>}
      {text && <p className={cx('text-[13px] font-medium text-ink-2', nadpis ? 'mt-1' : undefined)}>{text}</p>}
      {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
    </TichyBlok>
  )
}
