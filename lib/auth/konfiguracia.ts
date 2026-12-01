import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { admin, twoFactor } from 'better-auth/plugins'
import { eq, sql } from 'drizzle-orm'
import type { Databaza } from '../db/klient.ts'
import { dvojfaktor, obmedzeniePokusov, overenie, pouzivatel, relacia, ucetPrihlasenia } from '../db/schema/auth.ts'
import { PREDPONA_COOKIES } from './cesty.ts'
import { KOD_MUSI_ZMENIT_HESLO, KOD_ROVNAKE_HESLO, MAX_DLZKA_HESLA, MIN_DLZKA_HESLA } from './pravidla.ts'
import { ac, PREDVOLENA_ROLA, roly } from './role.ts'

/**
 * Konfigurácia Better Auth (1.7). Továreň, aby testy a skripty vedeli vytvoriť inštanciu
 * nad vlastnou databázou; aplikácia používa singleton z `lib/auth/server.ts`.
 *
 * - e-mail a heslo, **registrácia vypnutá** (používateľov zakladá admin),
 * - voliteľné 2FA (TOTP + záložné kódy), plugin two-factor,
 * - roly admin / rozpoctar / citatel a deaktivácia (ban) cez plugin admin,
 * - relácie v DB (bez cookie cache, aby deaktivácia a odhlásenie platili hneď),
 * - obmedzenie pokusov v DB (zdieľajú ho obe inštancie), IP klienta z X-Forwarded-For od nginx,
 * - príznak „musí zmeniť heslo“: kým je nastavený, Better Auth pustí iba zmenu hesla a odhlásenie.
 */

/** Cesty Better Auth, ktoré smie volať aj používateľ s vynútenou zmenou hesla. */
const POVOLENE_PRI_ZMENE_HESLA = new Set(['/get-session', '/change-password', '/sign-out', '/ok', '/error'])

/**
 * Proxy pred aplikáciou. nginx beží na tom istom stroji a pripája skutočnú IP klienta na koniec
 * X-Forwarded-For; Better Auth číta hlavičku sprava a preskočí tieto adresy (podvrhnutá ľavá časť sa ignoruje).
 */
export const DOVERYHODNE_PROXY = ['127.0.0.1', '::1']

export type NastaveniaAuth = {
  db: Databaza
  /** Verejná adresa aplikácie (statická) alebo dynamická pre vývoj na 127.0.0.1/localhost. */
  baseURL: BetterAuthOptions['baseURL']
  secret: string
  /** Dôveryhodné pôvody (origin) – APP_URL a BETTER_AUTH_URL. */
  trustedOrigins: string[]
  /** Secure cookies (HTTPS). */
  bezpecneCookies: boolean
}

/**
 * Čas posledného prihlásenia (správa používateľov). Hook beží za pluginom two-factor: pri čakajúcom 2FA
 * plugin reláciu zahodí (`newSession = null`) a čas sa zapíše až po overení kódu. Stĺpec `zmenene` ostáva –
 * prihlásenie nie je zmena používateľa.
 */
