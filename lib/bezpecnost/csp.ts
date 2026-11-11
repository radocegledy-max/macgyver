/**
 * Content-Security-Policy s nonce (posiela ju proxy pri každej stránke; ostatné hlavičky posiela nginx).
 *
 * - skripty iba s nonce (+ 'strict-dynamic' pre chunky, ktoré načíta Next.js), žiadne cudzie domény,
 * - štýly: CSS súbory a inline <style> s nonce; atribúty `style` povolené (React, anime.js, three.js),
 * - obrázky, médiá a fetch aj `blob:` a `data:` (three.js / GLTFLoader, textúry, WebGL),
 * - workery z `blob:` (dekodéry three.js),
 * - `next dev` potrebuje 'unsafe-eval' (React dev) a websocket HMR.
 */

export type MoznostiCsp = {
  nonce: string
  /** `next dev` */
  vyvoj: boolean
  /** požiadavka prišla cez HTTPS → upgrade-insecure-requests */
  https: boolean
}

export function zostavCsp({ nonce, vyvoj, https }: MoznostiCsp): string {
  const smernice: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(vyvoj ? ["'unsafe-eval'"] : [])]],
    ['style-src', vyvoj ? ["'self'", "'unsafe-inline'"] : ["'self'", `'nonce-${nonce}'`]],
    ['style-src-attr', ["'unsafe-inline'"]],
    ['img-src', ["'self'", 'blob:', 'data:']],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', ["'self'", 'blob:', 'data:', ...(vyvoj ? ['ws:', 'wss:'] : [])]],
    ['media-src', ["'self'", 'blob:', 'data:']],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['frame-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'self'"]],
  ]
  if (https) smernice.push(['upgrade-insecure-requests', []])
  return smernice.map(([nazov, hodnoty]) => [nazov, ...hodnoty].join(' ')).join('; ')
}

/** Náhodný nonce (128 bitov, base64) pre jednu požiadavku. */
export function vygenerujNonce(): string {
  const bajty = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bajty))
}
