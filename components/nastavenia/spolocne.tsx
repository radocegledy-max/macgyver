import { useId, type HTMLAttributes, type ReactNode, type Ref } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'

/**
 * Spoločné prvky nastavovacích obrazoviek (Firma a ponuka, AI, nastavenie konfigurátora, Môj účet, sprievodca) vo
 * Vzhľade B (§2, §4.7, §4.8) – v tom istom systéme ako spoločné prvky Správy (`components/sprava/prvky.tsx`):
 * **časť s boxom** (nadpis časti 18 px / 800 a tichá veta nad boxom, box = biela plocha, rámik 1 px, polomer 12 px),
 * jeho telo (odsadenie 20 px) a **pätka formulára** (linka `line-2` cez celú šírku boxu, Uložiť vľavo, „Neuložené
 * zmeny“, riadok stavu), riadok „popis – hodnota“ a tiché upozornenie. Polia sú `Pole` / `TextovePole` / `VyberPola`
 * z components/ui (štítok nad poľom). Široké obrazovky dávajú vedľajšie časti do úzkeho stĺpca vpravo
 * (`STLPCE_NASTAVENI`, ako Ponuka od 1 280 px).
 *
 * ```tsx
 * <BoxCasti id="udaje-firmy" nadpis="Údaje firmy" popis="Hlavička a päta každej ponuky.">
 *   <form aria-label="Údaje firmy" onSubmit={…}>
 *     <TeloBoxu className="grid gap-5">…polia…</TeloBoxu>
 *     <PataBoxu tlacidlo="Uložiť údaje firmy" hlasenie={h} zmenene={z} />
 *   </form>
 * </BoxCasti>
 * ```
 */

/**
 * Tabuľka s ponukou ⋯ v riadkoch (Konfigurátory, Používatelia) – vzhľad `components/ui/Tabulka`, ale **bez orezania
 * boxu**: ponuka ⋯ posledných riadkov presahuje pod box (box s `overflow-hidden` by ju orezal). Rámik je skutočný
 * (plochy riadkov ho neprekryjú), hlavička má zaoblené horné rohy, oddeľovače sú na bunkách (`border-separate`).
 * Široké stĺpce sa pod 768 / 1 024 px skrývajú a ich údaj ide pod názov (tabuľka sa neposúva).
 */
export const TABULKA_S_PONUKOU = {
  box: 'rounded-card border border-line bg-card',
  tabulka: 'w-full border-separate border-spacing-0 text-left',
  /** `th scope="col"` */
  stlpec: 'border-b border-line bg-hlavicka px-4 py-2.5 stitok-stlpca text-ink-2 first:rounded-tl-[11px] first:pl-5 last:rounded-tr-[11px] last:pr-5',
  /** `td` / `th scope="row"` – oddeľovač nad riadkom okrem prvého */
  bunka: 'border-t border-line-2 px-4 py-3 align-middle first:pl-5 last:pr-5 [thead+tbody>tr:first-child>&]:border-t-0',
  /** posledný riadok – spodné rohy plochy (vybraný, neaktívny riadok) */
  posledny: '[tbody:last-child>tr:last-child>&:first-child]:rounded-bl-[11px] [tbody:last-child>tr:last-child>&:last-child]:rounded-br-[11px]',
} as const

/** Hlavný a úzky vedľajší stĺpec nastavovacej obrazovky (od 1 280 px vedľa seba, inak pod sebou). */
export const STLPCE_NASTAVENI = 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]'

/** Šírka formulárového boxu v jednom stĺpci (polia nie sú cez celú šírku obsahu). */
export const SIRKA_FORMULARA = 'max-w-[760px]'

export type BoxCastiProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** nadpis časti (18 px / 800) – zároveň prístupný názov sekcie */
  nadpis: ReactNode
  /** jedna tichá veta pod nadpisom */
  popis?: ReactNode
  /** vpravo od nadpisu (prepínač, vedľajšie tlačidlo); na úzkej obrazovke pod ním */
  akcie?: ReactNode
  /** úroveň nadpisu (v záložke alebo pod `h2` obrazovky `h3`) */
  uroven?: 2 | 3
  /** obsah boxu: `TeloBoxu` (+ `PataBoxu`), tabuľka od okraja po okraj alebo formulár s nimi; bez neho iba nadpis */
  children?: ReactNode
  ref?: Ref<HTMLElement>
}

