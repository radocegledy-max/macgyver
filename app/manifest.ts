import type { MetadataRoute } from 'next'

/**
 * Web App Manifest pre PWA inštaláciu (iOS, macOS, Android, Chrome/Edge).
 * Next.js ho servíruje na `/manifest.webmanifest` a automaticky pripojí `<link rel="manifest">`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MacGyver – Konfigurátor stavieb',
    short_name: 'MacGyver',
    description: 'Konfigurátor stavieb, komplexných rekonštrukcií a cenových ponúk by Správcovia.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#F6F6F9',
    theme_color: '#F8F8FA',
    lang: 'sk',
    dir: 'ltr',
    categories: ['business', 'productivity', 'utilities'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Dashboard',
        short_name: 'Dashboard',
        description: 'Hlavný prehľad zákaziek a ukazovateľov',
        url: '/',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Zákazky',
        short_name: 'Zákazky',
        description: 'Prehľad všetkých zákaziek a rozpočtov',
        url: '/zakazky',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Správa',
        short_name: 'Správa',
        description: 'Cenník, konfigurátory a nastavenia firiem',
        url: '/sprava',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
