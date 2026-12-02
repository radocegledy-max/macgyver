'use client'

import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'
import { Pole, TRIEDA_STITKU } from '@/components/ui/Pole'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { PoleIcDph } from '@/components/vies/PoleIcDph'
import { upravZakazku } from '@/lib/data/zakazky'
import { ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { maFiremneUdaje, type KartaZakazky } from '@/lib/pohlady/zakazky'
import type { ViesJson } from '@/lib/vies/typy'
import { dicSchema, icDphSchema, icoSchema } from '@/lib/vies/vstupy'
import { PoleKlienta } from './PoleKlienta'
import { VyberFirmy } from './VyberFirmy'

/** Pole, ktoré dostane focus po otvorení (Ponuka → „Doplniť“ v kontrole pred odoslaním). */
export type FokusUpravy = 'nazov' | 'meno' | 'adresa' | 'icDph'

type ChybyFiremnych = Partial<Record<'ico' | 'dic' | 'icDph', string>>

/** Kontrola IČO, DIČ a IČ DPH pred uložením (rovnaké schémy a hlášky ako na serveri). */
function chybyFiremnych(u: { ico: string; dic: string; icDph: string }): ChybyFiremnych {
  const out: ChybyFiremnych = {}
  for (const [pole, schema] of [
    ['ico', icoSchema],
    ['dic', dicSchema],
    ['icDph', icDphSchema],
  ] as const) {
    const v = schema.safeParse(u[pole])
    if (!v.success) out[pole] = v.error.issues[0]?.message ?? 'Údaj nie je platný.'
  }
  return out
}

/**
 * Úprava názvu zákazky a údajov klienta (Ponuka – „Upraviť“ v hlavičke, údaje zákazky – „Klient a adresa“), v dialógu.
 * Osobné údaje klienta (meno, adresa, e-mail, telefón, firemné údaje) sú iba tu – AI ich odtiaľto nedostane (do ponuky
 * pre klienta ide meno, adresa a IČO / DIČ / IČ DPH odberateľa).
 * Súbežná úprava: `verziaRiadku` zákazky, ktorú používateľ videl (konflikt = hláška).
 *
 * Kolo k9:
 * - pri dvoch a viac aktívnych firmách (alebo keď má zákazka neaktívnu) voľba **Ponuku vystavuje** (čipy firiem) –
 *   týka sa neodoslaných verzií, odoslaná má firmu v snímke;
 * - tiché rozbalenie **Firemné údaje** (IČO, DIČ, IČ DPH s „Overiť vo VIES“) – zatvorené, kým nič nie je vyplnené
 *   (fyzická osoba nemá pôsobiť ako formulár pre firmu); výsledok VIES sa uloží so zákazkou. „Použiť názov a adresu“
 *   vyplní polia Klient a Adresa.
 *
 * Admin tu navyše zapína a vypína AI asistenta pre zákazku (PROMPT bod 6). Ostatné roly ho nevidia (server zmenu
 * `aiPovolene` od nich odmietne). Esc a krížik zatvára dialóg (`Dialog`), Zrušiť tiež.
 *
 * Kolo k24 a-B6: pole Klient našepkáva klientov z predošlých zákaziek firmy (`PoleKlienta`); výber vyplní meno,
 * adresu aj kontakty (telefón, e-mail, IČO, DIČ, IČ DPH s overením VIES) – uložia sa až tlačidlom Uložiť a iba v tejto
 * zákazke.
 */
export function UpravaZakazky({
  karta,
  admin = false,
  firmy,
  onHotovo,
  fokus = 'nazov',
  poznamka,
  doplnok,
}: {
  karta: KartaZakazky
  admin?: boolean
  /** firmy, ktoré vystavujú ponuku (`firmyNaVyber`); vynechané = výber firmy sa neukáže */
  firmy?: readonly FirmaNaVyber[]
  /** uložené (správa pre riadok stavu) alebo zrušené (null) */
  onHotovo: (sprava: string | null) => void
  /** pole s focusom po otvorení (Ponuka → „Doplniť“ chýbajúce meno / adresu / IČ DPH klienta) */
  fokus?: FokusUpravy
  /** veta nad poľami (Ponuka odoslanej verzie: zmena sa prejaví až v novej verzii) */
  poznamka?: string
  /** tichý blok pod poľami (Ponuka: dátum vystavenia a platnosť) */
  doplnok?: ReactNode
}) {
  const id = useId()
  const [udaje, setUdaje] = useState({
    nazov: karta.nazov,
    meno: karta.klient.meno ?? '',
    adresa: karta.klient.adresa ?? '',
    email: karta.klient.email ?? '',
    telefon: karta.klient.telefon ?? '',
    ico: karta.klient.ico ?? '',
    dic: karta.klient.dic ?? '',
    icDph: karta.klient.icDph ?? '',
  })
  const [vies, setVies] = useState<ViesJson | null>(karta.klient.vies)
  const vyberFirmy = firmy !== undefined && ukazatVyberFirmy(firmy, karta.firma.id)
  const [firmaId, setFirmaId] = useState(karta.firma.id)
  const [firemne, setFiremne] = useState(fokus === 'icDph' || maFiremneUdaje(karta.klient))
  const [chyby, setChyby] = useState<ChybyFiremnych>({})
  const [aiPovolene, setAiPovolene] = useState(karta.aiPovolene)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLFormElement>()
  const zmen = (k: keyof typeof udaje) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const h = e.target.value
    setUdaje((u) => ({ ...u, [k]: h }))
    if (k in chyby) setChyby((c) => ({ ...c, [k]: undefined }))
  }
  // prvý focus v dialógu (`Dialog` hľadá `data-autofocus`)
  const prvy = (pole: 'nazov' | 'meno' | 'adresa') => (fokus === pole ? { 'data-autofocus': '' } : {})

  return (
    <form
      ref={obal}
      noValidate
      aria-label={`Upraviť zákazku ${karta.nazov}`}
      onSubmit={async (e) => {
        e.preventDefault()
        const nove = chybyFiremnych(udaje)
        if (Object.keys(nove).length > 0) {
          setChyby(nove)
          setFiremne(true)
          setHlasenie({ druh: 'chyba', text: 'Skontrolujte firemné údaje klienta.' })
          return poOdoslani()
        }
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const v = await upravZakazku(
          karta.id,
          {
            nazov: udaje.nazov,
            klient: {
              meno: udaje.meno,
              adresa: udaje.adresa,
              email: udaje.email,
              telefon: udaje.telefon,
              ico: udaje.ico,
              dic: udaje.dic,
              icDph: udaje.icDph,
              // výsledok VIES platí iba pre to isté IČ DPH – server ho k inému číslu neuloží (zmena čísla ho zruší)
              vies,
            },
            ...(vyberFirmy && firmaId !== karta.firma.id ? { firmaId } : {}),
            ...(admin && aiPovolene !== karta.aiPovolene ? { aiPovolene } : {}),
          },
          karta.verziaRiadku,
        )
        // iná firma = číslo z radu novej firmy (kolo k10) – oznam ho povie
        if (v.ok) onHotovo(`Údaje zákazky „${udaje.nazov.trim()}“ sú uložené.${v.cislo !== karta.cislo ? ` Číslo zákazky je teraz ${v.cislo}.` : ''}`)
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
        {vyberFirmy && <VyberFirmy firmy={firmy} value={firmaId} onVyber={setFirmaId} aktualnaId={karta.firma.id} popis="Dodávateľ ponuky" spravaOdkaz={admin} />}
        <PoleKlienta
          popis="Klient"
          value={udaje.meno}
          onChange={(meno) => setUdaje((u) => ({ ...u, meno }))}
          onVyber={(k) => {
            setUdaje((u) => ({ ...u, meno: k.meno, adresa: k.adresa, email: k.email, telefon: k.telefon, ico: k.ico, dic: k.dic, icDph: k.icDph }))
            setVies(k.vies)
            setChyby({})
            if (k.ico || k.dic || k.icDph) setFiremne(true)
          }}
          okrem={udaje}
          placeholder="napr. Ján Novák"
          {...prvy('meno')}
        />
        <Pole popis="Adresa" value={udaje.adresa} onChange={zmen('adresa')} placeholder="napr. Hlavná 1, Bratislava" {...prvy('adresa')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Pole popis="E-mail" type="email" inputMode="email" value={udaje.email} onChange={zmen('email')} />
          <Pole popis="Telefón" type="tel" inputMode="tel" value={udaje.telefon} onChange={zmen('telefon')} />
        </div>
      </div>
      <Rozbalenie
        nazov="Firemné údaje"
        popis={firemne ? undefined : 'IČO, DIČ a IČ DPH, ak je klient firma'}
        otvorene={firemne}
        onPrepni={setFiremne}
        rz="firemne-udaje"
        className="-mx-2 mt-3"
        triedaObsahu="grid gap-4 px-2 pb-1 pt-2"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Pole popis="IČO" inputMode="numeric" autoComplete="off" value={udaje.ico} onChange={zmen('ico')} chyba={chyby.ico} placeholder="napr. 12345678" />
          <Pole popis="DIČ" inputMode="numeric" autoComplete="off" value={udaje.dic} onChange={zmen('dic')} chyba={chyby.dic} placeholder="napr. 2012345678" />
        </div>
        <PoleIcDph
          value={udaje.icDph}
          onChange={(h) => {
            setUdaje((u) => ({ ...u, icDph: h }))
            if (chyby.icDph) setChyby((c) => ({ ...c, icDph: undefined }))
          }}
          chyba={chyby.icDph}
          vies={vies}
          onVies={setVies}
          nazov={udaje.meno}
          adresa={udaje.adresa}
          onPouzi={({ nazov, adresa }) => setUdaje((u) => ({ ...u, meno: nazov, adresa }))}
          jednoriadkovaAdresa
          autoFocus={fokus === 'icDph'}
        />
      </Rozbalenie>
      <p className="mt-2 text-[13px] font-medium text-ink-2">
        E-mail a telefón klienta sa zobrazujú iba v aplikácii. IČO, DIČ a IČ DPH sú aj v ponuke. AI nedostane nič z toho.
      </p>
      {doplnok}
      {admin && (
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-pas px-3.5 py-2.5 ramik">
          <div className="min-w-0">
            <p id={`${id}-ai`} className={TRIEDA_STITKU}>
              AI pre túto zákazku
            </p>
            <p id={`${id}-ai-popis`} className="mt-0.5 text-xs font-medium text-ink-2">
              Vypnutá AI sa v zákazke nepoužije; skripty, kontroly a výpočty fungujú ďalej.
            </p>
          </div>
          <Prepinac zapnuty={aiPovolene} onPrepni={setAiPovolene} oznacenie={`${id}-ai`} popis={`${id}-ai-popis`} className="-mr-2" />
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
