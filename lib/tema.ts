/**
 * Téma (svetlý / tmavý režim) – spoločné pre server aj klienta.
 *
 * Pravidlá (rozbor dizajnu §3.10, §9 R26):
 * - téma je atribút `data-theme="light" | "dark"` na <html>, tokeny prepína `[data-theme="dark"]` v globals.css;
 * - bez uloženej voľby sa riadi systémom (`prefers-color-scheme`);
 * - voľba používateľa je v cookie `tema` (`light` | `dark`); „podľa systému“ = cookie neexistuje;
 * - server pri známej cookie vyrenderuje atribút rovno, inak ho pred hydratáciou nastaví inline skript.
 */

export type Tema = 'light' | 'dark'
export type VolbaTemy = Tema | 'system'

export const COOKIE_TEMA = 'tema'
export const ATRIBUT_TEMY = 'data-theme'
export const DOTAZ_TMAVY_SYSTEM = '(prefers-color-scheme: dark)'

const ROK_V_SEKUNDACH = 60 * 60 * 24 * 365

export function jeTema(hodnota: unknown): hodnota is Tema {
  return hodnota === 'light' || hodnota === 'dark'
}

/** Hodnota cookie → téma; neznáma alebo chýbajúca hodnota = žiadna voľba (podľa systému). */
export function temaZCookie(hodnota: string | undefined | null): Tema | null {
  return jeTema(hodnota) ? hodnota : null
}

/** Výsledná téma pre danú voľbu a nastavenie systému. */
export function vyriesTemu(volba: VolbaTemy, systemJeTmavy: boolean): Tema {
  if (volba === 'system') return systemJeTmavy ? 'dark' : 'light'
  return volba
}

/**
 * Reťazec pre `document.cookie`. Voľba „system“ cookie zmaže.
 * Cookie nie je HttpOnly: je to iba vzhľad a číta ju aj inline skript.
 */
export function cookieTemy(volba: VolbaTemy, bezpecne: boolean): string {
  const spolocne = `Path=/; SameSite=Lax${bezpecne ? '; Secure' : ''}`
  if (volba === 'system') return `${COOKIE_TEMA}=; Max-Age=0; ${spolocne}`
  return `${COOKIE_TEMA}=${volba}; Max-Age=${ROK_V_SEKUNDACH}; ${spolocne}`
}

/**
 * Inline skript do <head>: nastaví data-theme ešte pred prvým vykreslením (bez bliknutia).
 * Poradie: cookie → systém. Je idempotentný – ak server atribút už vyrenderoval z cookie, výsledok je rovnaký.
 * Vkladá sa so CSP nonce (components/shell/SkriptTemy.tsx).
 */
export const SKRIPT_TEMY = `(function(){try{var d=document.documentElement;var m=document.cookie.match(/(?:^|;\\s*)${COOKIE_TEMA}=(light|dark)(?:;|$)/);d.setAttribute('${ATRIBUT_TEMY}',m?m[1]:(window.matchMedia&&window.matchMedia('${DOTAZ_TMAVY_SYSTEM}').matches?'dark':'light'))}catch(e){}})()`