function poslednePrihlasenie(db: Databaza) {
  return {
    id: 'posledne-prihlasenie',
    hooks: {
      after: [
        {
          matcher: (ctx) => Boolean(ctx.path?.startsWith('/sign-in') || ctx.path?.startsWith('/two-factor/verify')),
          handler: createAuthMiddleware(async (ctx) => {
            const id = ctx.context.newSession?.user.id
            if (!id) return
            await db
              .update(pouzivatel)
              .set({ poslednePrihlasenie: new Date(), updatedAt: sql`${pouzivatel.updatedAt}` })
              .where(eq(pouzivatel.id, id))
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin
}

export function vytvorAuth({ db, baseURL, secret, trustedOrigins, bezpecneCookies }: NastaveniaAuth) {
  return betterAuth({
    appName: 'MacGyver',
    baseURL,
    secret,
    trustedOrigins,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: 'pg',
      transaction: true,
      schema: {
        user: pouzivatel,
        session: relacia,
        account: ucetPrihlasenia,
        verification: overenie,
        twoFactor: dvojfaktor,
        rateLimit: obmedzeniePokusov,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_DLZKA_HESLA,
      maxPasswordLength: MAX_DLZKA_HESLA,
      revokeSessionsOnPasswordReset: true,
    },
    user: {
      additionalFields: {
        musiZmenitHeslo: { type: 'boolean', required: true, defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dní
      updateAge: 60 * 60 * 24, // predĺženie najviac raz za deň
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/two-factor/*': { window: 60, max: 10 },
        '/change-password': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: PREDPONA_COOKIES,
      useSecureCookies: bezpecneCookies,
      ipAddress: process.env.VERCEL
        ? { ipAddressHeaders: ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'] }
        : { trustedProxies: DOVERYHODNE_PROXY },
      // výslovne zapnuté: Better Auth by kontrolu pôvodu pri NODE_ENV=test inak vypol
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    // nepotrebné cesty: bez registrácie, bez e-mailov (reset hesla robí admin), bez mazania účtov
    // a bez vydávania sa za iného používateľa
    disabledPaths: [
      '/sign-up/email',
      '/request-password-reset',
      '/reset-password',
      '/change-email',
      '/delete-user',
      '/admin/impersonate-user',
      '/admin/stop-impersonating',
      '/admin/remove-user',
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/change-password') {
          const telo = (ctx.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown }
          if (typeof telo.newPassword === 'string' && telo.newPassword === telo.currentPassword) {
            throw new APIError('BAD_REQUEST', {
              message: 'Nové heslo musí byť iné ako súčasné.',
              code: KOD_ROVNAKE_HESLO,
            })
          }
        }
        if (POVOLENE_PRI_ZMENE_HESLA.has(ctx.path) || ctx.path.startsWith('/sign-in') || ctx.path.startsWith('/two-factor/verify')) {
          return
        }
        if (!ctx.headers?.get('cookie')) return
        const relaciaPouzivatela = await getSessionFromCtx(ctx)
        if ((relaciaPouzivatela?.user as { musiZmenitHeslo?: boolean } | undefined)?.musiZmenitHeslo) {
          throw new APIError('FORBIDDEN', { message: 'Najprv si zmeňte heslo.', code: KOD_MUSI_ZMENIT_HESLO })
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const vysledok = ctx.context.returned
        if (vysledok instanceof Error) return
        if (ctx.path === '/change-password') {
          // heslo sa zmenilo → príznak „musí zmeniť heslo“ zhasne
          const id = ctx.context.session?.user.id
          if (id) await ctx.context.internalAdapter.updateUser(id, { musiZmenitHeslo: false })
        }
        if (ctx.path === '/admin/set-user-password') {
          // heslo nastavil admin → pri ďalšom prihlásení si ho používateľ musí zmeniť; staré relácie zaniknú
          const userId = (ctx.body as { userId?: unknown } | undefined)?.userId
          if (typeof userId === 'string') {
            await ctx.context.internalAdapter.updateUser(userId, { musiZmenitHeslo: true })
            await ctx.context.internalAdapter.deleteUserSessions(userId)
          }
        }
      }),
    },
    plugins: [
      twoFactor({
        issuer: 'MacGyver',
        backupCodeOptions: { amount: 10, length: 10 },
      }),
      admin({
        ac,
        roles: roly,
        defaultRole: PREDVOLENA_ROLA,
        adminRoles: ['admin'],
        defaultBanReason: 'Deaktivovaný správcom',
        bannedUserMessage: 'Účet je deaktivovaný. Obráťte sa na správcu.',
      }),
      poslednePrihlasenie(db),
      // musí byť posledný: cookies z auth.api v server actions a route handleroch (predĺženie relácie);
      // v RSC predĺženie preskočí, lebo tam cookies zapísať nejde
      nextCookies(),
    ],
  })
}

export { KOD_MUSI_ZMENIT_HESLO, KOD_ROVNAKE_HESLO, MAX_DLZKA_HESLA, MIN_DLZKA_HESLA }

export type Auth = ReturnType<typeof vytvorAuth>
export type RelaciaAuth = Auth['$Infer']['Session']
