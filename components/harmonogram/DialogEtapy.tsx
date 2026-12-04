'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { Pole, VyberPola } from '@/components/ui/Pole'
import type { EtapaHarmonogramu, Nadvaznost, ProfesiaHarmonogramu, TypNadvaznosti } from '@/lib/harmonogram'

export type DialogEtapyProps = {
  otvoreny: boolean
  /** `null` = pridanie novej etapy, inak úprava existujúcej. */
  etapa: EtapaHarmonogramu | null
  vsetkyEtapy: readonly EtapaHarmonogramu[]
  profesie: readonly ProfesiaHarmonogramu[]
  onUloz: (etapa: EtapaHarmonogramu) => void
  onZmaz?: (id: string) => void
  onZavri: () => void
}

function vytvorId(nazov: string, existujuce: readonly EtapaHarmonogramu[]): string {
  const zaklad =
    nazov
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'etapa'
  const mnozina = new Set(existujuce.map((e) => e.id))
  if (!mnozina.has(zaklad)) return zaklad
  for (let i = 2; i < 100; i++) {
    const kandidat = `${zaklad}-${i}`
    if (!mnozina.has(kandidat)) return kandidat
  }
  return `${zaklad}-${Date.now()}`
}

/**
 * Dialóg na pridanie alebo úpravu jednej etapy harmonogramu vrátane výberu profesie, trvania v pracovných dňoch,
 * nadväzností (FS „Po dokončení“ / SS „Súbežne so začiatkom“ + posun v dňoch), výrobnej lehoty a voliteľného pevného štartu.
 */
export function DialogEtapy({ otvoreny, etapa, vsetkyEtapy, profesie, onUloz, onZmaz, onZavri }: DialogEtapyProps) {
  if (!otvoreny) return null
  return (
    <FormularEtapy
      key={etapa?.id ?? 'nova'}
      etapa={etapa}
      vsetkyEtapy={vsetkyEtapy}
      profesie={profesie}
      onUloz={onUloz}
      onZmaz={onZmaz}
      onZavri={onZavri}
    />
  )
}

