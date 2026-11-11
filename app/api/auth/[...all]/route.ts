import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth/server'

// Better Auth: /api/auth/* (prihlásenie, 2FA, zmena hesla, relácie, správa používateľov).
// Inštancia sa vytvorí až pri prvej požiadavke (build ju nepotrebuje).
export const { GET, POST } = toNextJsHandler((poziadavka: Request) => auth().handler(poziadavka))
