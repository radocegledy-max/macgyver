'use client'

import { useState } from 'react'
import { Pole, TextovePole } from '@/components/ui/Pole'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { ulozTextyPonuky } from '@/lib/sprava/akcie'
import type { TextyPonuky } from '@/lib/sprava/typy'
import { textyPonukySchema } from '@/lib/sprava/vstupy'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { BoxCasti, TeloBoxu } from './spolocne'
import type { Obnovenie } from './texty'
import { PataFormulara } from '@/components/ui/PataFormulara'

type Polia = { uvod: string; zaver: string; platnostDni: string }

const poliaZ = (t: TextyPonuky): Polia => ({ uvod: t.uvod, zaver: t.zaver, platnostDni: String(t.platnostDni) })

const rozdielne = (a: Polia, b: Polia) => a.uvod !== b.uvod || a.zaver !== b.zaver || a.platnostDni.trim() !== b.platnostDni

/** Hláška pri poli platnosti (celé číslo – iný text ako hláška schémy pre číslo). */
const CHYBA_PLATNOSTI = 'Platnosť ponuky je celé číslo dní od 1 do 365.'

/**
 * Texty ponuky (Koncept 2 §4): úvod nad položkami, záver pod súčtami a platnosť ponuky v dňoch – idú do náhľadu, na
 * obrazovku Ponuka a do PDF. Verzia riadku je spoločná s ostatnými časťami Firma a ponuka (nastavenia sú jeden riadok),
 * preto ju časť berie od rodiča (`verziaRiadku`) a po uložení mu vráti nové texty (`onUlozene`).
 */
export function CastTextovPonuky({
  texty,
  verziaRiadku,
  onUlozene,
  onObnov,
}: {
  texty: TextyPonuky
  /** aktuálna verzia riadku nastavení (po uložení inej časti sa zmení) */
  verziaRiadku: number
  onUlozene: (t: TextyPonuky) => void
  /** po konflikte súbežnej úpravy: čerstvé nastavenia a texty zo servera */
  onObnov: () => Promise<Obnovenie>
}) {
  const [polia, setPolia] = useState<Polia>(() => poliaZ(texty))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const ulozene = poliaZ(texty)
  const zmenene = rozdielne(polia, ulozene)
  // čerstvé texty zo servera (iná časť načítala znova) prevezme formulár, iba ak v ňom nič nemeníte
  const [zdroj, setZdroj] = useState(texty)
  if (texty !== zdroj) {
    setZdroj(texty)
    if (!rozdielne(polia, poliaZ(zdroj))) setPolia(ulozene)
  }

  const zmen = (k: keyof Polia) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const nacitajZnova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const o = await onObnov()
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setPolia(poliaZ(o.texty))
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Texty sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  const uloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    const dni = polia.platnostDni.trim()
    const vstup = { uvod: polia.uvod, zaver: polia.zaver, platnostDni: /^\d+$/.test(dni) ? Number(dni) : Number.NaN }
    const v = textyPonukySchema.safeParse(vstup)
    if (!v.success) {
      const noveChyby: Record<string, string> = {}
      for (const i of v.error.issues) {
        const pole = String(i.path[0] ?? '')
        if (!(pole in noveChyby)) noveChyby[pole] = pole === 'platnostDni' ? CHYBA_PLATNOSTI : i.message
      }
      setChyby(noveChyby)
      poOdoslani()
      return setHlasenie(null)
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozTextyPonuky(vstup, verziaRiadku)
    if (!o.ok) {
      return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })
    }
    setPolia(poliaZ(o.texty))
    onUlozene(o.texty)
    setHlasenie({ druh: 'ok', text: 'Texty ponuky sú uložené.' })
  }

  return (
    <BoxCasti id="texty-ponuky" nadpis="Texty ponuky" popis="Úvod a záver dostane klient v každej ponuke – v náhľade aj v PDF. Prázdny text sa nevypíše.">
      <form
        noValidate
        aria-label="Texty ponuky"
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <TeloBoxu>
          <div ref={obal} className="grid gap-5">
            <TextovePole
              popis="Úvod"
              rows={4}
              value={polia.uvod}
              onChange={zmen('uvod')}
              chyba={chyby.uvod}
              maxLength={10_000}
              placeholder="napr. Ďakujeme za záujem. Na základe obhliadky vám posielame cenovú ponuku…"
              napoveda="Nad položkami ponuky, za názvom."
            />
            <TextovePole
              popis="Záver"
              rows={4}
              value={polia.zaver}
              onChange={zmen('zaver')}
              chyba={chyby.zaver}
              maxLength={10_000}
              placeholder="napr. Termín realizácie dohodneme po podpise zmluvy…"
              napoveda="Pod súčtami ponuky."
            />
            <Pole
              popis="Platnosť ponuky"
              jednotka="dní"
              inputMode="numeric"
              value={polia.platnostDni}
              onChange={zmen('platnostDni')}
              chyba={chyby.platnostDni}
              napoveda="Ponuka platí od dátumu vydania, 1 až 365 dní."
              className="sm:max-w-xs"
            />
          </div>
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť texty ponuky" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}
