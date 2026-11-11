import type { Metadata } from 'next'
import { Inter, Sora } from 'next/font/google'
import { cookies, headers } from 'next/headers'
import type { ReactNode } from 'react'
import { SkriptTemy } from '@/components/shell/SkriptTemy'
import { ThemeProvider } from '@/components/shell/ThemeProvider'
import { COOKIE_TEMA, temaZCookie } from '@/lib/tema'
import './globals.css'

// next/font stiahne písma pri builde a servíruje ich z /_next/static (za behu žiadne volanie na Google).
// Rezy ako v prototype (Main:14): Inter 400–700, Sora 500–800. latin-ext = slovenské znaky (č, ď, ľ, ň, š, ť, ž, ĺ, ŕ).
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--pismo-inter',
})

const sora = Sora({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700', '800'],
  display: 'swap',
  variable: '--pismo-sora',
})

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
      className={`${inter.variable} ${sora.variable}`}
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
