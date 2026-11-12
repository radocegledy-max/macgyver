'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { aktivujZakazku } from '@/lib/data/zakazky'
import { aktivujVerziu, odosliVerziu, porovnajVerzie, vytvorNovuVerziu, zoznamVerzii } from '@/lib/data/verzie'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { pohladPorovnania, riadkyVerzii, type KartaZakazky, type PohladPorovnania, type RiadokVerzie } from '@/lib/pohlady/zakazky'
import { PorovnanieVerzii } from './PorovnanieVerzii'
import { RiadokStavu, Stitok, type Hlasenie } from './spolocne'

const SELECT = 'h-11 rounded-xl bg-card-2 px-3 text-sm font-medium'

/**
 * Verzie rozpočtu zákazky (nad rámec dizajnu, R20) – karta v detaile zákazky: zoznam verzií (číslo, stav, kto
 * a kedy odoslal, suma bez DPH), otvorenie verzie (staršia = iba na čítanie), „Odoslať verziu“ s potvrdením
 * (uzamkne ju), „Nová verzia“ (kópia poslednej) a porovnanie dvoch verzií.
 */
export function VerzieZakazky({
  karta,
  upravy,
  otvorenaVerziaId,
  className = 'border-t border-line p-3 md:p-5',
}: {
  karta: KartaZakazky
  upravy: boolean
  otvorenaVerziaId: string | null
  /** obal sekcie (predvolene panel pod kartou; v detaile zákazky samostatná karta) */
  className?: string
}) {
  const router = useRouter()
  const id = useId()
  const [verzie, setVerzie] = useState<RiadokVerzie[] | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [potvrdit, setPotvrdit] = useState<RiadokVerzie | null>(null)
  const [vyber, setVyber] = useState<{ a: string; b: string } | null>(null)
  const [porovnanie, setPorovnanie] = useState<{ pohlad: PohladPorovnania; stara: string; nova: string } | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const nacitaj = useCallback(async () => {
    try {
      const zoznam = riadkyVerzii(await zoznamVerzii(karta.id), karta.aktivna ? otvorenaVerziaId : null)
      setVerzie(zoznam)
      setVyber((v) => v ?? (zoznam.length >= 2 ? { a: (zoznam[1] as RiadokVerzie).id, b: (zoznam[0] as RiadokVerzie).id } : null))
    } catch {
      setHlasenie({ druh: 'chyba', text: 'Verzie sa nepodarilo načítať. Skúste to znova.' })
    }
  }, [karta.id, karta.aktivna, otvorenaVerziaId])

  useEffect(() => {
    // načítanie zo servera pri otvorení panelu a po zmene (odoslanie, nová verzia)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- výsledok server action sa zapíše po odpovedi
    void nacitaj()
  }, [nacitaj, karta.cisloVerzie, karta.odoslana])

  const otvor = async (v: RiadokVerzie) => {
    setHlasenie({ druh: 'pracuje', text: `Otvára sa ${v.nazov.toLowerCase()}…` })
    // posledná verzia: cookie bez pevnej verzie (vždy najnovšia), staršia: konkrétna verzia na prezretie
    const o = v.posledna ? await aktivujZakazku(karta.id) : await aktivujVerziu(v.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    router.push(TRASY.rozcestnik)
  }

  const odosli = async (v: RiadokVerzie) => {
    setPotvrdit(null)
    setHlasenie({ druh: 'pracuje', text: `Odosiela sa ${v.nazov.toLowerCase()}…` })
    const o = await odosliVerziu(v.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `${v.nazov} je odoslaná a uzamknutá. Ďalšie zmeny urobte v novej verzii.` })
    await nacitaj()
  }

  const nova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(karta.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    await nacitaj()
  }

  const porovnaj = async () => {
    if (!vyber || !verzie) return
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

  const posledna = verzie?.find((v) => v.posledna)

  return (
    <section id={`zakazka-${karta.id}-verzie`} aria-labelledby={`${id}-nadpis`} data-rz="verzie" className={className}>
      <h2 id={`${id}-nadpis`} className="px-1 font-display text-lg font-bold tracking-tight">
        Verzie rozpočtu
      </h2>
      {verzie === null ? (
        <p role="status" className="mt-2 px-1 text-sm text-ink-2">
          Načítava sa…
        </p>
      ) : (
        <ul className="mt-2">
          {verzie.map((v) => (
            <li
              key={v.id}
              data-verzia={v.cislo}
              className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 hover:bg-card-2 md:grid-cols-[minmax(0,1fr)_128px_auto]"
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {v.nazov}
                  <Stitok ton={v.uzamknuta ? 'profit' : 'neutralny'}>{v.stav}</Stitok>
                  {v.otvorena && <Stitok ton="skupina">otvorená</Stitok>}
                </span>
                <span className="mt-0.5 block text-xs text-ink-2">{v.kto}</span>
              </span>
              <span className="hidden text-right text-sm font-semibold num md:block">{eur(v.bezDph)}</span>
              <span className="flex flex-wrap justify-end gap-1">
                {!v.otvorena && (
                  <Button variant="link" size="tight" disabled={pracuje} onClick={() => void otvor(v)} aria-label={`Otvoriť verziu ${v.cislo}`}>
                    Otvoriť
                  </Button>
                )}
                {upravy && v.posledna && !v.uzamknuta && (
                  <Button variant="secondary" size="sm" disabled={pracuje} onClick={() => setPotvrdit(v)}>
                    Odoslať verziu
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {potvrdit && (
        <div role="alertdialog" aria-labelledby={`${id}-potvrdit`} className="mt-2 rounded-2xl bg-warn-soft p-4 text-warn-ink">
          <p id={`${id}-potvrdit`} className="text-sm font-semibold">
            Odoslať verziu {potvrdit.cislo} klientovi?
          </p>
          <p className="mt-1 text-sm">
            Verzia sa uzamkne: položky, ceny, výmery ani DPH v nej už nepôjde zmeniť a ostane presne taká, akú dostal klient. Ďalšie
            zmeny urobíte v novej verzii (kópii). Zákazka prejde do stavu Odoslané.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="md" autoFocus onClick={() => void odosli(potvrdit)}>
              Odoslať a uzamknúť
            </Button>
            <Button variant="plain" size="md" onClick={() => setPotvrdit(null)}>
              Zrušiť
            </Button>
          </div>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} />

      {verzie && (
        <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2 px-1">
          {upravy && posledna && (
            <Button variant="secondary" size="md" disabled={pracuje} onClick={() => void nova()}>
              Nová verzia
              <span className="font-normal text-ink-2">(kópia verzie {posledna.cislo})</span>
            </Button>
          )}
          {verzie.length >= 2 && vyber && (
            <div className={cx('flex flex-wrap items-center gap-2', upravy && 'md:ml-auto')} role="group" aria-label="Porovnanie verzií">
              <label className="text-sm font-semibold" htmlFor={`${id}-a`}>
                Porovnať
              </label>
              <select id={`${id}-a`} value={vyber.a} onChange={(e) => setVyber({ ...vyber, a: e.target.value })} className={SELECT}>
                {verzie.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nazov}
                  </option>
                ))}
              </select>
              <label className="text-sm text-ink-2" htmlFor={`${id}-b`}>
                s
              </label>
              <select id={`${id}-b`} value={vyber.b} onChange={(e) => setVyber({ ...vyber, b: e.target.value })} className={SELECT}>
                {verzie.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nazov}
                  </option>
                ))}
              </select>
              <Button size="md" disabled={pracuje || vyber.a === vyber.b} onClick={() => void porovnaj()}>
                Porovnať
              </Button>
            </div>
          )}
        </div>
      )}
      {porovnanie && <PorovnanieVerzii pohlad={porovnanie.pohlad} stara={porovnanie.stara} nova={porovnanie.nova} />}
    </section>
  )
}