function FormularEtapy({
  etapa,
  vsetkyEtapy,
  profesie,
  onUloz,
  onZmaz,
  onZavri,
}: Omit<DialogEtapyProps, 'otvoreny'>) {
  const [profesiaKod, setProfesiaKod] = useState(etapa?.profesiaKod ?? profesie[1]?.kod ?? profesie[0]?.kod ?? 'stavbari')
  const [nazov, setNazov] = useState(etapa?.nazov ?? '')
  const [trvanie, setTrvanie] = useState(String(etapa?.trvanieDni ?? 2))
  const [lehota, setLehota] = useState(String(etapa?.vyrobnaLehotaTyzdn ?? 0))
  const [pevnyStart, setPevnyStart] = useState(etapa?.pevnyStart ?? '')
  const [nadvaznosti, setNadvaznosti] = useState<Nadvaznost[]>(() =>
    etapa ? etapa.nadvaznosti.map((n) => ({ ...n })) : [],
  )
  const [chyba, setChyba] = useState<string | null>(null)

  const moznePredchodkyne = vsetkyEtapy.filter((e) => e.id !== etapa?.id)

  const pridajNadvaznost = () => {
    const pouzite = new Set(nadvaznosti.map((n) => n.predchodcaId))
    const volny = moznePredchodkyne.find((e) => !pouzite.has(e.id)) ?? moznePredchodkyne[0]
    if (!volny) return
    setNadvaznosti((prev) => [...prev, { predchodcaId: volny.id, typ: 'FS', posunDni: 0 }])
  }

  const upravNadvaznost = (idx: number, zmena: Partial<Nadvaznost>) => {
    setNadvaznosti((prev) => prev.map((n, i) => (i === idx ? { ...n, ...zmena } : n)))
  }

  const odstranNadvaznost = (idx: number) => {
    setNadvaznosti((prev) => prev.filter((_, i) => i !== idx))
  }

  const odosli = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cistyNazov = nazov.trim()
    if (!cistyNazov) return setChyba('Zadajte názov etapy (napr. maľovanie alebo montáž nábytku).')
    const trvanieDni = Math.max(1, Math.min(365, Math.round(Number(trvanie) || 1)))
    const vyrobnaLehotaTyzdn = Math.max(0, Math.min(52, Math.round(Number(lehota) || 0)))
    const id = etapa?.id ?? vytvorId(cistyNazov, vsetkyEtapy)
    // Zlúč duplicitné väzby na toho istého predchodcu
    const unikatne = new Map<string, Nadvaznost>()
    for (const n of nadvaznosti) {
      if (n.predchodcaId && n.predchodcaId !== id) unikatne.set(n.predchodcaId, n)
    }

    onUloz({
      id,
      profesiaKod,
      nazov: cistyNazov,
      trvanieDni,
      nadvaznosti: [...unikatne.values()],
      pevnyStart: pevnyStart.trim() ? pevnyStart.trim() : null,
      vyrobnaLehotaTyzdn,
      modulKod: etapa?.modulKod ?? null,
      poznamka: etapa?.poznamka,
    })
  }

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis={etapa ? 'Upraviť etapu harmonogramu' : 'Pridať etapu do harmonogramu'}
      popis="Zmeňte profesiu, trvanie v pracovných dňoch alebo nadväznosť na predchádzajúce práce – kalendár sa prepočíta okamžite."
      sirka="siroky"
      rz="dialog-etapy"
      paticka={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {etapa && onZmaz && (
              <Button variant="quiet" onClick={() => onZmaz(etapa.id)} className="text-error hover:bg-error-soft hover:text-error">
                <Icon name="zavriet" size={16} />
                Zmazať etapu
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onZavri}>
              Zrušiť
            </Button>
            <Button type="submit" form="formular-etapy">
              {etapa ? 'Použiť zmeny' : 'Pridať etapu'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="formular-etapy" onSubmit={odosli} className="flex flex-col gap-5">
        {/* Výber profesie s presnou farbou kalendára */}
        <div>
          <span className="mb-2 block text-sm font-bold text-ink">Profesia</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Profesia etapy">
            {profesie.map((p) => {
              const vybrana = p.kod === profesiaKod
              return (
                <button
                  key={p.kod}
                  type="button"
                  role="radio"
                  aria-checked={vybrana}
                  onClick={() => setProfesiaKod(p.kod)}
                  className={cx(
                    'inline-flex min-h-10 items-center gap-2 rounded-[10px] border px-3 py-1.5 text-[12.5px] font-bold transition-colors duration-150',
                    vybrana ? 'border-accent bg-vybrany text-ink ramik-vybrany' : 'border-line bg-card text-ink-2 hover:bg-pas hover:text-ink',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: p.farbaPozadia }}
                  />
                  {p.nazov}
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Pole
            popis="Názov etapy / činnosti"
            value={nazov}
            onChange={(e) => {
              setNazov(e.currentTarget.value)
              setChyba(null)
            }}
            placeholder="napr. úprava povrchov stien, montáž nábytku…"
            chyba={chyba ?? undefined}
            data-autofocus
          />
          <div className="grid grid-cols-2 gap-3">
            <Pole
              popis="Trvanie"
              jednotka="prac. dní"
              type="number"
              min={1}
              max={365}
              value={trvanie}
              onChange={(e) => setTrvanie(e.currentTarget.value)}
            />
            <Pole
              popis="Výrobná lehota"
              jednotka="týždňov"
              type="number"
              min={0}
              max={52}
              value={lehota}
              onChange={(e) => setLehota(e.currentTarget.value)}
              napoveda="Pre výpočet zamerania."
            />
          </div>
        </div>

        {/* Nadväznosti na predchádzajúce etapy */}
        <div className="rounded-xl border border-line bg-hlavicka p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13.5px] font-extrabold text-ink">Nadväznosti na predchádzajúce etapy</h3>
              <p className="text-[12.5px] text-ink-2">
                Etapa začne až po splnení všetkých nadväzností (víkendy a sviatky sa preskakujú automaticky).
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={pridajNadvaznost} disabled={moznePredchodkyne.length === 0}>
              <Icon name="plus" size={14} />
              Pridať nadväznosť
            </Button>
          </div>

          {nadvaznosti.length === 0 ? (
            <p className="mt-3 text-[13px] font-medium text-ink-2">
              Žiadna nadväznosť – etapa začne v deň začiatku stavby (alebo v pevný dátum nižšie).
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2.5">
              {nadvaznosti.map((n, idx) => (
                <div
                  key={`${n.predchodcaId}-${idx}`}
                  className="grid grid-cols-1 items-end gap-2 rounded-xl border border-line-2 bg-card p-2.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px_44px]"
                >
                  <VyberPola
                    popis="Predchodca"
                    value={n.predchodcaId}
                    onChange={(e) => upravNadvaznost(idx, { predchodcaId: e.currentTarget.value })}
                  >
                    {moznePredchodkyne.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  <VyberPola
                    popis="Typ väzby"
                    value={n.typ}
                    onChange={(e) => upravNadvaznost(idx, { typ: e.currentTarget.value as TypNadvaznosti })}
                  >
                    <option value="FS">Po dokončení (FS)</option>
                    <option value="SS">Súbežne so začiatkom (SS)</option>
                  </VyberPola>
                  <Pole
                    popis="Posun"
                    jednotka="dní"
                    type="number"
                    min={-30}
                    max={180}
                    value={String(n.posunDni)}
                    onChange={(e) => upravNadvaznost(idx, { posunDni: Math.round(Number(e.currentTarget.value) || 0) })}
                  />
                  <Button
                    variant="quiet"
                    size="icon"
                    aria-label="Odstrániť nadväznosť"
                    onClick={() => odstranNadvaznost(idx)}
                  >
                    <Icon name="zavriet" size={16} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Voliteľný pevný dátum začiatku */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <Pole
              popis="Pevný dátum začiatku (nepovinné)"
              type="date"
              value={pevnyStart}
              onChange={(e) => setPevnyStart(e.currentTarget.value)}
              napoveda="Nechajte prázdne, aby sa dátum automaticky prepočítaval podľa nadväzností."
            />
          </div>
          {pevnyStart && (
            <Button variant="quiet" size="md" onClick={() => setPevnyStart('')}>
              Zrušiť pevný dátum
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
