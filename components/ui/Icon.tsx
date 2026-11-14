import type { ReactNode, SVGProps } from 'react'

/**
 * Ikony z Main.dc.html a predlohy Konceptu 3 – rovnaké cesty, hrúbky a zakončenia čiar. Žiadna knižnica ikon.
 * Ikona je vždy dekorácia (`aria-hidden`); názov patrí tlačidlu (text alebo `aria-label`).
 * Predvolená veľkosť a hrúbka sú z najčastejšieho použitia v dizajne (odkaz na riadok pri každej).
 */

type Definicia = {
  velkost: number
  /** hrúbka čiary; null = plná výplň (ikona ⋯) */
  hrubka: number | null
  /** strokeLinejoin="round" (nie všetky ikony v dizajne ho majú) */
  zaobleneSpoje: boolean
  obsah: ReactNode
}

const IKONY = {
  /** lupa – Hľadať (Main:46 18 px, paleta Main:844 20 px, filter Main:147) */
  hladat: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
  },
  /** mesiac – prepnúť na tmavý režim (Main:53) */
  mesiac: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  },
  /** slnko – prepnúť na svetlý režim (Main:56) */
  slnko: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
  },
  /** šípka doľava – späť (Zákazky, Konfigurátory v Správe) */
  spat: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: <path d="M19 12H5M11 6l-6 6 6 6" />,
  },
  /** šípka doprava – položka zoznamu, odkaz (Main:131, Main:825; 14 px / 2,4 v Main:436) */
  sipkaVpravo: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: <path d="M5 12h14M13 6l6 6-6 6" />,
  },
  /** šípka dole – ďalšia položka bez ceny (Main:385) */
  sipkaDole: {
    velkost: 14,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="M12 5v14M6 13l6 6 6-6" />,
  },
  /** zobáčik – rozbalenie sekcie, otočiť `rotate-90` (Main:470) */
  chevron: {
    velkost: 18,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="m9 6 6 6-6 6" />,
  },
  /** vrátiť (undo) – tlačidlo Vrátiť zmenu v hornej lište (Main:423) */
  vratit: {
    velkost: 16,
    hrubka: 2.2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
      </>
    ),
  },
  /** plus – pridať (Vlastná položka, Pridať sekciu) */
  plus: {
    velkost: 16,
    hrubka: 2.6,
    zaobleneSpoje: false,
    obsah: <path d="M12 5v14M5 12h14" />,
  },
  /** krížik – Zavrieť panel (Main:756) */
  zavriet: {
    velkost: 18,
    hrubka: 2.4,
    zaobleneSpoje: false,
    obsah: <path d="M6 6l12 12M18 6 6 18" />,
  },
  /** kalendár – výber dátumu v poli dátumu (dizajn ho nemá; tvar a hrúbka ako ostatné ikony, 18 px / 2) */
  kalendar: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    ),
  },
  /**
   * obrázok – zástupný náhľad položky cenníka bez obrázka. V dizajne nie je (obrázky položiek prišli neskôr); kreslený
   * rovnako ako ostatné: mriežka 24, čiara 2, zaoblené konce aj spoje.
   */
  obrazok: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
        <circle cx="9" cy="10" r="1.5" />
        <path d="m20.5 15.5-4.5-4.5-8.5 8.5" />
      </>
    ),
  },
  /** fajka – vybraná dlaždica, „Ponuka je pripravená“, zapnutá voľba v ponuke (Koncept 3) */
  fajka: {
    velkost: 14,
    hrubka: 2.6,
    zaobleneSpoje: true,
    obsah: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  },
  /** iskra s krížikom – Asistent v prvom riadku obsahu (predloha Vzhľadu B) */
  asistent: {
    velkost: 16,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        <path d="M19 16v4M17 18h4" />
      </>
    ),
  },
  /** vrstvy – hotová zostava (box zostavy, predloha Vzhľadu B) */
  vrstvy: {
    velkost: 18,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="m12 3 9 5-9 5-9-5z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
  },
  /** tri čiary – ponuka (zásuvka bočného panela pod 1 024 px) */
  menu: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: false,
    obsah: <path d="M4 7h16M4 12h16M4 17h16" />,
  },
  /** ceruzka – Upraviť (podrobnosti položky v riadku tabuľky) */
  ceruzka: {
    velkost: 16,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16z" />
        <path d="m13.5 6.5 4 4" />
      </>
    ),
  },
  /** postava – ponuka účtu na mobile (Koncept 3 §3) */
  pouzivatel: {
    velkost: 20,
    hrubka: 2,
    zaobleneSpoje: true,
    obsah: (
      <>
        <circle cx="12" cy="8.5" r="3.75" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
      </>
    ),
  },
  /** zobáčik dole – rozbaľovacia ponuka (účet, ⋯) */
  dole: {
    velkost: 16,
    hrubka: 2.4,
    zaobleneSpoje: true,
    obsah: <path d="m6 9 6 6 6-6" />,
  },
  /** tri bodky – detail položky (Main:517) */
  viac: {
    velkost: 20,
    hrubka: null,
    zaobleneSpoje: false,
    obsah: (
      <>
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </>
    ),
  },
} satisfies Record<string, Definicia>

export type IconName = keyof typeof IKONY

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'width' | 'height' | 'strokeWidth'> & {
  name: IconName
  /** šírka aj výška v px (predvolene podľa dizajnu) */
  size?: number
  /** hrúbka čiary (predvolene podľa dizajnu) */
  strokeWidth?: number
}

export function Icon({ name, size, strokeWidth, ...rest }: IconProps) {
  const d: Definicia = IKONY[name]
  const velkost = size ?? d.velkost
  const ciary =
    d.hrubka === null
      ? { fill: 'currentColor' }
      : {
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: strokeWidth ?? d.hrubka,
          strokeLinecap: 'round' as const,
          ...(d.zaobleneSpoje ? { strokeLinejoin: 'round' as const } : {}),
        }
  return (
    <svg aria-hidden="true" focusable="false" width={velkost} height={velkost} viewBox="0 0 24 24" {...ciary} {...rest}>
      {d.obsah}
    </svg>
  )
}

export const NAZVY_IKON = Object.keys(IKONY) as IconName[]
