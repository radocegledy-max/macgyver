'use client'

import { useId, useState, useTransition, type FormEvent } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { Zalozky, idPanelaZalozky, idZalozky } from '@/components/ui/Zalozky'
import {
  profesiaPodlaKodu,
  type Nadvaznost,
  type ProfesiaHarmonogramu,
  type SablonaEtapyHarmonogramu,
  type SablonaHarmonogramu,
  type TypNadvaznosti,
} from '@/lib/harmonogram'
import { obnovPredvolenuSablonuHarmonogramu, ulozSablonuHarmonogramu } from '@/lib/harmonogram/akcie'
import { MODULY, modulPodlaKodu } from '@/lib/moduly'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'

export type SpravaHarmonogramuProps = {
  pociatocna: SablonaHarmonogramu
  vlastna: boolean
  admin: boolean
}

type Zalozka = 'profesie' | 'etapy'

function slugKodu(text: string, existujuce: ReadonlySet<string>, predpona: string): string {
  const zaklad =
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || predpona
  if (!existujuce.has(zaklad)) return zaklad
  for (let i = 2; i < 100; i++) {
    const k = `${zaklad}-${i}`
    if (!existujuce.has(k)) return k
  }
  return `${zaklad}-${Date.now()}`
}

/**
 * Správa → Harmonogram a profesie (`/sprava/harmonogram`):
 * 1. Číselník profesií s presnými farbami pruhov kalendára a PDF (STAVBÁRI, ELEKTRIKÁRI, STOLÁRI, TAPETÁRI…),
 * 2. Šablóna etáp, predvolených trvaní, nadväzností (FS / SS + posun), výrobných lehôt a väzby na konfigurátory 01–18.
 */
