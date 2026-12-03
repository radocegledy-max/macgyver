import type { Metadata } from 'next'
import { TextLoga } from '@/components/ram/Logo'
import { ZnovaNacitat } from './ZnovaNacitat'

export const metadata: Metadata = {
  title: 'Bez pripojenia',
}

/**
 * Náhradná PWA obrazovka pri otvorení aplikácie bez internetového pripojenia.
 * Verejná cesta v `proxy.ts`, aby ju Service Worker mohol uložiť do cache pred prihlásením.
 */
export default function OfflineStranka() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 py-10 text-ink">
      <div className="w-full max-w-md rounded-card border border-line bg-card p-7 text-center">
        <div className="mb-5 flex justify-center">
          <TextLoga podtitul ikonaBox />
        </div>
        <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">Ste bez internetového pripojenia</h1>
        <p className="mt-2.5 text-[14px] leading-[1.5] text-ink-2">
          MacGyver potrebuje spojenie so serverom na načítanie a ukladanie zákaziek. Hneď po obnovení pripojenia sa
          stránka automaticky načíta.
        </p>
        <div className="mt-6 flex justify-center">
          <ZnovaNacitat />
        </div>
      </div>
    </main>
  )
}
