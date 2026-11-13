'use client'

import { useRouter } from 'next/navigation'
import { useId, useMemo, useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { cx } from '@/components/ui/cx'
import type { PrehladVerzie } from '@/lib/data/typy'
import { aktivujVerziu, porovnajVerzie, vytvorNovuVerziu } from '@/lib/data/verzie'
import { aktivujZakazku } from '@/lib/data/zakazky'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { adresaPdfVerzie } from '@/lib/pohlady/ponuka'
import { pohladPorovnania, riadkyVerzii, type KartaZakazky, type PohladPorovnania, type RiadokVerzie } from '@/lib/pohlady/zakazky'
import { PorovnanieVerzii } from './PorovnanieVerzii'

/**
 * Verzie rozpočtu v údajoch zákazky (Koncept 3 §4.6): zoznam riadkov – verzia a stav slovom, pri odoslanej číslo
 * ponuky, kto a kedy ju vytvoril / odoslal, vpravo jedna suma (bez DPH), PDF vydanej ponuky (odoslaná verzia = vydaná
 * ponuka) a „Otvoriť“ (staršia verzia iba na čítanie). Pod zoznamom „Vytvoriť novú verziu“ (kópia poslednej) a tiché
 * zbalené „Porovnať verzie“ (dve verzie, rozdiely súčtov, konfigurátorov, položiek a výmer). Verzia sa odosiela
 * v Ponuke (s kontrolou pred odoslaním) alebo zmenou stavu zákazky.
 */
export function VerzieZakazky({
  karta,
  verzie: zdroj,
  upravy,
  otvorenaVerziaId,
}: {
  karta: KartaZakazky
  /** verzie zákazky zo servera (po zmene sa stránka obnoví) */
  verzie: readonly PrehladVerzie[]
  /** smie vytvoriť novú verziu (Admin, Rozpočtár, nearchivovaná zákazka) */
  upravy: boolean
  /** verzia otvorená v aplikácii (iba ak je zákazka aktívna) */
  otvorenaVerziaId: string | null
}) {
  const router = useRouter()
  const id = useId()
  const verzie = useMemo(() => riadkyVerzii([...zdroj].sort((a, b) => b.cislo - a.cislo), otvorenaVerziaId), [zdroj, otvorenaVerziaId])
  const cislaPonuk = useMemo(() => new Map(zdroj.map((v) => [v.id, v.cisloPonuky])), [zdroj])
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [vyber, setVyber] = useState<{ a: string; b: string } | null>(() =>
    verzie.length >= 2 ? { a: (verzie[1] as RiadokVerzie).id, b: (verzie[0] as RiadokVerzie).id } : null,
  )
  const [porovnanie, setPorovnanie] = useState<{ pohlad: PohladPorovnania; stara: string; nova: string } | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const posledna = verzie.find((v) => v.posledna)
  // nová verzia (viac riadkov) – predvolený výber porovnania: dve najnovšie
  const [predoslyPocet, setPredoslyPocet] = useState(verzie.length)
  if (predoslyPocet !== verzie.length) {
    setPredoslyPocet(verzie.length)
    setVyber(verzie.length >= 2 ? { a: (verzie[1] as RiadokVerzie).id, b: (verzie[0] as RiadokVerzie).id } : null)
  }

  const otvor = async (v: RiadokVerzie) => {
    setHlasenie({ druh: 'pracuje', text: `Otvára sa ${v.nazov.toLowerCase()}…` })
    // posledná verzia: cookie bez pevnej verzie (vždy najnovšia), staršia: konkrétna verzia na prezretie
    const o = v.posledna ? await aktivujZakazku(karta.id) : await aktivujVerziu(v.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    router.push(TRASY.konfiguratory)
  }

  const nova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(karta.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    router.refresh()
  }

  const porovnaj = async () => {
    if (!vyber) return
    const a = verzie.find((v) => v.id === vyber.a)
    const b = verzie.find((v) => v.id === vyber.b)
    if (!a || !b) return
    setHlasenie({ druh: 'pracuje', text: 'Porovnáva sa…' })
    // staršia → novšia bez ohľadu na poradie výberu
    const [stara, nov] = a.cislo <= b.cislo ? [a, b] : [b, a]
    const o = await porovnajVerzie(stara.id, nov.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie(null)
    setPorovnanie({ pohlad: pohladPorovnania(o.porovnanie), stara: stara.nazov, nova: nov.nazov })
  }

  const vyberVerzie = (kluc: 'a' | 'b', popis: string) =>
    vyber && (
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {popis}
        <select value={vyber[kluc]} onChange={(e) => setVyber({ ...vyber, [kluc]: e.target.value })} className={cx(TRIEDA_POLA, 'w-40 pr-8 font-normal')}>
          {verzie.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nazov}
            </option>
          ))}
        </select>
      </label>
    )

  return (
    <section aria-labelledby={`${id}-nadpis`} data-rz="verzie" className="mt-10">
      <h2 id={`${id}-nadpis`} className="text-lg font-bold">
        Verzie
      </h2>
      <ul className="mt-3 border-b border-line" aria-labelledby={`${id}-nadpis`}>
        {verzie.map((v) => {
          const cisloPonuky = v.uzamknuta ? cislaPonuk.get(v.id) : null
          return (
            <li key={v.id} data-verzia={v.cislo} data-vydana={v.uzamknuta ? v.cislo : undefined} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
              <span className="min-w-0 flex-[1_1_260px]">
                <span className="block font-semibold">
                  {v.nazov}
                  <span className="font-normal text-ink-2">
                    {' · '}
                    {v.stav}
                    {cisloPonuky ? ` · ponuka ${cisloPonuky}` : ''}
                    {v.otvorena ? ' · otvorená' : ''}
                  </span>
                </span>
                <span className="block text-sm text-ink-2">{v.kto}</span>
              </span>
              <span className="ml-auto flex items-center gap-1">
                <span className="font-semibold num">
                  {eur(v.bezDph)}
                  <span className="sr-only"> bez DPH</span>
                </span>
                {v.uzamknuta && (
                  <a href={adresaPdfVerzie(v.id)} aria-label={`PDF ponuky – ${v.nazov}`} className={buttonClass({ variant: 'quiet', size: 'tight', className: 'px-2' })}>
                    <Icon name="sipkaDole" size={16} strokeWidth={2.2} />
                    PDF
                  </a>
                )}
                {!v.otvorena && !karta.archivovana && (
                  <Button variant="quiet" size="tight" className="px-2" disabled={pracuje} onClick={() => void otvor(v)} aria-label={`Otvoriť verziu ${v.cislo}`}>
                    Otvoriť
                  </Button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <RiadokStavu hlasenie={hlasenie} />
      {upravy && posledna && (
        <Button variant="secondary" className="mt-4" disabled={pracuje} onClick={() => void nova()}>
          Vytvoriť novú verziu
          <span className="font-normal text-ink-2">(kópia verzie {posledna.cislo})</span>
        </Button>
      )}
      {verzie.length >= 2 && vyber && (
        <Rozbalenie nazov="Porovnať verzie" rz="porovnat-verzie" className="mt-4" triedaObsahu="px-1 pb-2">
          <div role="group" aria-label="Porovnanie verzií" className="mt-2 flex flex-wrap items-end gap-3">
            {vyberVerzie('a', 'Verzia')}
            {vyberVerzie('b', 'S verziou')}
            <Button variant="secondary" disabled={pracuje || vyber.a === vyber.b} onClick={() => void porovnaj()}>
              Porovnať
            </Button>
          </div>
          {porovnanie && <PorovnanieVerzii pohlad={porovnanie.pohlad} stara={porovnanie.stara} nova={porovnanie.nova} />}
        </Rozbalenie>
      )}
    </section>
  )
}
