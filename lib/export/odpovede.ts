/**
 * Spoločné odpovede trás exportu (/api/export/pdf, /api/export/xlsx): overenie prihlásenia a role, chyby ako JSON
 * so slovenskou hláškou (bez vnútorných detailov), súbor ako príloha.
 */
import { ziskajPouzivatela, type PrihlasenyPouzivatel } from '@/lib/auth/straz'
import { prilohaSuboru } from './subor'

export function chybaJson(status: number, chyba: string): Response {
  return Response.json({ chyba }, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** Prihlásený používateľ alebo odpoveď 401/403 (API nepresmerováva na prihlásenie). */
export async function overPouzivatela(): Promise<PrihlasenyPouzivatel | Response> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel) return chybaJson(401, 'Neprihlásený používateľ.')
  if (pouzivatel.musiZmenitHeslo) return chybaJson(403, 'Najprv si zmeňte dočasné heslo.')
  return pouzivatel
}

/** Kód modulu z parametra `modul` (null = celá zákazka, undefined = neplatný kód). */
export function kodModulu(url: URL): string | null | undefined {
  const kod = url.searchParams.get('modul')
  if (kod === null || kod === '') return null
  return /^[a-z0-9-]{1,80}$/.test(kod) ? kod : undefined
}

export function suborOdpoved(data: Buffer, typ: string, nazov: string): Response {
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': typ,
      'Content-Disposition': prilohaSuboru(nazov),
      'Content-Length': String(data.byteLength),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
