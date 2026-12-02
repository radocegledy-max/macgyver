'use client'

import Link from 'next/link'
import { cloneElement, isValidElement, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { OznamUkladania, RiadokUlozenia } from './PasUkladania'

/** Čin v spodnej lište: odkaz (`href`) alebo tlačidlo (`onClick`). */
export type CinListy = {
  /** text tlačidla (predvolene „Späť“ / „Ďalej“) – hlavné s názvom toho, čo nasleduje („Ďalej: Výmery“) */
  text?: ReactNode
  href?: string
  onClick?: () => void
  disabled?: boolean
  /** `data-rz` pre testy */
  rz?: string
}

export type SpodnaListaProps = {
  /** vpravo pred hlavným tlačidlom: krok dozadu (tiché tlačidlo) */
  spat?: CinListy
  /**
   * vľavo: jeden riadok stavu (živá oblasť – čítačka zmenu oznámi), napr. „<strong>2 položky</strong> · <strong>479,02 €</strong>“.
   * Veta je tichá (`ink-2`) ako popis, tmavé sú iba čísla v `strong`. Môže obsahovať aj tiché odkazy skoku („2 bez ceny“)
   * a druhý tichý riadok (interné údaje).
   */
  stav?: ReactNode
  /** tichý popis pred stavom (`ink-2`), napr. „V tomto konfigurátore“, „Vybrané:“ */
  popisStavu?: ReactNode
  /**
   * hneď za stavom, mimo jeho živej oblasti: tichý čin k stavu (`ODKAZ_STAVU`, napr. „Zrušiť výber“ v kroku 1); na
   * mobile sa môže zalomiť pod stav. Obrazovka, ktorej čin niekedy zmizne, dá vtedy `null` (rozloženie aj živá oblasť
   * stavu ostanú tie isté)
   */
  cinStavu?: ReactNode
  /**
   * nad riadkom lišty: oznam po okamžitom čine s „Vrátiť“ (`RiadokStavu` – živá oblasť ostáva v DOM aj bez hlášky,
   * `data-rz="oznam-listy"`); neuvedené = obrazovka oznam nemá. Hláška obchodu (konflikt, oznam s Vrátiť) má prednosť
   * a nad ňou je tichý stav ukladania (`RiadokUlozenia`, `OznamUkladania` – kolo k23 a-A2, a-A3)
   */
  oznam?: Hlasenie | null
  /** vpravo: jediné hlavné tlačidlo (48 px, plný akcent, šípka) – „Ďalej: Ostatné práce“, „Ďalej: Ponuka“ */
  dalej?: CinListy
}

/**
 * Tichý odkaz v riadku stavu (skok na položku bez ceny, prirážka, „Zrušiť výber“): podčiarknutý text `ink-2`, cieľ
 * dotyku 44 px bez zvýšenia riadku.
 */
export const ODKAZ_STAVU =
  '-my-3 inline-flex min-h-11 items-center rounded-lg px-1 align-baseline font-semibold text-ink-2 underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2 hover:text-ink'

/** Späť: tiché tlačidlo 44 px (predloha `.ob` bez rámika). */
const SPAT = buttonClass({ variant: 'quiet', className: 'text-ink' })

/**
 * Lišta zúžená otvoreným panelom Agent pri 768 – 1 023 px (obsah 396 – 551 px – `RamAplikacie`, kolo k18 R5): stav nad
 * tlačidlami ako na mobile, inak by sa stav lámal po slovách vedľa tlačidiel.
 */
const UZKA = {
  riadok: 'md:max-lg:group-data-[agent=otvoreny]/ram:flex-wrap',
  stav: 'md:max-lg:group-data-[agent=otvoreny]/ram:basis-full',
  tlacidla: 'md:max-lg:group-data-[agent=otvoreny]/ram:w-full',
  hlavne: 'md:max-lg:group-data-[agent=otvoreny]/ram:flex-1',
}

const DALEJ = 'Ďalej'

/**
 * „Ďalej: Murovanie a omietky“ → pod 768 px viditeľné iba „Ďalej“ (kolo k19 C4 – na mobile sa inak skracoval bodkami),
 * celý text je prístupný názov tlačidla (`nazov`); od 768 px bez zmeny. Text alebo prvok s textom (obal so skrátením
 * z lišty Skladania) – iný obsah ostáva, ako je (bez `nazov`).
 */
function skratDalej(n: ReactNode): { obsah: ReactNode; nazov?: string } {
  if (typeof n === 'string') {
    if (!n.startsWith(`${DALEJ}: `)) return { obsah: n }
    // jeden obal: tlačidlo je flex s medzerou medzi deťmi – bez neho by od 768 px stálo „Ďalej : Výmery“ (fáza C k19)
    return {
      obsah: (
        <span>
          {DALEJ}
          <span className="max-md:hidden">{n.slice(DALEJ.length)}</span>
        </span>
      ),
      nazov: n,
    }
  }
  if (isValidElement<{ children?: ReactNode }>(n) && typeof n.props.children === 'string') {
    const s = skratDalej(n.props.children)
    if (s.nazov !== undefined) return { obsah: cloneElement(n, undefined, s.obsah), nazov: s.nazov }
  }
  return { obsah: n }
}

function Cin({ cin, hlavny, nazov, children }: { cin: CinListy; hlavny: boolean; nazov?: string; children: ReactNode }) {
  const trieda = hlavny ? buttonClass({ variant: 'primary', size: 'lg', className: cx('max-md:flex-1', UZKA.hlavne) }) : SPAT
  if (cin.href !== undefined && !cin.disabled)
    return (
      <Link href={cin.href} data-rz={cin.rz} onClick={cin.onClick} aria-label={nazov} className={trieda}>
        {children}
      </Link>
    )
  return (
    <button type="button" data-rz={cin.rz} onClick={cin.onClick} disabled={cin.disabled} aria-label={nazov} className={trieda}>
      {children}
    </button>
  )
}

/**
 * Spodná lišta krokov 1 – 3 (Vzhľad B §3, predloha `footer`): lepkavá na spodku okna, priesvitná Apple plocha, linka nad ňou; nad riadkom
 * lišty stav ukladania a hláška obchodu na každej šírke („Neuložené (3) – bez pripojenia · Skúsiť znova“, konflikt –
 * kolo k23 a-A2, a-A3) alebo oznam obrazovky; vľavo stav
 * („V tomto konfigurátore **2 položky** · **479,02 €**“), vpravo tiché **Späť** a hlavné tlačidlo s názvom toho, čo
 * nasleduje (**Ďalej: Ostatné práce**). Na mobile je stav nad tlačidlami (celá šírka), pod ním Späť a hlavné tlačidlo
 * iba „Ďalej“ (celý text ostáva prístupným názvom – `skratDalej`).
 *
 * Použitie: obrazovka ju vloží ako **posledný prvok za svoj obsah, mimo obalu `Stranka`** (lišta má plnú šírku
 * stĺpca obsahu a vnútri ten istý obal ako `Stranka`) – napr. `<><Stranka>…</Stranka><SpodnaLista …/></>`. Lepí sa
 * k spodku okna, kým je obsah stránky vo výreze; na konci stránky stojí pod obsahom (nič neprekryje). Prvok, ktorý
 * dostane focus Tabom, sa neschová pod ňu (`scroll-padding-bottom` v globals.css podľa `data-rz="spodna-lista"`).
 *
 * ```tsx
 * <SpodnaLista spat={{ href: '/' }} stav="Výmery môžete doplniť aj neskôr" dalej={{ text: 'Ďalej: Skladanie', href: skladanie }} />
 * <SpodnaLista popisStavu="V tomto konfigurátore" stav={<><strong>2 položky</strong> · <strong className="text-base">479,02 €</strong></>}
 *   spat={{ onClick: predosly }} dalej={{ text: 'Ďalej: Ostatné práce', onClick: dalsi }} />
 * ```
 */
export function SpodnaLista({ spat, stav, popisStavu, cinStavu, oznam, dalej }: SpodnaListaProps) {
  const textDalej = skratDalej(dalej?.text ?? DALEJ)
  // veta stavu je tichá ako popis (`ink-2`); tmavé sú iba zvýraznené čísla (`strong`)
  const riadokStavu = (
    <p role="status" data-rz="stav-listy" className={cx('min-w-0 text-[14px] font-medium text-ink-2 num [&_strong]:text-ink', cinStavu === undefined && cx('basis-full md:basis-auto', UZKA.stav))}>
      {popisStavu && <span>{popisStavu} </span>}
      {stav}
    </p>
  )
  return (
    <section aria-label="Postup v kroku" data-rz="spodna-lista" className="sticky bottom-0 z-30 mt-auto border-t border-line sklo pb-[env(safe-area-inset-bottom)]">
      {/* tichý stav ukladania (kolo k23 a-A2) – bez neho prázdny, nezaberá miesto */}
      <div data-rz="ulozenie-listy" className="flex w-full max-w-[80rem] px-4 md:px-6 lg:px-10">
        <RiadokUlozenia />
      </div>
      {/* flex: box oznamu je široký ako jeho text (Vrátiť hneď za ním), na mobile najviac cez celú šírku; hláška obchodu
          (konflikt, oznam s Vrátiť – kolo k23 a-A3) má prednosť pred oznamom obrazovky */}
      <div data-rz="oznam-listy" className="flex w-full max-w-[80rem] px-4 has-[p]:pt-1 md:px-6 lg:px-10">
        <OznamUkladania oznam={oznam ?? null} />
      </div>
      <div className={cx('flex w-full max-w-[80rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:min-h-[76px] md:flex-nowrap md:px-6 md:py-3.5 lg:px-10', UZKA.riadok)}>
        {cinStavu === undefined ? (
          riadokStavu
        ) : (
          <div className={cx('flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-2 text-[14px] md:basis-auto', UZKA.stav)}>
            {riadokStavu}
            {cinStavu}
          </div>
        )}
        <div className={cx('ml-auto flex w-full items-center justify-end gap-2 md:w-auto md:shrink-0', UZKA.tlacidla)}>
          {spat && (
            <Cin cin={spat} hlavny={false}>
              {spat.text ?? 'Späť'}
            </Cin>
          )}
          {dalej && (
            <Cin cin={dalej} hlavny nazov={textDalej.nazov}>
              {textDalej.obsah}
              <Icon name="sipkaVpravo" size={16} strokeWidth={2.4} />
            </Cin>
          )}
        </div>
      </div>
    </section>
  )
}
