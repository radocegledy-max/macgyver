'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { upravZakazku } from '@/lib/data/zakazky'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'

/**
 * Úprava názvu zákazky a údajov klienta (Ponuka – „Upraviť“ v hlavičke, údaje zákazky – „Klient a adresa“), v dialógu.
 * Osobné údaje klienta (meno, adresa, e-mail, telefón) sú iba tu – AI ani náhľad pre klienta ich odtiaľto nedostanú.
 * Súbežná úprava: `verziaRiadku` zákazky, ktorú používateľ videl (konflikt = hláška).
 *
 * Admin tu navyše zapína a vypína AI asistenta pre zákazku (PROMPT bod 6). Ostatné roly ho nevidia (server zmenu
 * `aiPovolene` od nich odmietne). Esc a krížik zatvára dialóg (`Dialog`), Zrušiť tiež.
 */
export function UpravaZakazky({
  karta,
  admin = false,
  onHotovo,
  fokus = 'nazov',
  poznamka,
  doplnok,
}: {
  karta: KartaZakazky
  admin?: boolean
  /** uložené (správa pre riadok stavu) alebo zrušené (null) */
  onHotovo: (sprava: string | null) => void
  /** pole s focusom po otvorení (Ponuka → „Doplniť“ chýbajúce meno / adresu klienta) */
  fokus?: 'nazov' | 'meno' | 'adresa'
  /** veta nad poľami (Ponuka odoslanej verzie: zmena sa prejaví až v novej verzii) */
  poznamka?: string
  /** tichý blok pod poľami (Ponuka: dátum vystavenia a platnosť) */
  doplnok?: ReactNode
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
  // prvý focus v dialógu (`Dialog` hľadá `data-autofocus`)
  const prvy = (pole: 'nazov' | 'meno' | 'adresa') => (fokus === pole ? { 'data-autofocus': '' } : {})

  return (
    <form
      noValidate
      aria-label={`Upraviť zákazku ${karta.nazov}`}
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
    >
      {poznamka && (
        <p data-rz="poznamka-upravy" className="mb-4 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink">
          {poznamka}
        </p>
      )}
      <div className="grid gap-4">
        <Pole popis="Názov zákazky" value={udaje.nazov} onChange={zmen('nazov')} required {...prvy('nazov')} />
        <Pole popis="Klient" value={udaje.meno} onChange={zmen('meno')} placeholder="napr. Ján Novák" {...prvy('meno')} />
        <Pole popis="Adresa" value={udaje.adresa} onChange={zmen('adresa')} placeholder="napr. Hlavná 1, Bratislava" {...prvy('adresa')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Pole popis="E-mail" type="email" inputMode="email" value={udaje.email} onChange={zmen('email')} />
          <Pole popis="Telefón" type="tel" inputMode="tel" value={udaje.telefon} onChange={zmen('telefon')} />
        </div>
      </div>
      <p className="mt-2 text-[13px] font-medium text-ink-2">Kontakty klienta sa zobrazujú iba v aplikácii, asistent AI ich nedostane.</p>
      {doplnok}
      {admin && (
        <div className="mt-3">
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" checked={aiPovolene} onChange={(e) => setAiPovolene(e.currentTarget.checked)} className="shrink-0" />
            AI asistent pre túto zákazku
          </label>
          <p className="text-[13px] font-medium text-ink-2">Vypnutý asistent sa v zákazke neponúka; kontroly a výpočty fungujú ďalej. Pre celú aplikáciu ho vypnete v Správe (AI).</p>
        </div>
      )}
      <RiadokStavu hlasenie={hlasenie} />
      <div className={PATA_DIALOGU_V_TELE}>
        <Button variant="quiet" onClick={() => onHotovo(null)}>
          Zrušiť
        </Button>
        <Button type="submit" disabled={hlasenie?.druh === 'pracuje'}>
          Uložiť
        </Button>
      </div>
    </form>
  )
}
