import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { cookies, headers } from 'next/headers'
import type { ReactNode } from 'react'
import { SkriptTemy } from '@/components/shell/SkriptTemy'
import { ThemeProvider } from '@/components/shell/ThemeProvider'
import { COOKIE_TEMA, temaZCookie } from '@/lib/tema'
import './globals.css'

// Písma = tie isté súbory, ktoré Google Fonts dodá Chromiu pre URL z dizajnu (Main:14), pozri app/pisma/README.md.
// next/font/local ich zbalí do /_next/static (za behu žiadne volanie na cudziu doménu). Každý súbor je variabilné
// písmo; rezy ako v prototype: Inter 400–700, Sora 500–800. Podmnožiny latin a latin-ext majú rovnaké unicode-range
// ako u Google, preto je každá podmnožina samostatné volanie s rovnakým menom rodiny. Prvé volanie rodiny nesie
// premennú pre globals.css a záložné písmo s upravenými metrikami; latin-ext sa nepreloaduje (slovenské znaky).
// Argumenty next/font musia byť literály (unicode-range sa preto opakuje), konštanty kompilátor nevyhodnotí.
// Názov konštanty = názov rodiny: Turbopack z neho skladá hodnotu CSS premennej („Inter, "Inter Fallback"“).
const Inter = localFont({
  src: [{ path: './pisma/inter-latin.woff2', weight: '400 700', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Inter' },
    { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
  ],
  display: 'swap',
  variable: '--pismo-inter',
})

const InterExt = localFont({
  src: [{ path: './pisma/inter-latin-ext.woff2', weight: '400 700', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Inter' },
    { prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' },
  ],
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  variable: '--pismo-inter-ext',
})

const Sora = localFont({
  src: [{ path: './pisma/sora-latin.woff2', weight: '500 800', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Sora' },
    { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
  ],
  display: 'swap',
  variable: '--pismo-sora',
})

const SoraExt = localFont({
  src: [{ path: './pisma/sora-latin-ext.woff2', weight: '500 800', style: 'normal' }],
  declarations: [
    { prop: 'font-family', value: 'Sora' },
    { prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' },
  ],
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  variable: '--pismo-sora-ext',
})

const TRIEDY_PISIEM = [Inter, InterExt, Sora, SoraExt].map((p) => p.variable).join(' ')

export const metadata: Metadata = {
  title: { default: 'Rozpočet', template: '%s – Rozpočet' },
  robots: { index: false, follow: false },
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
      <body className="min-h-screen bg-bg font-sans text-[15px] leading-6 text-ink antialiased dots">
        <ThemeProvider volba={tema ?? 'system'}>{children}</ThemeProvider>
      </body>
    </html>
  )
}
