'use client'

import { useEffect, useId, useState } from 'react'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { navrhSkriptuZoZakazky, ulozSkript } from '@/lib/agent/akcie'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import { jePolozkaVZakazke, jeVecVZakazke, vetaKroku, zoznam } from '@/lib/agent/texty'
import type { Nezahrnute } from '@/lib/agent/zo-zakazky'
import { plural } from '@/lib/kalkulacia/format'
import { MODULY } from '@/lib/moduly'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { nazovVymery, textPravidla } from '@/lib/zostavy'

/**
 * „Uložiť zákazku ako skript“ (docs/AGENT.md §3) – dialóg s prehľadom krokov zo zákazky (ako vety, položky
 * v rozbalení), názvom a možnosťou vyhodiť krok (klik platí hneď, „Vrátiť“ ho vráti); čo sa do skriptu nedostane,
 * povie veta. Uloží `ulozSkript(vstup, 'zakazka')`. Otvára ho panel agenta (riadok v zákazke aj príkaz „ulož ako
 * skript“) – panel ho iba vykreslí s týmito vlastnosťami.
 */
export type UlozenieSkriptuProps = {
  otvoreny: boolean
  /** predvyplnený názov (z príkazu „ulož ako skript Kúpeľňa“); null = názov zo zákazky */
  nazov: string | null
  onZavri: () => void
  /** skript je uložený (panel obnoví zoznam skriptov a povie vetu) */
  onUlozene: (skript: { id: string; nazov: string }) => void
}

export function UlozenieSkriptu(props: UlozenieSkriptuProps) {
  if (!props.otvoreny) return null
  return <Otvorene {...props} />
}

type Navrh = { kroky: KrokSkriptu[]; nezahrnute: Nezahrnute[] }

/** Veta o tom, čo sa do skriptu nedostane; nič → null. */
export function vetaNezahrnutych(n: readonly Nezahrnute[], nazov: (kod: string) => string): string | null {
  const casti: string[] = []
  const mimo = n.filter((x) => x.mimoCennika > 0)
  if (mimo.length > 0) {
    const pocet = mimo.reduce((s, x) => s + x.mimoCennika, 0)
    casti.push(`${plural(pocet, 'ručná položka', 'ručné položky', 'ručných položiek')} mimo cenníka (${zoznam(mimo.map((x) => nazov(x.modul)))})`)
  }
  const vlastne = n.reduce((s, x) => s + x.vlastne, 0)
  if (vlastne > 0) casti.push(`${plural(vlastne, 'vlastná voľba alebo práca', 'vlastné voľby a práce', 'vlastných volieb a prác')} dynamického konfigurátora`)
  // vlastné karty (05 – „Korok“, kolo k16): skript ich v inej zákazke nemá ako založiť
  const karty = n.flatMap((x) => x.vlastneKarty ?? [])
  if (karty.length > 0) casti.push(`${karty.length === 1 ? 'vlastná karta' : 'vlastné karty'} ${zoznam(karty.map((x) => `„${x}“`))} (${karty.length === 1 ? 'uložte ju' : 'uložte ich'} do Správy – potom ${karty.length === 1 ? 'ju' : 'ich'} skript pridá)`)
  // vlastné výrobky veci (kolo k17 – „Šatník podľa výkresu 06“): skript ich v inej zákazke nemá ako založiť
  const vlastneVeci = n.flatMap((x) => x.vlastneVeci ?? [])
  if (vlastneVeci.length > 0) casti.push(`${vlastneVeci.length === 1 ? 'vlastný výrobok' : 'vlastné výrobky'} ${zoznam(vlastneVeci.map((x) => `„${x}“`))} (${vlastneVeci.length === 1 ? 'uložte ho' : 'uložte ich'} do Správy – potom ${vlastneVeci.length === 1 ? 'ho' : 'ich'} skript pridá)`)
  // texty do ponuky (kolo k17 – dekor) patria iba tejto zákazke
  const texty = [...new Set(n.flatMap((x) => x.texty ?? []))]
  if (texty.length > 0) casti.push(`texty do ponuky (${zoznam(texty.map((x) => x.toLocaleLowerCase('sk')))}) – patria iba tejto zákazke`)
  const veci = n.reduce((s, x) => s + (x.upravyVeci ?? 0), 0)
  const zvycajne = n.reduce((s, x) => s + (x.upravyZvycajne ?? 0), 0)
  // pomenované úpravy (vynechané miestnosti, vypnutý riadok, čísla pravidiel – kolo k16) ich rečou
  const pomenovane = n.flatMap((x) => x.upravyPomenovane ?? [])
  const upravy = n.reduce((s, x) => s + x.upravy, 0) - veci - zvycajne - pomenovane.length
  if (upravy > 0) {
    casti.push(`ručné úpravy pri ${plural(upravy, 'práci', 'prácach', 'prácach')} (vybrané miestnosti, vlastné množstvo alebo prepnuté súčasti – skript použije predvolené)`)
  }
  // veci (kusy po miestnostiach) ich rečou – kolo k22 (A1): kusy po miestnostiach skript nesie (`miestaVeci`), nedostanú
  // sa prepnuté riadky a kusy bez miestnosti
  if (veci > 0) casti.push(`ručné úpravy pri ${plural(veci, 'veci', 'veciach', 'veciach')} (prepnuté riadky alebo kusy mimo miestností – skript dá predvolené riadky a kusy na predvolené miesto)`)
  // veci v mriežke so zvyčajnými počtami (kolo k15): skript dá zvyčajné počty podľa miestností cieľovej zákazky
  if (zvycajne > 0) casti.push(`ručné úpravy pri ${plural(zvycajne, 'veci', 'veciach', 'veciach')} v mriežke (upravené počty v miestnostiach, počty na kus alebo prepnuté riadky – skript dá zvyčajné počty a predvolené hodnoty)`)
  if (pomenovane.length > 0) casti.push(`úpravy, ktoré skript spraví podľa definície: ${zoznam(pomenovane)}`)
  const opakovane = n.reduce((s, x) => s + x.opakovane, 0)
  if (opakovane > 0) casti.push(`${plural(opakovane, 'opakovaná položka', 'opakované položky', 'opakovaných položiek')} (do skriptu ide raz)`)
  const veta = casti.length > 0 ? `Do skriptu sa nedostanú ${zoznam(casti)}.` : null
  // konfigurátor so štartom „Podľa zákazky“, ktorého voľby nie sú tým štartom (kolo k17): uloží sa, ako je
  const bezZakazky = n.filter((x) => x.bezZakazky).map((x) => nazov(x.modul))
  const vetaZakazky = bezZakazky.length > 0 ? `${zoznam(bezZakazky)} sa ${bezZakazky.length === 1 ? 'uloží' : 'uložia'} tak, ako ${bezZakazky.length === 1 ? 'je' : 'sú'} teraz – v inej zákazke sa podľa jej obsahu neprispôsobí.` : null
  // kolo k22 (A1): kusy vecí po miestnostiach skript nesie menom a druhom miestnosti – čo v inej zákazke nemá kam, povie
  const miesta = n.reduce((s, x) => s + (x.miestaVeci ?? 0), 0)
  const vetaMiest = miesta > 0 ? `Kusy ${plural(miesta, 'veci', 'vecí', 'vecí')} po miestnostiach dá skript v inej zákazke do miestností s rovnakým názvom alebo druhom – čo tam nebude, vynechá a povie to.` : null
  return [veta, vetaZakazky, vetaMiest].filter((x): x is string => x !== null).join(' ') || null
}