export function SpravaHarmonogramu({ pociatocna, vlastna, admin }: SpravaHarmonogramuProps) {
  const id = useId()
  const obrazovka = obrazovkaSpravy('harmonogram')
  const [sablona, setSablona] = useState<SablonaHarmonogramu>(pociatocna)
  const [jeVlastna, setJeVlastna] = useState(vlastna)
  const [zmenene, setZmenene] = useState(false)
  const [zalozka, setZalozka] = useState<Zalozka>('profesie')
  const [upravaEtapy, setUpravaEtapy] = useState<{ rezim: 'nova' } | { rezim: 'uprava'; etapa: SablonaEtapyHarmonogramu } | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [uklada, startTransition] = useTransition()

  const uloz = () => {
    if (!admin) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa nastavenie harmonogramu…' })
    startTransition(async () => {
      const v = await ulozSablonuHarmonogramu(sablona)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      setSablona(v.sablona)
      setJeVlastna(true)
      setZmenene(false)
      setHlasenie({ druh: 'ok', text: 'Číselník profesií a šablóna nadväzností sú uložené.' })
    })
  }

  const obnov = () => {
    if (!admin) return
    setHlasenie({ druh: 'pracuje', text: 'Obnovujú sa predvolené pravidlá…' })
    startTransition(async () => {
      const v = await obnovPredvolenuSablonuHarmonogramu()
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      setSablona(v.sablona)
      setJeVlastna(false)
      setZmenene(false)
      setHlasenie({ druh: 'ok', text: 'Obnovený predvolený číselník profesií a šablóna nadväzností.' })
    })
  }

  const upravProfesiu = (kod: string, zmena: Partial<ProfesiaHarmonogramu>) => {
    setSablona((prev) => ({
      ...prev,
      profesie: prev.profesie.map((p) => (p.kod === kod ? { ...p, ...zmena } : p)),
    }))
    setZmenene(true)
    setHlasenie(null)
  }

  const pridajProfesiu = () => {
    const kody = new Set(sablona.profesie.map((p) => p.kod))
    const kod = slugKodu('profesia', kody, 'profesia')
    const nova: ProfesiaHarmonogramu = {
      kod,
      nazov: 'NOVÁ PROFESIA',
      farbaPozadia: '#94A3B8',
      farbaTextu: '#111111',
      poradie: sablona.profesie.length + 1,
    }
    setSablona((prev) => ({ ...prev, profesie: [...prev.profesie, nova] }))
    setZmenene(true)
    setHlasenie(null)
  }

  const zmazProfesiu = (kod: string) => {
    if (kod === 'milnik' || sablona.profesie.length <= 1) return
    const zaloha = sablona.profesie.find((p) => p.kod !== kod)?.kod ?? 'milnik'
    setSablona((prev) => ({
      profesie: prev.profesie.filter((p) => p.kod !== kod),
      etapy: prev.etapy.map((e) => (e.profesiaKod === kod ? { ...e, profesiaKod: zaloha } : e)),
    }))
    setZmenene(true)
    setHlasenie(null)
  }

  const ulozSablonuEtapy = (nova: SablonaEtapyHarmonogramu) => {
    setSablona((prev) => {
      const existuje = prev.etapy.some((e) => e.id === nova.id)
      return {
        ...prev,
        etapy: existuje ? prev.etapy.map((e) => (e.id === nova.id ? nova : e)) : [...prev.etapy, nova],
      }
    })
    setZmenene(true)
    setHlasenie(null)
    setUpravaEtapy(null)
  }

  const zmazSablonuEtapy = (etapaId: string) => {
    setSablona((prev) => ({
      ...prev,
      etapy: prev.etapy
        .filter((e) => e.id !== etapaId)
        .map((e) => ({ ...e, nadvaznosti: e.nadvaznosti.filter((n) => n.predchodcaId !== etapaId) })),
    }))
    setZmenene(true)
    setHlasenie(null)
    setUpravaEtapy(null)
  }

  const nazovEtapy = new Map(sablona.etapy.map((e) => [e.id, e.nazov]))

  return (
    <div className="flex flex-col gap-5" data-rz="sprava-harmonogramu">
      <HlavickaSpravy
        obrazovka={obrazovka}
        akcie={
          admin && (
            <div className="flex flex-wrap items-center gap-2">
              {jeVlastna && (
                <Button variant="quiet" disabled={uklada} onClick={obnov}>
                  Obnoviť predvolené
                </Button>
              )}
              <Button variant={zmenene ? 'primary' : 'secondary'} disabled={uklada || !zmenene} onClick={uloz}>
                <Icon name="fajka" size={16} />
                {uklada ? 'Ukladá sa…' : zmenene ? 'Uložiť nastavenie' : 'Uložené'}
              </Button>
            </div>
          )
        }
      />

      {!admin && (
        <TichyBlok as="p" className="text-sm font-medium text-ink-2">
          Číselník profesií a šablónu nadväzností zobrazujete iba na čítanie – zmeny robí správca.
        </TichyBlok>
      )}

      <RiadokStavu hlasenie={hlasenie} />

      <Zalozky
        nazov="Nastavenie harmonogramu"
        zaklad={id}
        aktivna={zalozka}
        onVyber={(z) => setZalozka(z as Zalozka)}
        zalozky={[
          { kluc: 'profesie', nazov: `Profesie a farby (${sablona.profesie.length})` },
          { kluc: 'etapy', nazov: `Šablóna etáp a nadväzností (${sablona.etapy.length})` },
        ]}
      />

      <div
        role="tabpanel"
        id={idPanelaZalozky(id, zalozka)}
        aria-labelledby={idZalozky(id, zalozka)}
        className="focus-visible:outline-none"
      >
        {zalozka === 'profesie' ? (
          <Tabulka
            nazov="Číselník profesií harmonogramu"
            minSirka={680}
            pata={
              admin ? (
                <Button variant="quiet" size="tight" onClick={pridajProfesiu}>
                  <Icon name="plus" size={15} />
                  Pridať profesiu
                </Button>
              ) : undefined
            }
          >
            <TabulkaHlavicka>
              <TabulkaStlpec className="w-56">Náhľad pruhu</TabulkaStlpec>
              <TabulkaStlpec>Názov profesie</TabulkaStlpec>
              <TabulkaStlpec className="w-40">Farba výplne</TabulkaStlpec>
              <TabulkaStlpec className="w-36">Farba písma</TabulkaStlpec>
              {admin && (
                <TabulkaStlpec className="w-16">
                  <span className="sr-only">Zmazať</span>
                </TabulkaStlpec>
              )}
            </TabulkaHlavicka>
            <tbody>
              {sablona.profesie.map((p) => (
                <TabulkaRiadok key={p.kod}>
                  <TabulkaBunka>
                    <div
                      className="flex min-h-10 w-44 flex-col items-center justify-center rounded-[7px] px-2 py-1 text-center leading-tight"
                      style={{ backgroundColor: p.farbaPozadia, color: p.farbaTextu }}
                    >
                      <span className="text-[10.5px] font-extrabold uppercase tracking-[0.02em]">{p.nazov}</span>
                      {p.kod !== 'milnik' && <span className="text-[10.5px] font-semibold">ukážka etapy</span>}
                    </div>
                  </TabulkaBunka>
                  <TabulkaBunka>
                    {admin ? (
                      <input
                        type="text"
                        aria-label={`Názov profesie ${p.kod}`}
                        value={p.nazov}
                        onChange={(e) => upravProfesiu(p.kod, { nazov: e.currentTarget.value })}
                        className="min-h-10 w-full max-w-[260px] rounded-xl bg-card px-3 text-sm font-bold text-ink ramik-pola focus:outline-none"
                      />
                    ) : (
                      <span className="font-bold text-ink">{p.nazov}</span>
                    )}
                  </TabulkaBunka>
                  <TabulkaBunka>
                    {admin ? (
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Farba pozadia pre ${p.nazov}`}
                          value={p.farbaPozadia}
                          onChange={(e) => upravProfesiu(p.kod, { farbaPozadia: e.currentTarget.value.toUpperCase() })}
                          className="size-9 cursor-pointer rounded-lg border border-line bg-card p-0.5"
                        />
                        <span className="text-xs font-bold text-ink-2 num">{p.farbaPozadia}</span>
                      </label>
                    ) : (
                      <span className="text-xs font-bold text-ink-2 num">{p.farbaPozadia}</span>
                    )}
                  </TabulkaBunka>
                  <TabulkaBunka>
                    {admin ? (
                      <div className="inline-flex gap-1">
                        {[
                          { farba: '#111111', nazov: 'Tmavé' },
                          { farba: '#FFFFFF', nazov: 'Biele' },
                        ].map((opt) => (
                          <button
                            key={opt.farba}
                            type="button"
                            onClick={() => upravProfesiu(p.kod, { farbaTextu: opt.farba })}
                            className={cx(
                              'min-h-9 rounded-lg border px-2.5 text-xs font-bold transition-colors',
                              p.farbaTextu.toUpperCase() === opt.farba
                                ? 'border-accent bg-vybrany text-accent-ink'
                                : 'border-line bg-card text-ink-2 hover:bg-card-2',
                            )}
                          >
                            {opt.nazov}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-ink-2">
                        {p.farbaTextu.toUpperCase() === '#FFFFFF' ? 'Biele' : 'Tmavé'}
                      </span>
                    )}
                  </TabulkaBunka>
                  {admin && (
                    <TabulkaBunka>
                      {p.kod !== 'milnik' && (
                        <button
                          type="button"
                          aria-label={`Zmazať profesiu ${p.nazov}`}
                          onClick={() => zmazProfesiu(p.kod)}
                          className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-error-soft hover:text-error"
                        >
                          <Icon name="zavriet" size={16} />
                        </button>
                      )}
                    </TabulkaBunka>
                  )}
                </TabulkaRiadok>
              ))}
            </tbody>
          </Tabulka>
        ) : (
          <Tabulka
            nazov="Šablóna etáp a nadväzností harmonogramu"
            minSirka={780}
            pata={
              admin ? (
                <Button variant="quiet" size="tight" onClick={() => setUpravaEtapy({ rezim: 'nova' })}>
                  <Icon name="plus" size={15} />
                  Pridať šablónovú etapu
                </Button>
              ) : undefined
            }
          >
            <TabulkaHlavicka>
              <TabulkaStlpec>Profesia a etapa</TabulkaStlpec>
              <TabulkaStlpec>Kedy sa zapne (konfigurátory)</TabulkaStlpec>
              <TabulkaStlpec>Predvolené nadväznosti</TabulkaStlpec>
              <TabulkaStlpec cislo className="w-28">
                Trvanie
              </TabulkaStlpec>
              {admin && (
                <TabulkaStlpec className="w-20">
                  <span className="sr-only">Akcie</span>
                </TabulkaStlpec>
              )}
            </TabulkaHlavicka>
            <tbody>
              {sablona.etapy.map((e) => {
                const prof = profesiaPodlaKodu(e.profesiaKod, sablona.profesie)
                return (
                  <TabulkaRiadok key={e.id}>
                    <TabulkaBunka>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="grid h-7 min-w-[92px] shrink-0 place-items-center rounded-[7px] px-2 text-[10.5px] font-extrabold uppercase"
                          style={{ backgroundColor: prof.farbaPozadia, color: prof.farbaTextu }}
                        >
                          {prof.nazov}
                        </span>
                        <div className="min-w-0">
                          <span className="block font-bold text-ink">{e.nazov}</span>
                          {e.vyrobnaLehotaTyzdn > 0 && (
                            <span className="block text-xs font-medium text-ink-2">
                              Výrobná lehota: {e.vyrobnaLehotaTyzdn} týžd.
                            </span>
                          )}
                        </div>
                      </div>
                    </TabulkaBunka>
                    <TabulkaBunka>
                      {e.moduly.length === 0 ? (
                        <Chip tone="accent">Vždy v harmonograme</Chip>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {e.moduly.map((kod) => {
                            const mod = modulPodlaKodu(kod)
                            if (!mod) return null
                            return (
                              <span
                                key={kod}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card-2/70 px-2 py-0.5 text-xs font-semibold text-ink"
                              >
                                <IkonaKonfiguratora cislo={mod.cislo} velkost="xs" className="size-5 rounded-[5px]" />
                                <span className="max-w-[140px] truncate">{mod.nazov}</span>
                              </span>
                            )
                          })}
                          {e.klucoveSlova && e.klucoveSlova.length > 0 && (
                            <span className="text-[11.5px] font-medium text-ink-2">
                              (len pri: {e.klucoveSlova.join(', ')})
                            </span>
                          )}
                        </div>
                      )}
                    </TabulkaBunka>
                    <TabulkaBunka>
                      {e.cakaNaVsetky ? (
                        <Chip tone="neutral">Čaká na všetky etapy</Chip>
                      ) : e.nadvaznosti.length === 0 ? (
                        <span className="text-xs font-medium text-ink-2">Začiatok stavby</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {e.nadvaznosti.map((n, i) => (
                            <span key={`${n.predchodcaId}-${i}`} className="rounded-lg bg-card-2 px-2 py-0.5 text-xs font-semibold text-ink-2">
                              <strong className="text-ink">{n.typ === 'FS' ? 'Po:' : 'Súbežne:'}</strong>{' '}
                              {nazovEtapy.get(n.predchodcaId) ?? n.predchodcaId}
                              {n.posunDni !== 0 ? ` (${n.posunDni > 0 ? `+${n.posunDni}` : n.posunDni} d)` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </TabulkaBunka>
                    <TabulkaBunka cislo className="font-bold num">
                      {e.trvanieDni} d
                    </TabulkaBunka>
                    {admin && (
                      <TabulkaBunka>
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            aria-label={`Upraviť šablónu ${e.nazov}`}
                            onClick={() => setUpravaEtapy({ rezim: 'uprava', etapa: e })}
                            className="grid size-8 place-items-center rounded-lg text-ink-2 hover:bg-card-2 hover:text-ink"
                          >
                            <Icon name="ceruzka" size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Zmazať šablónu ${e.nazov}`}
                            disabled={sablona.etapy.length <= 1}
                            onClick={() => zmazSablonuEtapy(e.id)}
                            className="grid size-8 place-items-center rounded-lg text-ink-2 hover:bg-error-soft hover:text-error disabled:opacity-30"
                          >
                            <Icon name="zavriet" size={15} />
                          </button>
                        </div>
                      </TabulkaBunka>
                    )}
                  </TabulkaRiadok>
                )
              })}
            </tbody>
          </Tabulka>
        )}
      </div>

      {upravaEtapy && (
        <DialogSablonovejEtapy
          key={upravaEtapy.rezim === 'uprava' ? upravaEtapy.etapa.id : 'nova-sablona'}
          etapa={upravaEtapy.rezim === 'uprava' ? upravaEtapy.etapa : null}
          vsetkyEtapy={sablona.etapy}
          profesie={sablona.profesie}
          onUloz={ulozSablonuEtapy}
          onZavri={() => setUpravaEtapy(null)}
        />
      )}
    </div>
  )
}

