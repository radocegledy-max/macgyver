'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { upravZakazku } from '@/lib/data/zakazky'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'

/**
 * Úprava názvu zákazky a údajov klienta (nad rámec dizajnu): polia v štýle Sprievodcu. Osobné údaje klienta
 * (meno, adresa, e-mail, telefón) sú iba tu – AI ani náhľad pre klienta ich odtiaľto nedostanú.
 * Súbežná úprava: `verziaRiadku` zákazky, ktorú používateľ videl (konflikt = hláška).
 *
 * Admin tu navyše zapína a vypína AI asistenta pre zákazku (PROMPT bod 6) – zaškrtávacie políčko ako v Sprievodcovi
 * (Main:327). Ostatné roly ho nevidia (server zmenu `aiPovolene` od nich odmietne).
 */
export function UpravaZakazky({
  karta,
  admin = false,
  onHotovo,
  className = 'border-t border-line p-3 md:p-5',
  nadpis = true,
  fokus = 'nazov',
  poznamka,
}: {
  karta: KartaZakazky
  admin?: boolean
  onHotovo: (sprava: string | null) => void
  /** obal formulára (predvolene panel pod kartou; v detaile zákazky vnútri karty Klient) */
  className?: string
  /** nadpis „Zákazka a klient“ (v karte, ktorá má vlastný nadpis, bez neho) */
  nadpis?: boolean
  /** pole s focusom po otvorení (Ponuka → „Doplniť“ chýbajúce meno / adresu klienta) */
  fokus?: 'nazov' | 'meno' | 'adresa'
  /** veta nad poľami (Ponuka odoslanej verzie: zmena sa prejaví až v novej verzii) */
  poznamka?: string
}) {
  const [udaje, setUdaje] = useState({
    nazov: karta.nazov,
    meno: karta.klient.meno ?? '',
    adresa: karta.klient.adresa ?? '',
    email: karta.klient.email ?? '',
    telefon: karta.klient.telefon ?? '',
  })
  const [aiPovolene, setAiPovolene] = useState(karta.aiPovolene)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmen = (k: keyof typeof udaje) => (e: React.ChangeEvent<HTMLInputElement>) => setUdaje((u) => ({ ...u, [k]: e.target.value }))

  return (
    <form
      noValidate
      aria-label={`Upraviť zákazku ${karta.nazov}`}
      className={className}
      onSubmit={async (e) => {
        e.preventDefault()
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const v = await upravZakazku(
          karta.id,
          {
            nazov: udaje.nazov,
            klient: { meno: udaje.meno, adresa: udaje.adresa, email: udaje.email, telefon: udaje.telefon },
            ...(admin && aiPovolene !== karta.aiPovolene ? { aiPovolene } : {}),
          },
          karta.verziaRiadku,
        )
        if (v.ok) onHotovo(`Údaje zákazky „${udaje.nazov.trim()}“ sú uložené.`)
        else setHlasenie({ druh: 'chyba', text: v.sprava })
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onHotovo(null)
        }
      }}
    >
      {nadpis && <h3 className="px-1 font-display text-lg font-bold tracking-tight">Zákazka a klient</h3>}
      {poznamka && (
        <p data-rz="poznamka-upravy" className="mb-3 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn-ink">
          {poznamka}
        </p>
      )}
      <div className={nadpis ? 'mt-3 grid gap-3 md:grid-cols-2' : 'grid gap-3 md:grid-cols-2'}>
        <Pole popis="Názov zákazky" value={udaje.nazov} onChange={zmen('nazov')} required autoFocus={fokus === 'nazov'} className="md:col-span-2" />
        <Pole popis="Klient" value={udaje.meno} onChange={zmen('meno')} placeholder="napr. Ján Novák" autoFocus={fokus === 'meno'} />
        <Pole popis="Adresa" value={udaje.adresa} onChange={zmen('adresa')} placeholder="napr. Hlavná 1, Bratislava" autoFocus={fokus === 'adresa'} />
        <Pole popis="E-mail" type="email" inputMode="email" value={udaje.email} onChange={zmen('email')} />
        <Pole popis="Telefón" type="tel" inputMode="tel" value={udaje.telefon} onChange={zmen('telefon')} />
      </div>
      <p className="mt-2 px-1 text-xs text-ink-2">Kontakty klienta sa zobrazujú iba tu, asistent AI ich nedostane.</p>
      {admin && (
        <div className="mt-2">
          <label className="flex min-h-11 items-center gap-3 rounded-xl px-1 text-sm hover:bg-card-2">
            <input
              type="checkbox"
              checked={aiPovolene}
              onChange={(e) => setAiPovolene(e.currentTarget.checked)}
              className="size-5 shrink-0 accent-(--g-ink)"
            />
            AI asistent pre túto zákazku
          </label>
          <p className="px-1 text-xs text-ink-2">
            Vypnutý asistent sa v zákazke neponúka; kontroly a výpočty fungujú ďalej. Pre celú aplikáciu ho vypnete v Správe (AI).
          </p>
        </div>
      )}
      <RiadokStavu hlasenie={hlasenie} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" size="md" disabled={hlasenie?.druh === 'pracuje'}>
          Uložiť
        </Button>
        <Button variant="secondary" size="md" onClick={() => onHotovo(null)}>
          Zrušiť
        </Button>
      </div>
    </form>
  )
}
