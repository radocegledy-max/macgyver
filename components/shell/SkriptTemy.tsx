import { SKRIPT_TEMY } from '@/lib/tema'

/**
 * Inline skript témy do <head> koreňového layoutu. Beží synchrónne pred prvým vykreslením,
 * takže stránka nebliká. `nonce` príde z hlavičky `x-nonce`, ktorú nastaví proxy s CSP.
 */
export function SkriptTemy({ nonce }: { nonce?: string | undefined }) {
  return (
    <script
      nonce={nonce}
      // prehliadač po načítaní hodnotu nonce v DOM skryje → React by hlásil nezhodu
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SKRIPT_TEMY }}
    />
  )
}
