'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/cx'
import { TRASY, bezPosunuDokumentu } from '@/lib/moduly'

type Polozka = {
  text: string
  /** časť textu, ktorá sa od 1 360 px (lišta s mini súčtami) skryje vizuálne – čítačka ju prečíta ďalej */
  skrat?: string
  href: string
  aktivna: (cesta: string) => boolean
  /** `sprava` = iba rola, ktorá vidí Správu; `novy` = iba rola, ktorá smie zakladať zákazky (nie Len na čítanie) */
  iba?: 'sprava' | 'novy'
}

const podTrasou = (trasa: string) => (c: string) => c === trasa || c.startsWith(`${trasa}/`)

/**
 * Obrazovky v poradí dizajnu (Main:1476) doplnené o Ponuku a Správu (Koncept 2 §4, §5). „Rozcestník“ je aktívny iba
 * bez otvoreného modulu; „Správa“ vidí iba rola, ktorá vidí aspoň jednu obrazovku Správy (lib/pohlady/sprava.ts).
 */
export const POLOZKY_NAVIGACIE: readonly Polozka[] = [
  { text: 'Rozcestník', href: TRASY.rozcestnik, aktivna: (c) => c === TRASY.rozcestnik },
  { text: 'Výmery', href: TRASY.vymery, aktivna: (c) => c === TRASY.vymery },
  { text: 'Zhrnutie', href: TRASY.zhrnutie, aktivna: (c) => c === TRASY.zhrnutie },
  { text: 'Ponuka', href: TRASY.ponuka, aktivna: podTrasou(TRASY.ponuka) },
  { text: 'Zákazky', href: TRASY.zakazky, aktivna: podTrasou(TRASY.zakazky) },
  { text: 'Správa', href: TRASY.sprava, aktivna: podTrasou(TRASY.sprava), iba: 'sprava' },
  // jeden vstup pre novú zákazku: formulár na Prehľade zákaziek (prázdna, zo vzoru, z Excelu, s AI sprievodcom);
  // aktívna aj v sprievodcovi, ktorý je jedným zo zdrojov
  { text: 'Nová', skrat: ' zákazka', href: TRASY.novaZakazka, aktivna: (c) => c === TRASY.novy, iba: 'novy' },
]

export type NavPillsProps = {
  /**
   * `bar` = v hornej lište od 1 024 px (Main:35); `below` = druhý riadok lišty pod 1 024 px s vodorovným posunom
   * (Main:60). Dizajn má navigáciu v lište od @tab (768 px) – so 7 položkami sa tam s logom, Hľadať a témou
   * nezmestí (887 px), preto je v lište až od 1 024 px. Od 1 360 px (pribudnú mini súčty) je „Nová zákazka“
   * skrátená na „Nová“ – celý názov ostáva pre čítačku.
   */
  placement: 'bar' | 'below'
  /** rola vidí Správu (`vidiSpravu`) */
  sprava: boolean
  /** rola smie založiť novú zákazku (predvolene áno; Len na čítanie nie) */
  novy?: boolean
}

/** Navigácia medzi obrazovkami (skutočné odkazy, aktívna má `aria-current="page"`). */
export function NavPills({ placement, sprava, novy = true }: NavPillsProps) {
  const cesta = usePathname()
  return (
    <nav
      aria-label="Obrazovky"
      className={placement === 'bar' ? 'hidden shrink-0 items-center gap-1 lg:flex' : 'flex gap-1 overflow-x-auto px-4 pb-2 md:px-6 lg:hidden'}
    >
      {POLOZKY_NAVIGACIE.filter((p) => (p.iba !== 'sprava' || sprava) && (p.iba !== 'novy' || novy)).map((p) => {
        const zapnuta = p.aktivna(cesta)
        return (
          <Link
            key={p.href}
            href={p.href}
            scroll={bezPosunuDokumentu(cesta, p.href) ? false : undefined}
            aria-current={zapnuta ? 'page' : undefined}
            className={cx(
              'flex h-11 shrink-0 items-center rounded-xl px-2.5 text-[13px] font-medium',
              zapnuta ? 'bg-card text-ink elev-card' : 'text-ink-2 hover:bg-card',
            )}
          >
            <span>
              {p.text}
              {p.skrat && <span className={placement === 'bar' ? 'min-[1360px]:sr-only' : undefined}>{p.skrat}</span>}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
