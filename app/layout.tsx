import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { cookies, headers } from 'next/headers'
import type { ReactNode } from 'react'
import { PwaRegistracia } from '@/components/shell/PwaRegistracia'
import { SkriptTemy } from '@/components/shell/SkriptTemy'
import { ThemeProvider } from '@/components/shell/ThemeProvider'
import { COOKIE_TEMA, temaZCookie } from '@/lib/tema'
import './globals.css'

// Písmo Manrope (jediné písmo aplikácie, Vzhľad B §2) = tie isté súbory, ktoré Google Fonts dodá Chromiu, pozri
// app/pisma/README.md. next/font/local ich zbalí do /_next/static (za behu žiadne volanie na cudziu doménu). Súbor je
// variabilné písmo 200–800 (používa sa 400–800). Podmnožiny latin a latin-ext majú rovnaké unicode-range ako u Google,
// preto je každá podmnožina samostatné volanie s rovnakým menom rodiny. Prvé volanie nesie premennú pre globals.css
// a záložné písmo s upravenými metrikami; latin-ext sa nepreloaduje (slovenské znaky).
// Argumenty next/font musia byť literály (unicode-range sa preto opakuje), konštanty kompilátor nevyhodnotí.
// Názov konštanty = názov rodiny: Turbopack z neho skladá hodnotu CSS premennej („Manrope, "Manrope Fallback"“).
const Manrope = localFont({
  src: [{ path: './pisma/manrope-latin.woff2', weight: '200 800', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Manrope' },
    { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
  ],
  display: 'swap',
  variable: '--pismo-manrope',
})

const ManropeExt = localFont({
  src: [{ path: './pisma/manrope-latin-ext.woff2', weight: '200 800', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Manrope' },
    { prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' },
  ],
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  variable: '--pismo-manrope-ext',
})

const TRIEDY_PISIEM = [Manrope, ManropeExt].map((p) => p.variable).join(' ')

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8F8FA' },
    { media: '(prefers-color-scheme: dark)', color: '#18191F' },
  ],
}

export const metadata: Metadata = {
  applicationName: 'MacGyver',
  title: { default: 'MacGyver', template: '%s – MacGyver' },
  description: 'Konfigurátor stavieb, komplexných rekonštrukcií a cenových ponúk by Správcovia.',
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: 'MacGyver',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [zoznamCookie, hlavicky] = await Promise.all([cookies(), headers()])
  const tema = temaZCookie(zoznamCookie.get(COOKIE_TEMA)?.value)
  const nonce = hlavicky.get('x-nonce') ?? undefined

  return (
    <html
      lang="sk"
      // pri známej cookie server tému vyrenderuje rovno; inak ju pred hydratáciou doplní SkriptTemy
      data-theme={tema ?? undefined}
      className={TRIEDY_PISIEM}
      suppressHydrationWarning
    >
      <head>
        <SkriptTemy nonce={nonce} />
      </head>
      <body className="min-h-screen bg-bg font-sans text-base text-ink antialiased">
        <ThemeProvider volba={tema ?? 'system'}>
          <PwaRegistracia />
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
