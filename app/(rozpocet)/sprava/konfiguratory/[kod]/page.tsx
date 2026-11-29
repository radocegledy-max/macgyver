import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { nacitajObrazovkuCennika } from '@/components/sprava/cennik/nacitanie'
import { stavZAdresy } from '@/components/sprava/cennik/stav'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { NastaveniaKonfiguratora, type ObsahZalozky } from '@/components/sprava/konfiguratory/NastaveniaKonfiguratora'
import { bezZalozky, zalozkaZAdresy } from '@/components/sprava/konfiguratory/zalozky'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy, smieVidietSpravu, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { cennikModulu, detailKonfiguratora, nastaveniaKonfiguratorov, zostavyKonfiguratora, zoznamSablonSekcii } from '@/lib/sprava/akcie'
import { nacitajDefiniciuSpravy } from '@/lib/sprava/akcie-definicie'

const OBRAZOVKA = obrazovkaSpravy('konfiguratory')

export async function generateMetadata({ params }: PageProps<'/sprava/konfiguratory/[kod]'>): Promise<Metadata> {
  const modul = modulPodlaKodu((await params).kod)
  return { title: modul ? `${modul.nazov} · ${OBRAZOVKA.nazov}` : OBRAZOVKA.nazov }
}

type Chyba = { ok: false; dovod: string; sprava: string }

/** Údaje vybranej záložky (iba tie – ostatné záložky sa načítajú pri prepnutí). */
async function nacitajZalozku(kod: string, zalozka: ObsahZalozky['zalozka'], adresa: Record<string, string | string[] | undefined>): Promise<{ ok: true; obsah: ObsahZalozky } | Chyba> {
  switch (zalozka) {
    case 'polozky': {
      // cenník tohto konfigurátora: stav z adresy, konfigurátor z trasy
      const v = await nacitajObrazovkuCennika(stavZAdresy({ ...adresa, modul: kod }), true, { modul: kod })
      return v.ok ? { ok: true, obsah: { zalozka, cennik: v.data } } : v
    }
    case 'dlazdice': {
      const d = await nacitajDefiniciuSpravy(kod)
      return d.ok ? { ok: true, obsah: { zalozka, definicia: d.data } } : d
    }
    case 'zostavy': {
      const [z, c] = await Promise.all([zostavyKonfiguratora(kod), cennikModulu(kod)])
      if (!z.ok) return z
      if (!c.ok) return c
      return { ok: true, obsah: { zalozka, zostavy: z.zostavy, bezneVymery: z.bezneVymery, cennik: c.sekcie.flatMap((s) => s.polozky) } }
    }
    case 'kroky': {
      const s = await zoznamSablonSekcii(kod)
      return s.ok ? { ok: true, obsah: { zalozka, sablony: s.sablony } } : s
    }
    case 'prirazka': {
      const n = await nastaveniaKonfiguratorov()
      return n.ok ? { ok: true, obsah: { zalozka, vsetky: n.moduly } } : n
    }
    case 'texty':
      return { ok: true, obsah: { zalozka } }
  }
}

/**
 * Správa · Konfigurátory · jeden konfigurátor (Koncept 3 §4.7, iba Admin): nastavenie v záložkách – Položky a ceny
 * (ten istý cenník ako Položky a ceny, filtrovaný), Dlaždice a voľby (definícia dynamického konfigurátora,
 * docs/KONFIGURATOR-DYNAMICKY.md §7), Zostavy, Kroky, Prirážka a zobrazenie, Texty ponuky. Záložka je v adrese
 * (`?zalozka=polozky|dlazdice|zostavy|kroky|prirazka|texty`, bez nej Položky a ceny); server načíta iba jej údaje.
 * Neznámy kód → 404.
 */
export default async function NastaveniaKonfiguratoraStranka({ params, searchParams }: PageProps<'/sprava/konfiguratory/[kod]'>) {
  const [{ kod }, adresa] = await Promise.all([params, searchParams])
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('konfiguratory', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const zalozka = zalozkaZAdresy(adresa.zalozka)
  const [detail, obsah] = await Promise.all([detailKonfiguratora(modul.kod), nacitajZalozku(modul.kod, zalozka, adresa)])
  for (const v of [detail, obsah]) {
    if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={modul.nazov} sprava={v.sprava} />
  }
  if (!detail.ok || !obsah.ok) return null
  // záložka, ktorú konfigurátor nemá (Zostavy pri konfigurátore s dlaždicami – kolo k21 B5) → Položky a ceny
  if (bezZalozky(zalozka, detail.detail.nastavenie.maDefiniciu)) redirect(trasaKonfiguratora(modul.kod))
  return <NastaveniaKonfiguratora key={modul.kod} detail={detail.detail} obsah={obsah.obsah} />
}
