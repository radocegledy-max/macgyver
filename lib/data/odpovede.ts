/**
 * Spoločné typy odpovedí verejných funkcií lib/data a preklad chýb databázy na slovenské hlášky.
 * Odpoveď nikdy neobsahuje vnútorné detaily (SQL, parametre, stack) – tie by mohli niesť aj osobné údaje klienta.
 */
import { ChybaDat, type DetailChyby, type DruhKonfliktu } from './jadro/zakazky'
import { ChybaPrevodu } from './jadro/prevod'

export type DovodChyby = 'pristup' | 'neexistuje' | 'zamknute' | 'neplatne' | 'konflikt' | 'chyba'

export type { DruhKonfliktu }

/**
 * Chyba pre obrazovku: `sprava` = hotová veta; `pole` = vstup formulára, ku ktorému patrí (napr. `kod`,
 * `cena.nakupMj`, `predvolenePlatby.0.podiel`); `konflikt` rozlišuje „taký záznam už je“ (`duplicita`) od „medzitým
 * zmenil niekto iný“ (`subezna`). Polia chýbajú, keď sa nedajú určiť.
 */
export type ChybaOdpovede = { ok: false; dovod: DovodChyby; sprava: string; pole?: string; konflikt?: DruhKonfliktu }

/** Výsledok zápisu: `{ ok: true, …údaje }` alebo chyba so slovenskou hláškou. */
export type Odpoved<T extends object = object> = ({ ok: true } & T) | ChybaOdpovede

export const BEZ_PRAVA: ChybaOdpovede = {
  ok: false,
  dovod: 'pristup',
  sprava: 'Máte prístup len na čítanie – zmeny nemôžete ukladať.',
}

/** Nastavenia a správa používateľov – iba rola Admin. */
export const IBA_ADMIN: ChybaOdpovede = {
  ok: false,
  dovod: 'pristup',
  sprava: 'Nemáte oprávnenie. Nastavenia a používateľov spravuje iba administrátor.',
}

export const ZAMKNUTA: ChybaOdpovede = {
  ok: false,
  dovod: 'zamknute',
  sprava: 'Verzia rozpočtu je odoslaná (uzamknutá) a nedá sa meniť. Na ďalšie zmeny vytvorte novú verziu.',
}

export function chyba(dovod: DovodChyby, sprava: string, detail: DetailChyby = {}): ChybaOdpovede {
  return {
    ok: false,
    dovod,
    sprava,
    ...(detail.pole ? { pole: detail.pole } : {}),
    ...(dovod === 'konflikt' && detail.konflikt ? { konflikt: detail.konflikt } : {}),
  }
}

/** Kód chyby PostgreSQL (SQLSTATE) z výnimky Drizzle / node-postgres. */
export function kodChybyDb(e: unknown): string | undefined {
  const x = e as { code?: unknown; cause?: { code?: unknown } }
  const kod = x?.cause?.code ?? x?.code
  return typeof kod === 'string' ? kod : undefined
}

/**
 * Výnimka → odpoveď. Chyby, ktoré pozná používateľ (ChybaDat, ChybaPrevodu, uzamknutá verzia RZ001, súbežnosť),
 * majú vlastnú hlášku; ostatné sa zapíšu do logu iba kódom (bez SQL a parametrov) a používateľ dostane všeobecnú.
 */
export function odpovedZChyby(e: unknown, kde: string): ChybaOdpovede {
  if (e instanceof ChybaDat) return chyba(e.dovod, e.message, e.detail)
  if (e instanceof ChybaPrevodu) return chyba('neplatne', e.message)
  const kod = kodChybyDb(e)
  if (kod === 'RZ001') return ZAMKNUTA
  if (kod === 'RZ002') return chyba('konflikt', 'Aplikácia musí mať aspoň jedného aktívneho admina.')
  if (kod === '40001' || kod === '40P01' || kod === '55P03') {
    return chyba('konflikt', 'Rozpočet práve upravuje niekto iný. Skúste to znova.', { konflikt: 'subezna' })
  }
  if (kod === '23505') return chyba('konflikt', 'Taký záznam už existuje.', { konflikt: 'duplicita' })
  if (kod === '23503') return chyba('neexistuje', 'Súvisiaci záznam medzitým niekto zmazal. Načítajte stránku znova.')
  if (kod === '22P02' || kod === '22003' || kod === '23514') return chyba('neplatne', 'Údaje nie sú platné.')
  console.error(`Dátová vrstva (${kde}): neočakávaná chyba${kod ? ` ${kod}` : ''}${e instanceof Error && !kod ? ` ${e.name}` : ''}.`)
  return chyba('chyba', 'Uloženie sa nepodarilo. Skúste to znova.')
}

/** Výnimky Next.js (presmerovanie, notFound), ktoré sa nesmú zachytiť. */
export function jeVynimkaNext(e: unknown): boolean {
  const digest = (e as { digest?: unknown })?.digest
  return typeof digest === 'string' && (digest.startsWith('NEXT_REDIRECT') || digest.startsWith('NEXT_HTTP_ERROR_FALLBACK'))
}
