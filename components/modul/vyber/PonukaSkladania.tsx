'use client'

import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Pole } from '@/components/ui/Pole'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import type { Polozka } from '@/lib/kalkulacia'
import { otazkaOdstranenia, oznamSekcie } from '@/lib/konfigurator/sekcie'
import { indexKrokuSekcie, krokySkladania } from '@/lib/konfigurator/skladanie'
import type { PolozkaPalety } from '@/lib/paleta'
import { CHYBA_PRAZDNEHO_NAZVU, NAJDLHSI_NAZOV_SEKCIE, odstranSekciu, polozkySekcie, premenujSekciu, pridajSekciu } from '@/lib/operacie'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { useObchod } from '@/lib/store/react'
import { SEL_NADPISU, useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import { DialogUlozitZostavu, mozeUlozitZostavu } from './UlozitAkoZostavu'

type DialogKroku = 'zostava' | 'pridat-sekciu' | 'premenovat' | 'odstranit' | null

/** Koreň obrazovky konfigurátora (oznámenia pre čítačky) – iba z obsluhy udalosti. */
const korenKonfiguratora = () => document.querySelector<HTMLElement>('[data-rz="konfigurator"]')

/**
 * Ponuka ⋯ vpravo v riadku záložiek sekcií (Vzhľad B §4.4) – všetko, čo k vyberaniu netreba stále vidieť: Upraviť
 * v tabuľke, Uložiť výber ako zostavu, Zobraziť náklad a zisk (prepínač interných údajov; nákup, prirážka a zisk
 * vidíte iba vy), správa sekcií (Pridať / Premenovať / Odstrániť sekciu) a (Admin) Nastavenia konfigurátora. Sekcie sa
 * menia operáciami (jedno Vrátiť zmenu); neprázdnu sekciu odstráni až potvrdenie.
 */
export function PonukaSkladania({ polozkyKroku, polozkyModulu }: { polozkyKroku: readonly Polozka[]; polozkyModulu: readonly Polozka[] }) {
  const obchod = useObchod()
  const { kod, katalog, upravy, aktivny, interne, nastavInterne, prejdi } = useKonfigurator()
  const data = useDataVyberu()
  const [dialog, setDialog] = useState<DialogKroku>(null)
  const sekciaId = aktivny.sekciaId
  const zavri = () => setDialog(null)
  // „Pridať sekciu“ aj v palete Ctrl K (otvorí ten istý dialóg)
  const akciePalety = useMemo<PolozkaPalety[]>(
    () =>
      upravy
        ? [{ id: 'akcia-pridat-sekciu', tag: '+', nazov: 'Pridať sekciu', druh: `Akcia · ${katalog.nazov}`, skupina: katalog.skupina, odZnakov: 1, ciel: { akcia: () => setDialog('pridat-sekciu') } }]
        : [],
    [upravy, katalog],
  )
  usePolozkyPalety(akciePalety)

  const polozky: PolozkaPonuky[] = [{ text: 'Upraviť v tabuľke', onClick: () => prejdi({ pohlad: 'tabulka' }), rz: 'upravit-v-tabulke' }]
  if (upravy && mozeUlozitZostavu(data, polozkyKroku)) polozky.push({ text: 'Uložiť výber ako zostavu', onClick: () => setDialog('zostava'), rz: 'ulozit-ako-zostavu' })
  polozky.push({
    druh: 'prepinac',
    text: (
      <span className="block">
        Zobraziť náklad a zisk
        <span className="block text-[13px] font-medium text-ink-2">nákup a prirážka – vidíte iba vy, klient nie</span>
      </span>
    ),
    zapnuty: interne,
    onClick: () => nastavInterne(!interne),
    rz: 'prepinac-internych',
  })
  if (upravy) {
    polozky.push({ druh: 'oddelovac' }, { text: 'Pridať sekciu', onClick: () => setDialog('pridat-sekciu'), rz: 'pridat-sekciu' })
    if (sekciaId) {
      polozky.push({ text: 'Premenovať sekciu', onClick: () => setDialog('premenovat'), rz: 'premenovat-sekciu' })
      polozky.push({
        text: 'Odstrániť sekciu',
        nebezpecna: true,
        rz: 'odstranit-sekciu',
        onClick: () => {
          // prázdnu sekciu hneď (Vrátiť zmenu ju vráti), neprázdnu po potvrdení
          if (polozkySekcie(obchod.stav().rozpocet, kod, sekciaId).length === 0) odstran(sekciaId)
          else setDialog('odstranit')
        },
      })
    }
  }
  if (data.spravaCennika) polozky.push({ druh: 'oddelovac' }, { druh: 'odkaz', text: 'Nastavenia konfigurátora', href: trasaKonfiguratora(kod), rz: 'nastavenia-konfiguratora' })

  /** Index kroku sekcie po zmene (kroky sa prepočítajú z novej podoby zákazky). */
  const krokSekcie = (id: string) => {
    const m = obchod.stav().rozpocet.moduly.find((x) => x.kod === kod)
    return indexKrokuSekcie(krokySkladania(data.cennik?.sekcie ?? null, m?.sekcie ?? [], katalog.nazov), id)
  }

  const odstran = (id: string) => {
    const r = obchod.stav().rozpocet
    const s = r.moduly.find((m) => m.kod === kod)?.sekcie.find((x) => x.id === id)
    if (!s) return
    const pocet = polozkySekcie(r, kod, id).length
    if (!obchod.vykonaj(odstranSekciu(r, kod, id)).ok) return
    flushSync(zavri)
    oznamCitacke(korenKonfiguratora(), oznamSekcie({ druh: 'odstranena', nazov: s.nazov, pocet }))
    document.querySelector<HTMLElement>(SEL_NADPISU)?.focus()
  }

  return (
    <>
      <PonukaAkcii nazov={`Ďalšie akcie – ${katalog.nazov}`} polozky={polozky} rz="ponuka-kroku" />
      {dialog === 'zostava' && <DialogUlozitZostavu krok={aktivny.nazov} polozkyKroku={polozkyKroku} polozkyModulu={polozkyModulu} onZavri={zavri} />}
      {dialog === 'pridat-sekciu' && (
        <DialogNazvuSekcie
          nadpis="Pridať sekciu"
          popis="Nová sekcia bude ďalšou záložkou tohto konfigurátora."
          tlacidlo="Pridať sekciu"
          onZavri={zavri}
          onUloz={(nazov) => {
            const id = globalThis.crypto.randomUUID()
            const v = obchod.vykonaj(pridajSekciu(kod, id, nazov))
            if (!v.ok) return v.chyba
            flushSync(zavri)
            oznamCitacke(korenKonfiguratora(), oznamSekcie({ druh: 'pridana', nazov }))
            const i = krokSekcie(id)
            if (i >= 0) prejdi({ index: i })
            return null
          }}
        />
      )}
      {dialog === 'premenovat' && sekciaId && (
        <DialogNazvuSekcie
          nadpis="Premenovať sekciu"
          tlacidlo="Uložiť"
          pociatocny={aktivny.nazov}
          onZavri={zavri}
          onUloz={(nazov) => {
            const v = premenujSekciu(obchod.stav().rozpocet, kod, sekciaId, nazov)
            if (!v.ok) return v.chyba
            if (v.operacie.length > 0) {
              const x = obchod.vykonaj(v.operacie)
              if (!x.ok) return x.chyba
              oznamCitacke(korenKonfiguratora(), oznamSekcie({ druh: 'premenovana', nazov: nazov.trim() }))
            }
            flushSync(zavri)
            // premenovaná sekcia cenníka môže byť iným krokom (párovanie podľa názvu) – ostaň na nej
            const i = krokSekcie(sekciaId)
            if (i >= 0) prejdi({ index: i }, { nahradit: true })
            return null
          }}
        />
      )}
      {dialog === 'odstranit' && sekciaId && (
        <Dialog
          otvoreny
          onZavri={zavri}
          nadpis={otazkaOdstranenia(aktivny.nazov, polozkyKroku.length)}
          popis="Vrátiť zmenu (Ctrl Z) vráti sekciu aj položky na pôvodné miesto."
          rz="odstranit-sekciu"
          paticka={
            <>
              <Button variant="quiet" size="md" onClick={zavri}>
                Zrušiť
              </Button>
              <Button variant="primary" size="md" onClick={() => odstran(sekciaId)} data-autofocus="">
                Odstrániť sekciu
              </Button>
            </>
          }
        >
          <p className="text-base">Položky sekcie sa odstránia z ponuky aj zo zákazky.</p>
        </Dialog>
      )}
    </>
  )
}

/** Dialóg s poľom „Názov sekcie“ (pridanie, premenovanie): Enter uloží, prázdny názov ukáže hlášku pri poli. */
function DialogNazvuSekcie({
  nadpis,
  popis,
  tlacidlo,
  pociatocny = '',
  onZavri,
  onUloz,
}: {
  nadpis: string
  popis?: string
  tlacidlo: string
  pociatocny?: string
  onZavri: () => void
  /** vráti hlášku chyby (dialóg ostane otvorený) alebo null */
  onUloz: (nazov: string) => string | null
}) {
  const [text, setText] = useState(pociatocny)
  const [chyba, setChyba] = useState<string | null>(null)
  const uloz = () => {
    const nazov = text.trim().slice(0, NAJDLHSI_NAZOV_SEKCIE).trim()
    if (!nazov) return setChyba(CHYBA_PRAZDNEHO_NAZVU)
    setChyba(onUloz(nazov))
  }
  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis={nadpis}
      popis={popis}
      rz="nazov-sekcie"
      paticka={
        <>
          <Button variant="quiet" size="md" onClick={onZavri}>
            Zrušiť
          </Button>
          <Button type="submit" form="formular-sekcie" variant="primary" size="md">
            {tlacidlo}
          </Button>
        </>
      }
    >
      <form
        id="formular-sekcie"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          // až po odoslaní: uloženie dialóg zavrie a React po obsluhe ešte číta formulár (FormData s tlačidlom)
          queueMicrotask(uloz)
        }}
      >
        <Pole
          popis="Názov sekcie"
          value={text}
          maxLength={NAJDLHSI_NAZOV_SEKCIE}
          onChange={(e) => {
            setText(e.currentTarget.value)
            setChyba(null)
          }}
          onFocus={(e) => e.currentTarget.select()}
          chyba={chyba}
          placeholder="napr. Práce murárske"
          data-autofocus=""
        />
      </form>
    </Dialog>
  )
}
