'use client'

import { useRouter } from 'next/navigation'
import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip, type ChipTone } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'
import { VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import type { PrehladVerzie } from '@/lib/data/typy'
import { aktivujVerziu, porovnajVerzie, vytvorNovuVerziu } from '@/lib/data/verzie'
import { aktivujZakazku } from '@/lib/data/zakazky'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { pohladPorovnania, riadkyVerzii, skratkaVerzie, type KartaZakazky, type PohladPorovnania, type RiadokVerzie } from '@/lib/pohlady/zakazky'
import { PorovnanieVerzii } from './PorovnanieVerzii'

/** Tón štítku stavu verzie (rozpracovaná = akcent, odoslaná = upozornenie, schválená = úspech, zamietnutá = chyba). */
const TON_VERZIE: Record<string, ChipTone> = { rozpracovaná: 'accent', odoslaná: 'upozornenie', schválená: 'uspech', zamietnutá: 'chyba' }

/**
 * Verzie rozpočtu v údajoch zákazky (Vzhľad B §4.6): nadpis časti s „Vytvoriť novú verziu“ (kópia poslednej) vpravo
 * a tabuľka v boxe – Verzia (a štítok „otvorená“), Stav (štítok), Zmena (kedy vytvorená / odoslaná a kto), Suma bez
 * DPH a „Otvoriť“ (staršia verzia iba na čítanie). Číslo ponuky a PDF odoslanej verzie sú v tabuľke Vydané ponuky. Pod
 * tabuľkou tiché rozbalenie „Porovnať verzie“ (dve verzie, rozdiely súčtov, konfigurátorov, položiek a výmer). Verzia
 * sa odosiela v Ponuke (s kontrolou pred odoslaním) alebo zmenou stavu zákazky.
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
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [vyber, setVyber] = useState<{ a: string; b: string } | null>(() =>
    verzie.length >= 2 ? { a: (verzie[1] as RiadokVerzie).id, b: (verzie[0] as RiadokVerzie).id } : null,
  )
  const [porovnanie, setPorovnanie] = useState<{ pohlad: PohladPorovnania; stara: string; nova: string; skratky: { stara: string; nova: string } } | null>(null)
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
    setPorovnanie({ pohlad: pohladPorovnania(o.porovnanie), stara: stara.nazov, nova: nov.nazov, skratky: { stara: skratkaVerzie(stara.cislo), nova: skratkaVerzie(nov.cislo) } })
  }

  const vyberVerzie = (kluc: 'a' | 'b', popis: string) =>
    vyber && (
      <VyberPola popis={popis} value={vyber[kluc]} onChange={(e) => setVyber({ ...vyber, [kluc]: e.target.value })} className="w-44">
        {verzie.map((v) => (
          <option key={v.id} value={v.id}>
            {v.nazov}
          </option>
        ))}
      </VyberPola>
    )

  return (
    <section aria-labelledby={`${id}-nadpis`} data-rz="verzie" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <h2 id={`${id}-nadpis`} className={NADPIS_CASTI}>
          Verzie
        </h2>
        {upravy && posledna && (
          <Button variant="secondary" disabled={pracuje} onClick={() => void nova()}>
            <Icon name="plus" size={16} />
            Vytvoriť novú verziu
            <span className="font-medium text-ink-2">(kópia verzie {posledna.cislo})</span>
          </Button>
        )}
      </div>
      <Tabulka nazov="Verzie" className="mt-3">
        <TabulkaHlavicka>
          <TabulkaStlpec>Verzia</TabulkaStlpec>
          <TabulkaStlpec className="hidden md:table-cell">Stav</TabulkaStlpec>
          <TabulkaStlpec className="hidden lg:table-cell">Zmena</TabulkaStlpec>
          <TabulkaStlpec cislo>
            Suma <span className="max-md:sr-only">bez DPH</span>
          </TabulkaStlpec>
          <TabulkaStlpec>
            <span className="sr-only">Akcie</span>
          </TabulkaStlpec>
        </TabulkaHlavicka>
        <tbody>
          {verzie.map((v) => {
            const [kedy, kto] = v.kto.split(' · ')
            return (
              <TabulkaRiadok key={v.id} data-verzia={v.cislo} data-vydana={v.uzamknuta ? v.cislo : undefined} vybrany={v.otvorena}>
                <TabulkaBunka>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[15px] font-bold">{v.nazov}</span>
                    {v.otvorena && <Chip tone="accent">otvorená</Chip>}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] font-medium text-ink-2 md:hidden">
                    {v.stav}
                  </span>
                  <span className="block text-[13px] font-medium text-ink-2 lg:hidden">{v.kto}</span>
                </TabulkaBunka>
                <TabulkaBunka className="hidden md:table-cell">
                  <Chip tone={TON_VERZIE[v.stav] ?? 'neutral'} data-rz="stav-verzie">
                    {v.stav}
                  </Chip>
                </TabulkaBunka>
                <TabulkaBunka className="hidden text-sm font-medium lg:table-cell">
                  <span className="block whitespace-nowrap num">{kedy}</span>
                  {kto && <span className="block text-[13px] text-ink-2">{kto}</span>}
                </TabulkaBunka>
                <TabulkaBunka cislo className="text-[15px] font-extrabold">
                  {eur(v.bezDph)}
                  <span className="sr-only"> bez DPH</span>
                </TabulkaBunka>
                <TabulkaBunka className="w-px pl-1 text-right">
                  {!v.otvorena && !karta.archivovana && (
                    <Button variant="quiet" size="tight" className="px-2.5" disabled={pracuje} onClick={() => void otvor(v)} aria-label={`Otvoriť verziu ${v.cislo}`}>
                      Otvoriť
                    </Button>
                  )}
                </TabulkaBunka>
              </TabulkaRiadok>
            )
          })}
        </tbody>
      </Tabulka>
      <RiadokStavu hlasenie={hlasenie} />
      {verzie.length >= 2 && vyber && (
        <Rozbalenie nazov="Porovnať verzie" rz="porovnat-verzie" className="mt-3" triedaObsahu="mt-1">
          <div role="group" aria-label="Porovnanie verzií" className="flex flex-wrap items-end gap-3 rounded-card bg-card px-5 py-4 ramik">
            {vyberVerzie('a', 'Verzia')}
            {vyberVerzie('b', 'S verziou')}
            <Button variant="secondary" disabled={pracuje || vyber.a === vyber.b} onClick={() => void porovnaj()}>
              Porovnať
            </Button>
          </div>
          {porovnanie && <PorovnanieVerzii pohlad={porovnanie.pohlad} stara={porovnanie.stara} nova={porovnanie.nova} skratky={porovnanie.skratky} />}
        </Rozbalenie>
      )}
    </section>
  )
}