/**
 * Časť nastavení: nadpis (18 px / 800), tichá veta a akcie nad boxom, pod nimi box s obsahom. Box obsah orezáva do
 * polomeru (hlavička tabuľky hore, pätka dole) – ponuky ⋯ do neho nedávaj (`TABULKA_S_PONUKOU` je samostatný box).
 * Obsah dodáva vlastné odsadenie (`TeloBoxu`), aby tabuľka a pätka formulára išli od okraja po okraj boxu.
 */
export function BoxCasti({ nadpis, popis, akcie, uroven = 2, children, className, ref, ...rest }: BoxCastiProps) {
  const id = useId()
  const Nadpis = uroven === 2 ? 'h2' : 'h3'
  return (
    <section ref={ref} aria-labelledby={`${id}-n`} className={cx('min-w-0 scroll-mt-24', className)} {...rest}>
      <div className={cx(akcie !== undefined && 'flex flex-wrap items-end justify-between gap-x-6 gap-y-3')}>
        <div className="min-w-0 max-w-3xl">
          <Nadpis id={`${id}-n`} className="text-lg font-extrabold leading-7 tracking-[-0.01em] text-ink">
            {nadpis}
          </Nadpis>
          {popis && <p className="mt-1 text-[13px] font-medium text-ink-2">{popis}</p>}
        </div>
        {akcie !== undefined && <div className="flex flex-wrap items-center gap-2">{akcie}</div>}
      </div>
      {children !== undefined && <div className="mt-3.5 overflow-hidden rounded-card border border-line bg-card">{children}</div>}
    </section>
  )
}

const ODSADENIE_HORE = { 0: 'pt-0', 2: 'pt-2', 3: 'pt-3', 4: 'pt-4', 5: 'pt-5' } as const

export type TeloBoxuProps = HTMLAttributes<HTMLDivElement> & {
  /** odsadenie hore v jednotkách 4 px (predvolene 20 px) */
  hore?: keyof typeof ODSADENIE_HORE
  /** odsadenie dole 20 px (bez neho 0 – pod telom je ďalšia časť boxu) */
  dole?: boolean
}

/**
 * Telo boxu časti: odsadenie 20 px. Zvislé odsadenie sa mení iba cez `hore` a `dole` (`cx` triedy nenahrádza –
 * `className` je iba na doplnky ako mriežka alebo šírka).
 */
export function TeloBoxu({ hore = 5, dole = true, className, ...rest }: TeloBoxuProps) {
  return <div className={cx('px-5', ODSADENIE_HORE[hore], dole ? 'pb-5' : 'pb-0', className)} {...rest} />
}

export type PataBoxuProps = {
  /** text tlačidla uloženia (Uložiť …) */
  tlacidlo: ReactNode
  hlasenie: Hlasenie | null
  /** formulár má neuložené zmeny – tlačidlo je vtedy hlavné (akcent), inak vedľajšie */
  zmenene?: boolean
  /** ďalšie tlačidlá vedľa (Zrušiť) */
  dalsie?: ReactNode
  className?: string
}

/**
 * Pätka formulára v boxe časti (ako `PataFormulara` Správy): linka `line-2` cez celú šírku boxu, Uložiť vľavo (počas
 * ukladania nereaguje), „Neuložené zmeny“ s bodkou upozornenia a riadok stavu. Uložiť je **hlavné tlačidlo iba vtedy,
 * keď je čo uložiť** – na obrazovke s viacerými formulármi tak nie sú dve hlavné tlačidlá naraz (§2: najviac jedno).
 */
export function PataBoxu({ tlacidlo, hlasenie, zmenene = false, dalsie, className }: PataBoxuProps) {
  const pracuje = hlasenie?.druh === 'pracuje'
  return (
    <div className={cx('border-t border-line-2 px-5 py-3', className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" variant={zmenene ? 'primary' : 'secondary'} size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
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

/** Riadok „popis – hodnota“ (stav AI, súhrny) s linkou pod sebou. */
export function RiadokUdaja({ popis, children, className }: { popis: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-3 last:border-b-0', className)}>
      <dt className="text-sm text-ink-2">{popis}</dt>
      <dd className="text-[15px] font-semibold text-ink">{children}</dd>
    </div>
  )
}

/** Tiché upozornenie (chýbajúce údaje firmy, AI vypnutá) – plocha upozornenia, tmavý text. */
export function Upozornenie({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-warn-soft px-4 py-3 text-[14px] font-medium text-warn-ink', className)}>{children}</div>
}
