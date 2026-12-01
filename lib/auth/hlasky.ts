import { KOD_MUSI_ZMENIT_HESLO, KOD_ROVNAKE_HESLO, MIN_DLZKA_HESLA, MAX_DLZKA_HESLA } from './pravidla.ts'

/**
 * Slovenské hlášky pre chyby Better Auth na obrazovkách prihlásenia a účtu.
 * Prihlásenie nikdy neprezradí, či účet existuje (zlé heslo aj neznámy e-mail = rovnaká hláška).
 */

/**
 * Prihlásenie skončilo (reset hesla, deaktivácia, odhlásenie z iného zariadenia, 7 dní nečinnosti) – prihlásenie s
 * `?dovod=koniec` a odpoveď server action bez relácie (kolo k24 a-A3).
 */
export const KONIEC_PRIHLASENIA = 'Prihlásenie skončilo – prihláste sa znova.'

/** Prihlásenie v novej karte (`karta=nova`) prešlo – neuložené zmeny pôvodnej karty sa uložia pri návrate do nej. */
export const PRIHLASENY_V_NOVEJ_KARTE = 'Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.'

export type ChybaAuth = { code?: string | undefined; status?: number | undefined; message?: string | undefined } | null | undefined

const HLASKY: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Nesprávny e-mail alebo heslo.',
  INVALID_EMAIL: 'Zadajte platný e-mail.',
  BANNED_USER: 'Účet je deaktivovaný. Obráťte sa na správcu.',
  INVALID_CODE: 'Kód nie je správny. Skúste to znova.',
  INVALID_BACKUP_CODE: 'Záložný kód nie je správny.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Príliš veľa nesprávnych kódov. Overenie je dočasne zablokované, skúste to o 15 minút.',
  INVALID_TWO_FACTOR_COOKIE: 'Overenie vypršalo. Prihláste sa znova.',
  TWO_FACTOR_NOT_ENABLED: 'Overenie vypršalo. Prihláste sa znova.',
  TOTP_ALREADY_ENABLED: 'Dvojstupňové overenie je už zapnuté.',
  TOTP_NOT_ENABLED: 'Dvojstupňové overenie nie je zapnuté.',
  INVALID_PASSWORD: 'Heslo nie je správne.',
  PASSWORD_TOO_SHORT: `Heslo musí mať aspoň ${MIN_DLZKA_HESLA} znakov.`,
  PASSWORD_TOO_LONG: `Heslo môže mať najviac ${MAX_DLZKA_HESLA} znakov.`,
  [KOD_ROVNAKE_HESLO]: 'Nové heslo musí byť iné ako súčasné.',
  [KOD_MUSI_ZMENIT_HESLO]: 'Najprv si zmeňte heslo.',
  SESSION_EXPIRED: 'Prihlásenie vypršalo. Prihláste sa znova.',
  UNAUTHORIZED: 'Prihlásenie vypršalo. Prihláste sa znova.',
  INVALID_ORIGIN: 'Požiadavka bola odmietnutá. Obnovte stránku a skúste to znova.',
  MISSING_OR_NULL_ORIGIN: 'Požiadavka bola odmietnutá. Obnovte stránku a skúste to znova.',
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: 'Požiadavka bola odmietnutá. Obnovte stránku a skúste to znova.',
}

/** Hláška pre chybu z klienta Better Auth (`{ code, status, message }`). */
export function hlaskaChyby(chyba: ChybaAuth, cakatSekund?: number | null): string {
  if (!chyba) return 'Niečo sa nepodarilo. Skúste to znova.'
  if (chyba.status === 429 && chyba.code !== 'ACCOUNT_TEMPORARILY_LOCKED') {
    return cakatSekund && cakatSekund > 0
      ? `Príliš veľa pokusov. Skúste to znova o ${cakatSekund} s.`
      : 'Príliš veľa pokusov. Skúste to znova o chvíľu.'
  }
  if (chyba.code && HLASKY[chyba.code]) return HLASKY[chyba.code]!
  if (chyba.status === 403) return HLASKY.INVALID_ORIGIN!
  if (chyba.status === 0 || chyba.status === undefined) return 'Server je nedostupný. Skontrolujte pripojenie a skúste to znova.'
  return 'Niečo sa nepodarilo. Skúste to znova.'
}

/** Kontrola nového hesla v prehliadači (server ju aj tak overí). `null` = v poriadku. */
export function chybaNovehoHesla(nove: string, znova: string, sucasne?: string): string | null {
  if (nove.length < MIN_DLZKA_HESLA) return HLASKY.PASSWORD_TOO_SHORT!
  if (nove.length > MAX_DLZKA_HESLA) return HLASKY.PASSWORD_TOO_LONG!
  if (nove !== znova) return 'Heslá sa nezhodujú.'
  if (sucasne !== undefined && nove === sucasne) return HLASKY[KOD_ROVNAKE_HESLO]!
  return null
}
