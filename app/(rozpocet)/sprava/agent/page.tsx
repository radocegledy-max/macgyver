import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { SpravaAgenta, type ObsahZalozkyAgenta } from '@/components/sprava/agent/SpravaAgenta'
import { zoznamSkriptov } from '@/lib/agent/akcie'
import { pocetNavrhovZvyklosti, statistikaAgenta, zvyklosti } from '@/lib/agent/akcie-zvyklosti'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { obrazovkaSpravy, smieVidietSpravu, zalozkaAgentaZAdresy, type ZalozkaAgentaSpravy } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('agent')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

type Chyba = { ok: false; dovod: string; sprava: string }

/** Údaje vybranej záložky (iba tie – ostatné sa načítajú pri prepnutí). */
async function nacitajZalozku(zalozka: ZalozkaAgentaSpravy): Promise<{ ok: true; obsah: ObsahZalozkyAgenta } | Chyba> {
  switch (zalozka) {
    case 'skripty': {
      const v = await zoznamSkriptov()
      return v.ok ? { ok: true, obsah: { zalozka, skripty: v.skripty } } : v
    }
    case 'zvyklosti': {
      const v = await zvyklosti()
      return v.ok ? { ok: true, obsah: { zalozka, stav: v.stav } } : v
    }
    case 'ai': {
      const [u, s] = await Promise.all([udajeNastaveni(), statistikaAgenta()])
      if (!u.ok) return u
      if (!s.ok) return s
      return { ok: true, obsah: { zalozka, nastavenia: u.nastavenia, ai: u.ai, spotreba: u.spotreba, statistika: s.statistika } }
    }
  }
}

/**
 * Správa · Agent (docs/AGENT.md §6, kolo k10) – iba Admin: záložky Skripty (skripty firmy), Zvyklosti (návrhy
 * z odoslaných ponúk a pravidlá „zvyčajne aj“) a AI a kredit (dnešná obrazovka Správa → AI a úlohy mesiaca). Záložka je
 * v adrese (`?zalozka=skripty|zvyklosti|ai`, bez nej Skripty); server načíta iba jej údaje. `?hlaska=` = tichá hláška
 * po návrate z detailu skriptu.
 */
export default async function AgentStranka({ searchParams }: PageProps<'/sprava/agent'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('agent', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const adresa = await searchParams
  const zalozka = zalozkaAgentaZAdresy(adresa.zalozka)
  const [v, pocet] = await Promise.all([nacitajZalozku(zalozka), pocetNavrhovZvyklosti()])
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  const hlaska = typeof adresa.hlaska === 'string' ? adresa.hlaska.slice(0, 300) : null
  return <SpravaAgenta obsah={v.obsah} pocetNavrhov={pocet.ok ? pocet.pocet : 0} hlaska={hlaska} />
}