function DialogSablonovejEtapy({
  etapa,
  vsetkyEtapy,
  profesie,
  onUloz,
  onZavri,
}: {
  etapa: SablonaEtapyHarmonogramu | null
  vsetkyEtapy: readonly SablonaEtapyHarmonogramu[]
  profesie: readonly ProfesiaHarmonogramu[]
  onUloz: (e: SablonaEtapyHarmonogramu) => void
  onZavri: () => void
}) {
  const [profesiaKod, setProfesiaKod] = useState(etapa?.profesiaKod ?? profesie[1]?.kod ?? profesie[0]?.kod ?? 'stavbari')
  const [nazov, setNazov] = useState(etapa?.nazov ?? '')
  const [trvanie, setTrvanie] = useState(String(etapa?.trvanieDni ?? 2))
  const [lehota, setLehota] = useState(String(etapa?.vyrobnaLehotaTyzdn ?? 0))
  const [moduly, setModuly] = useState<string[]>(etapa?.moduly ?? [])
  const [slova, setSlova] = useState((etapa?.klucoveSlova ?? []).join(', '))
  const [cakaNaVsetky, setCakaNaVsetky] = useState(Boolean(etapa?.cakaNaVsetky))
  const [nadvaznosti, setNadvaznosti] = useState<Nadvaznost[]>(() => (etapa ? etapa.nadvaznosti.map((n) => ({ ...n })) : []))
  const [chyba, setChyba] = useState<string | null>(null)

  const predchodcovia = vsetkyEtapy.filter((x) => x.id !== etapa?.id)

  const prepniModul = (kod: string) => {
    setModuly((prev) => (prev.includes(kod) ? prev.filter((k) => k !== kod) : [...prev, kod]))
  }

  const odosli = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cistyNazov = nazov.trim()
    if (!cistyNazov) return setChyba('Zadajte názov šablónovej etapy.')
    const id = etapa?.id ?? slugKodu(cistyNazov, new Set(vsetkyEtapy.map((x) => x.id)), 'etapa')
    const klucoveSlova = slova
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    onUloz({
      id,
      profesiaKod,
      nazov: cistyNazov,
      trvanieDni: Math.max(1, Math.min(365, Math.round(Number(trvanie) || 1))),
      vyrobnaLehotaTyzdn: Math.max(0, Math.min(52, Math.round(Number(lehota) || 0))),
      moduly,
      klucoveSlova: klucoveSlova.length > 0 ? klucoveSlova : undefined,
      cakaNaVsetky: cakaNaVsetky || undefined,
      nadvaznosti: cakaNaVsetky ? [] : nadvaznosti,
    })
  }

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis={etapa ? 'Upraviť šablónovú etapu' : 'Nová šablónová etapa'}
      popis="Určuje, kedy sa etapa automaticky pridá z rozpočtu zákazky a na aké predchádzajúce etapy nadväzuje."
      sirka="siroky"
      paticka={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onZavri}>
            Zrušiť
          </Button>
          <Button type="submit" form="formular-sablony-etapy">
            Použiť
          </Button>
        </div>
      }
    >
      <form id="formular-sablony-etapy" onSubmit={odosli} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <VyberPola popis="Profesia" value={profesiaKod} onChange={(e) => setProfesiaKod(e.currentTarget.value)}>
            {profesie.map((p) => (
              <option key={p.kod} value={p.kod}>
                {p.nazov}
              </option>
            ))}
          </VyberPola>
          <Pole
            popis="Názov etapy"
            value={nazov}
            onChange={(e) => {
              setNazov(e.currentTarget.value)
              setChyba(null)
            }}
            chyba={chyba ?? undefined}
            data-autofocus
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Pole popis="Predvolené trvanie" jednotka="prac. dní" type="number" min={1} max={365} value={trvanie} onChange={(e) => setTrvanie(e.currentTarget.value)} />
          <Pole popis="Výrobná lehota (zameranie)" jednotka="týždňov" type="number" min={0} max={52} value={lehota} onChange={(e) => setLehota(e.currentTarget.value)} />
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-bold text-ink">
            Konfigurátory, ktoré etapu zapnú (prázdne = vždy v harmonograme)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MODULY.map((m) => {
              const vybrany = moduly.includes(m.kod)
              return (
                <button
                  key={m.kod}
                  type="button"
                  aria-pressed={vybrany}
                  onClick={() => prepniModul(m.kod)}
                  className={cx(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-[9px] border px-2 py-1 text-xs font-semibold transition-colors',
                    vybrany ? 'border-accent bg-vybrany text-ink ramik-vybrany' : 'border-line bg-card text-ink-2 hover:bg-pas',
                  )}
                >
                  <IkonaKonfiguratora cislo={m.cislo} velkost="xs" className="size-5 rounded-[5px]" />
                  <span className="max-w-[150px] truncate">{m.nazov}</span>
                </button>
              )
            })}
          </div>
        </div>

        <Pole
          popis="Kľúčové slová v položkách (nepovinné, oddelené čiarkou)"
          value={slova}
          onChange={(e) => setSlova(e.currentTarget.value)}
          placeholder="napr. tapet alebo buran, demont"
          napoveda="Ak sú vyplnené, etapa sa zapne iba keď rozpočet obsahuje aspoň jedno z týchto slov."
        />

        <label className="flex items-center gap-2.5 text-sm font-bold text-ink">
          <input type="checkbox" checked={cakaNaVsetky} onChange={(e) => setCakaNaVsetky(e.currentTarget.checked)} />
          Záverečný míľnik (automaticky čaká na všetky ostatné etapy)
        </label>

        {!cakaNaVsetky && (
          <div className="rounded-xl border border-line bg-hlavicka p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-extrabold text-ink">Nadväznosti</span>
              <Button
                variant="secondary"
                size="sm"
                disabled={predchodcovia.length === 0}
                onClick={() => {
                  const prvy = predchodcovia.find((x) => !nadvaznosti.some((n) => n.predchodcaId === x.id)) ?? predchodcovia[0]
                  if (prvy) setNadvaznosti((prev) => [...prev, { predchodcaId: prvy.id, typ: 'FS', posunDni: 0 }])
                }}
              >
                <Icon name="plus" size={14} />
                Pridať
              </Button>
            </div>
            <div className="mt-2.5 flex flex-col gap-2">
              {nadvaznosti.map((n, idx) => (
                <div key={`${n.predchodcaId}-${idx}`} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1.4fr_1fr_92px_40px]">
                  <VyberPola
                    popis="Predchodca"
                    value={n.predchodcaId}
                    onChange={(e) => setNadvaznosti((p) => p.map((x, i) => (i === idx ? { ...x, predchodcaId: e.currentTarget.value } : x)))}
                  >
                    {predchodcovia.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  <VyberPola
                    popis="Väzba"
                    value={n.typ}
                    onChange={(e) => setNadvaznosti((p) => p.map((x, i) => (i === idx ? { ...x, typ: e.currentTarget.value as TypNadvaznosti } : x)))}
                  >
                    <option value="FS">Po dokončení (FS)</option>
                    <option value="SS">Súbežne (SS)</option>
                  </VyberPola>
                  <Pole
                    popis="Posun"
                    jednotka="d"
                    type="number"
                    value={String(n.posunDni)}
                    onChange={(e) =>
                      setNadvaznosti((p) => p.map((x, i) => (i === idx ? { ...x, posunDni: Math.round(Number(e.currentTarget.value) || 0) } : x)))
                    }
                  />
                  <Button variant="quiet" size="icon" aria-label="Odstrániť väzbu" onClick={() => setNadvaznosti((p) => p.filter((_, i) => i !== idx))}>
                    <Icon name="zavriet" size={15} />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
