import { createAuthClient } from 'better-auth/client'
import { adminClient, twoFactorClient } from 'better-auth/client/plugins'
import { ac, roly } from './role.ts'

/**
 * Klient Better Auth pre prehliadač (formuláre prihlásenia, 2FA, zmena hesla, relácie).
 * Volá /api/auth/* na tom istom pôvode – obmedzenie pokusov a kontrola pôvodu tak platia aj pre UI.
 * Správa používateľov (`authKlient.admin.*`) je pripravená pre obrazovku Používatelia.
 */
export const authKlient = createAuthClient({
  plugins: [twoFactorClient(), adminClient({ ac, roles: roly })],
})

/**
 * Odhlásenie z prehliadača (pätička shellu, paleta Ctrl K): zruší reláciu a úplne načíta /prihlasenie, čím zahodí
 * stránky prihláseného používateľa z pamäte klientského routera. Aj pri chybe siete skončí na prihlásení
 * (serverové stráže reláciu overia znova).
 */
export async function odhlasitSa(): Promise<void> {
  try {
    await authKlient.signOut()
  } finally {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/prihlasenie')
  }
}

/** Počet sekúnd z hlavičky X-Retry-After (pri 429), inak `null`. */
export function cakatSekund(odpoved: Response | undefined): number | null {
  const hodnota = Number(odpoved?.headers.get('x-retry-after'))
  return Number.isFinite(hodnota) && hodnota > 0 ? Math.ceil(hodnota) : null
}
