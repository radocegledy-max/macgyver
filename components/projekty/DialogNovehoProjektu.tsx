'use client'

import { useRouter } from 'next/navigation'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog, PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { TRASY } from '@/lib/moduly'
import {
  NAZVY_ROZSAHOV,
  NAZVY_STANDARDOV,
  NAZVY_TYPOV_STAVBY,
  ROZSAHY_NACENENIA,
  STANDARDY_NACENENIA,
  TYPY_STAVBY,
  type RozsahNacenenia,
  type StandardNacenenia,
  type TypStavby,
} from '@/lib/projekty'
import { zalozNovyRozsiahlyProjekt } from '@/lib/projekty/akcie'

export type DialogNovehoProjektuProps = {
  otvoreny: boolean
  onZavri: () => void
  firmy: readonly FirmaNaVyber[]
}

export function DialogNovehoProjektu({ otvoreny, onZavri, firmy }: DialogNovehoProjektuProps) {
  const router = useRouter()
  const [nazov, setNazov] = useState('')
  const [podtitul, setPodtitul] = useState('')
  const [lokalita, setLokalita] = useState('')
  const [typStavby, setTypStavby] = useState<TypStavby>('klinika_administrativa')
  const [firmaId, setFirmaId] = useState<string>(firmy[0]?.id ?? '')
  const [repozitar, setRepozitar] = useState('')
  const [prehliadkaUrl, setPrehliadkaUrl] = useState('')
  const [standard, setStandard] = useState<StandardNacenenia>('klinika_komercny')
  const [rozsah, setRozsah] = useState<RozsahNacenenia>('kompletna_rekonstrukcia')
  const [celkovaPlochaM2, setCelkovaPlochaM2] = useState('850')
  const [pocetPodlazi, setPocetPodlazi] = useState('2')
  const [surovyPodkladText, setSurovyPodkladText] = useState('')
  const [surovyPodkladNazov, setSurovyPodkladNazov] = useState('')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const pracuje = hlasenie?.druh === 'pracuje'

  const nahrajSuborPodkladu = async (e: ChangeEvent<HTMLInputElement>) => {
    const subor = e.target.files?.[0]
    if (!subor) return
    if (subor.size > 2_000_000) {
      setHlasenie({ druh: 'chyba', text: 'Textový alebo JSON/CSV výkaz miestností môže mať najviac 2 MB.' })
      return
    }
    const text = await subor.text()
    setSurovyPodkladText(text.slice(0, 240_000))
    setSurovyPodkladNazov(subor.name)
    setHlasenie({ druh: 'ok', text: `Načítaný podklad „${subor.name}“ — Milan z neho vytiahne miestnosti a výmery.` })
  }

  const odosli = async (e: FormEvent) => {
    e.preventDefault()
    if (!nazov.trim()) {
      setHlasenie({ druh: 'chyba', text: 'Zadaj názov nového rozsiahleho projektu.' })
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Agent Milan analyzuje podklady a zostavuje položkový rozpočet…' })

    const plochaNum = Number(celkovaPlochaM2.replace(',', '.'))
    const podlaziaNum = Number(pocetPodlazi)

    const odpoved = await zalozNovyRozsiahlyProjekt({
      nazov: nazov.trim(),
      podtitul: podtitul.trim(),
      lokalita: lokalita.trim(),
      typStavby,
      firmaId: firmaId || null,
      repozitar: repozitar.trim() || null,
      prehliadkaUrl: prehliadkaUrl.trim() || null,
      standard,
      rozsah,
      celkovaPlochaM2: !Number.isNaN(plochaNum) && plochaNum >= 10 ? plochaNum : 650,
      pocetPodlazi: !Number.isNaN(podlaziaNum) && podlaziaNum >= 1 ? Math.round(podlaziaNum) : 2,
      surovyPodkladText,
      surovyPodkladNazov,
    })

    if (!odpoved.ok) {
      setHlasenie({ druh: 'chyba', text: odpoved.sprava })
      return
    }

    onZavri()
    router.push(TRASY.projekt(odpoved.projekt.slug))
  }

  return (
    <Dialog
      otvoreny={otvoreny}
      onZavri={onZavri}
      sirka="siroky"
      rz="dialog-novy-projekt"
      nadpis="Nový rozsiahly projekt"
      popis="Založ budovu do archívu a nechaj agenta Milana vygenerovať kompletný výkaz výmer a položkový rozpočet."
    >
      <form onSubmit={(e) => void odosli(e)} className="flex flex-col gap-4">
        <RiadokStavu hlasenie={hlasenie} />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[13px] font-semibold text-ink">Názov projektu / stavby *</span>
            <input
              type="text"
              required
              data-autofocus
              value={nazov}
              onChange={(e) => setNazov(e.target.value)}
              placeholder="napr. Klinika a lekáreň Banská Bystrica"
              className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">Lokalita / adresa</span>
            <input
              type="text"
              value={lokalita}
              onChange={(e) => setLokalita(e.target.value)}
              placeholder="napr. Rimavská Sobota / Lučenec"
              className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">Druh stavby</span>
            <select
              value={typStavby}
              onChange={(e) => setTypStavby(e.target.value as TypStavby)}
              className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            >
              {TYPY_STAVBY.map((t) => (
                <option key={t} value={t}>
                  {NAZVY_TYPOV_STAVBY[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">Orientačná plocha spolu (m²)</span>
            <input
              type="number"
              min={10}
              max={200000}
              step="0.1"
              value={celkovaPlochaM2}
              onChange={(e) => setCelkovaPlochaM2(e.target.value)}
              className="num min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">Počet podlaží</span>
            <input
              type="number"
              min={1}
              max={30}
              value={pocetPodlazi}
              onChange={(e) => setPocetPodlazi(e.target.value)}
              className="num min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>

          {firmy.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-ink">Zhotoviteľ / firma ponuky</span>
              <select
                value={firmaId}
                onChange={(e) => setFirmaId(e.target.value)}
                className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
              >
                <option value="">— Vyber neskôr —</option>
                {firmy.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nazov}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-ink">3D prehliadka URL (voliteľné)</span>
            <input
              type="url"
              value={prehliadkaUrl}
              onChange={(e) => setPrehliadkaUrl(e.target.value)}
              placeholder="https://..."
              className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>

          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[13px] font-semibold text-ink">Stručný popis stavby a zámeru</span>
            <input
              type="text"
              value={podtitul}
              onChange={(e) => setPodtitul(e.target.value)}
              placeholder="napr. Rekonštrukcia objektu na stomatologickú kliniku, lekáreň a administratívu"
              className="min-h-11 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink focus:border-accent focus:outline-none lg:min-h-9 lg:text-[14px]"
            />
          </label>
        </div>

        {/* Apple Segmented Controls pre Štandard a Rozsah */}
        <div className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-2/50 p-3.5">
          <div>
            <span className="block text-[12px] font-bold uppercase tracking-[0.04em] text-ink-2">Cenový štandard</span>
            <div role="radiogroup" aria-label="Cenový štandard" className="mt-1.5 grid grid-cols-1 gap-1 rounded-[10px] bg-card-2 p-1 sm:grid-cols-3">
              {STANDARDY_NACENENIA.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={standard === s}
                  onClick={() => setStandard(s)}
                  className={cx(
                    'min-h-9 rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150',
                    standard === s ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {NAZVY_STANDARDOV[s]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[12px] font-bold uppercase tracking-[0.04em] text-ink-2">Rozsah nacenenia</span>
            <div role="radiogroup" aria-label="Rozsah nacenenia" className="mt-1.5 grid grid-cols-1 gap-1 rounded-[10px] bg-card-2 p-1 sm:grid-cols-3">
              {ROZSAHY_NACENENIA.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={rozsah === r}
                  onClick={() => setRozsah(r)}
                  className={cx(
                    'min-h-9 rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150',
                    rozsah === r ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {NAZVY_ROZSAHOV[r]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Podklad — JSON/CSV/textový výkaz miestností */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-ink">
              Podklady miestností a výmer (JSON katalóg, CSV tabuľka alebo zoznam z PDF)
            </span>
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[12.5px] font-bold text-accent-ink hover:bg-pas">
              <Icon name="plus" size={14} />
              <span>Načítať súbor (.json / .csv / .txt)</span>
              <input
                type="file"
                accept=".json,.csv,.tsv,.txt,.md"
                onChange={(e) => void nahrajSuborPodkladu(e)}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            rows={4}
            value={surovyPodkladText}
            onChange={(e) => setSurovyPodkladText(e.target.value)}
            placeholder={
              'Voliteľné — vlož výpis legendy miestností (napr.:\n1.01 Recepcia a foyer 48,5 m2\n1.02 Stomatologická ambulancia 1 24,2 m2\n1.03 Zákrokovňa RTG 19,8 m2\n1.04 WC pacientov 6,4 m2) alebo JSON z 3D modelu.'
            }
            className="rounded-[10px] border border-line bg-card p-3 text-[13.5px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
          <p className="text-xs text-ink-2">
            Ak ešte nemáš rozpis miestností, nechaj pole prázdne — Milan rozdelí zadanú plochu podľa druhu stavby a pripraví okamžitý rozpočet.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[12.5px] font-semibold text-ink-2">GitHub repozitár modelu (voliteľné)</span>
            <input
              type="text"
              value={repozitar}
              onChange={(e) => setRepozitar(e.target.value)}
              placeholder="napr. radocegledy-max/novy-projekt"
              className="min-h-10 rounded-[10px] border border-line bg-card px-3 text-[13.5px] text-ink focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <div className={PATA_DIALOGU_V_TELE}>
          <Button type="button" variant="quiet" disabled={pracuje} onClick={onZavri}>
            Zrušiť
          </Button>
          <Button type="submit" disabled={pracuje}>
            <Icon name="iskry" size={16} />
            Založiť a naceniť projekt
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