function Otvorene({ nazov: nazovZPrikazu, onZavri, onUlozene }: UlozenieSkriptuProps) {
  const obchod = useObchod()
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const vymery = useRozpocet((s) => s.rozpocet.vymery)
  const idKrokov = useId()
  const [navrh, setNavrh] = useState<Navrh | null>(null)
  const [nazov, setNazov] = useState('')
  const [vyhodene, setVyhodene] = useState<ReadonlySet<number>>(new Set())
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>({ druh: 'pracuje', text: 'Pripravujem prehľad zákazky…' })
  const [chybaNazvu, setChybaNazvu] = useState<string | null>(null)
  const nazovModulu = (kod: string) => moduly.find((m) => m.kod === kod)?.nazov ?? MODULY.find((m) => m.kod === kod)?.nazov ?? kod
  // kolo k20 (C2): výskyty vecí v kroku ako „veci“ („Zvoliť 6 vecí v konfigurátore Elektrospotrebiče“); kolo k21 (C12):
  // materiál a výrobky ako „položky“ („Zvoliť 10 položiek v Stavbe – materiál“)
  const konfiguratory = useKonfiguratoryZakazky()
  const jeVec = jeVecVZakazke(moduly, konfiguratory)
  const jePolozka = jePolozkaVZakazke(moduly, konfiguratory)

  useEffect(() => {
    let zruseny = false
    void (async () => {
      // prehľad je nad uloženým stavom zákazky
      await obchod.cakajNaUlozenie()
      const v = await navrhSkriptuZoZakazky().catch(() => null)
      if (zruseny) return
      if (!v || !v.ok) {
        setHlasenie({ druh: 'chyba', text: v?.sprava ?? 'Prehľad zákazky sa nepodarilo pripraviť. Skúste to znova.' })
        return
      }
      setNavrh(v.navrh)
      setNazov(nazovZPrikazu?.trim() || v.nazov)
      setHlasenie(null)
    })()
    return () => {
      zruseny = true
    }
  }, [obchod, nazovZPrikazu])

  const kroky = navrh?.kroky ?? []
  const ostavajuce = kroky.filter((_, i) => !vyhodene.has(i))
  const pracuje = hlasenie?.druh === 'pracuje'

  async function uloz() {
    if (!navrh || ostavajuce.length === 0) return
    if (!nazov.trim()) {
      setChybaNazvu('Zadajte názov skriptu.')
      return
    }
    setChybaNazvu(null)
    setHlasenie({ druh: 'pracuje', text: 'Ukladám skript…' })
    const v = await ulozSkript({ nazov, frazy: [], kroky: ostavajuce }, 'zakazka').catch(() => null)
    if (!v || !v.ok) {
      if (v?.pole === 'nazov') {
        setChybaNazvu(v.sprava)
        setHlasenie(null)
      } else setHlasenie({ druh: 'chyba', text: v?.sprava ?? 'Skript sa nepodarilo uložiť. Skúste to znova.' })
      return
    }
    onUlozene(v.skript)
  }

  const vetaMimo = navrh ? vetaNezahrnutych(navrh.nezahrnute, nazovModulu) : null
  const prazdny = navrh !== null && kroky.length === 0

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Uložiť zákazku ako skript"
      popis="Skript nabudúce pridá to isté jedným klikom – bez AI."
      sirka="siroky"
      rz="ulozenie-skriptu"
      paticka={
        <>
          <Button variant="quiet" onClick={onZavri}>
            {prazdny ? 'Zavrieť' : 'Zrušiť'}
          </Button>
          {!prazdny && (
            <Button data-rz="ulozit-skript" onClick={() => void uloz()} disabled={pracuje || !navrh || ostavajuce.length === 0}>
              Uložiť skript
            </Button>
          )}
        </>
      }
    >
      {prazdny ? (
        <p className="text-[15px] text-ink-2">Zákazka zatiaľ nemá nič, čo by sa dalo uložiť. Vyberte konfigurátory a položky a skúste to znova.</p>
      ) : (
        navrh && (
          <div className="grid gap-5">
            <Pole
              popis="Názov skriptu"
              value={nazov}
              onChange={(e) => setNazov(e.target.value)}
              chyba={chybaNazvu ?? undefined}
              maxLength={120}
              data-autofocus=""
              placeholder="napr. Kúpeľňa komplet"
            />
            <section aria-labelledby={idKrokov}>
              <h3 id={idKrokov} className="text-sm font-bold">
                Čo skript spraví
              </h3>
              <ol className="mt-2 overflow-hidden rounded-card border border-line" data-rz="kroky-skriptu">
                {kroky.map((k, i) => {
                  const veta = vetaKroku(k, nazovModulu, jeVec, jePolozka)
                  if (vyhodene.has(i)) {
                    return (
                      <li key={i} className="flex min-h-11 items-center gap-2 border-t border-line-2 px-3 text-sm text-ink-2 first:border-t-0" data-rz="vyhodeny-krok">
                        <span className="min-w-0 flex-1 py-2.5 line-through">{veta}</span>
                        <Button variant="link" size="tight" onClick={() => setVyhodene(new Set([...vyhodene].filter((x) => x !== i)))}>
                          Vrátiť
                        </Button>
                      </li>
                    )
                  }
                  return (
                    <li key={i} className="flex items-start gap-2 border-t border-line-2 px-3 first:border-t-0" data-rz="krok-skriptu">
                      <div className="min-w-0 flex-1 py-1 text-[15px]">
                        {k.druh === 'polozky' ? (
                          <Rozbalenie nazov={<span className="font-medium">{veta}</span>} triedaTlacidla="-ml-2 text-[15px] text-ink" triedaObsahu="pb-2 pl-6">
                            <ul className="grid gap-1 text-sm text-ink-2">
                              {k.polozky.map((p) => (
                                <li key={p.katalogPolozkaId} className="flex flex-wrap justify-between gap-x-3">
                                  <span className="min-w-0 wrap-anywhere text-ink">{p.nazov}</span>
                                  <span>{textPravidla(p.pravidlo, '', (kod) => nazovVymery(kod, vymery))}</span>
                                </li>
                              ))}
                            </ul>
                          </Rozbalenie>
                        ) : (
                          <p className="py-2.5 pl-6">{veta}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Vyhodiť krok: ${veta}`}
                        title="Vyhodiť krok"
                        onClick={() => setVyhodene(new Set([...vyhodene, i]))}
                        className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
                      >
                        <Icon name="zavriet" />
                      </button>
                    </li>
                  )
                })}
              </ol>
              {vetaMimo && <p className="mt-2 text-[13px] font-medium text-ink-2">{vetaMimo}</p>}
              {ostavajuce.length === 0 && <p className="mt-2 text-[13px] font-semibold text-warn-ink">Nechajte v skripte aspoň jeden krok.</p>}
            </section>
          </div>
        )
      )}
      <RiadokStavu hlasenie={hlasenie} />
    </Dialog>
  )
}
