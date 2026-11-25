'use client'

import Link from 'next/link'
import { useEffect, useId, useMemo, useState } from 'react'
import { PanelSpravy } from '@/components/sprava/dodavatelia/PanelSpravy'
import { Zaskrtnutie } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Volba } from '@/components/ui/Volba'
import { krokySkriptuSchema, type DruhKroku, type KrokSkriptu } from '@/lib/agent/kroky'
import type { KonfiguratorEditora, PodkladyEditora, PolozkaZvyklosti } from '@/lib/data/agent/zvyklosti'
import { NB } from '@/lib/kalkulacia/format'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { cennikModulu, zostavyKonfiguratora } from '@/lib/sprava/akcie'
import type { PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { MAX_POZNAMOK, MAX_SPLATOK } from '@/lib/sprava/vstupy'
import { novyKluc, sucetPercent, zvysokDoSto } from '../konfiguratory/formular'
import { krokTextov, polozkyZRiadkov, poliaTextovKroku, prirazkaDoPola, prirazkaZPola, riadokZKroku, zoradKody, type PoliaTextovKroku, type RiadokPolozkyKroku } from './formular'
import { PolozkyKroku } from './PolozkyKroku'

/** Druhy krokov v poradí výberu s ľudským názvom. */
const DRUHY: readonly { druh: DruhKroku; nazov: string; popis: string }[] = [
  { druh: 'konfiguratory', nazov: 'Zapnúť konfigurátory', popis: 'Zapne vybrané konfigurátory v zákazke.' },
  { druh: 'polozky', nazov: 'Pridať položky z cenníka', popis: 'Pridá vybrané položky cenníka s množstvom z výmery, pevným alebo z cenníka.' },
  { druh: 'zostava', nazov: 'Pridať zostavu', popis: 'Pridá hotovú zostavu konfigurátora (ako tlačidlo zostavy v skladaní).' },
  { druh: 'rychlyStart', nazov: 'Rýchly štart', popis: 'V konfigurátore s dlaždicami zvolí práce rýchleho štartu.' },
  { druh: 'prirazka', nazov: 'Nastaviť prirážku', popis: 'Nastaví prirážku konfigurátora v zákazke.' },
  { druh: 'texty', nazov: 'Texty ponuky', popis: 'Nastaví poznámky, termín alebo splátky konfigurátora.' },
]

const BLOK = 'mt-5 border-t border-line-2 pt-5'
const PRIDAT =
  'mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-ramik-2 px-3.5 text-[14px] font-extrabold text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft disabled:opacity-50'

export type PanelKrokuProps = {
  /** upravovaný krok; null = nový krok */
  krok: KrokSkriptu | null
  podklady: PodkladyEditora
  onUloz: (krok: KrokSkriptu) => Promise<boolean> | boolean
  onZavri: () => void
}

/**
 * Panel kroku skriptu (Správa → Agent → detail skriptu): nový krok – najprv čo má spraviť (čipy, nič vybrané vopred),
 * potom jeho voľby; úprava – voľby kroku. Konfigurátory zaškrtnutím, položky prvkami editora zostáv (cenník
 * konfigurátora, pravidlo množstva), zostava a rýchly štart výberom, prirážka v % a texty ponuky (poznámky, termín,
 * splátky – iba zaškrtnuté časti). Uloží tlačidlo panela; zatvorenie bez uloženia nič nezmení.
 */
export function PanelKroku({ krok, podklady, onUloz, onZavri }: PanelKrokuProps) {
  const id = useId()
  const [druh, setDruh] = useState<DruhKroku | null>(krok?.druh ?? null)
  const [modul, setModul] = useState<string>(krok && krok.druh !== 'konfiguratory' ? krok.modul : '')
  const [kody, setKody] = useState<string[]>(krok?.druh === 'konfiguratory' ? krok.kody : [])
  const [riadky, setRiadky] = useState<RiadokPolozkyKroku[]>(() =>
    krok?.druh === 'polozky' ? krok.polozky.map((p) => riadokZKroku(p, krok.modul, infoZPodkladov(podklady.polozky[p.katalogPolozkaId]))) : [],
  )
  const [zostavaId, setZostavaId] = useState(krok?.druh === 'zostava' ? krok.zostavaId : '')
  const [startId, setStartId] = useState(krok?.druh === 'rychlyStart' && krok.start.druh === 'definicia' ? krok.start.id : '')
  const [prirazka, setPrirazka] = useState(krok?.druh === 'prirazka' ? prirazkaDoPola(krok.prirazka) : '')
  const [texty, setTexty] = useState<PoliaTextovKroku>(() => poliaTextovKroku(krok?.druh === 'texty' ? krok : null))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [cennik, setCennik] = useState<{ modul: string; polozky: PolozkaKonfiguratora[] } | null>(null)
  const [zostavy, setZostavy] = useState<{ modul: string; zostavy: Zostava[] } | null>(null)

  const konfiguratory = podklady.konfiguratory
  const poradie = useMemo(() => konfiguratory.map((k) => k.kod), [konfiguratory])
  const konf = konfiguratory.find((k) => k.kod === modul) ?? null
  const sRychlymStartom = konfiguratory.filter((k) => k.rychleStarty.length > 0)
  const druhy = DRUHY.filter((d) => d.druh !== 'rychlyStart' || sRychlymStartom.length > 0 || krok?.druh === 'rychlyStart')

  // cenník konfigurátora (položky) a jeho zostavy sa načítajú po výbere konfigurátora
  useEffect(() => {
    if (druh !== 'polozky' || !modul || cennik?.modul === modul) return
    let platne = true
    void cennikModulu(modul).then((v) => {
      if (!platne) return
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      const polozky = v.sekcie.flatMap((s) => s.polozky)
      setCennik({ modul, polozky })
      // doplniť MJ, sekciu a väzbu riadkom kroku z cenníka
      const podlaId = new Map(polozky.map((p) => [p.id, p]))
      setRiadky((r) => r.map((x) => {
        const p = podlaId.get(x.katalogPolozkaId)
        return p ? { ...x, nazov: p.nazov, mj: p.mj, sekcia: p.sekcia, predvolenaVazba: p.predvolenaVazba, aktivna: true, vInom: false } : x
      }))
    })
    return () => {
      platne = false
    }
  }, [druh, modul, cennik?.modul])
  useEffect(() => {
    if (druh !== 'zostava' || !modul || zostavy?.modul === modul) return
    let platne = true
    void zostavyKonfiguratora(modul).then((v) => {
      if (!platne) return
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      setZostavy({ modul, zostavy: v.zostavy })
    })
    return () => {
      platne = false
    }
  }, [druh, modul, zostavy?.modul])

  const zmenModul = (kod: string) => {
    setModul(kod)
    setChyby({})
    if (druh === 'polozky' && krok?.druh !== 'polozky') setRiadky([])
    setZostavaId('')
    setStartId('')
  }

  const zostavKrok = (): { ok: true; krok: KrokSkriptu } | { ok: false; chyby: Record<string, string> } => {
    if (!druh) return { ok: false, chyby: { druh: 'Vyberte, čo má krok spraviť.' } }
    if (druh === 'konfiguratory') return kody.length ? { ok: true, krok: { druh, kody: zoradKody(kody, poradie) } } : { ok: false, chyby: { kody: 'Vyberte aspoň jeden konfigurátor.' } }
    if (!modul) return { ok: false, chyby: { modul: 'Vyberte konfigurátor.' } }
    switch (druh) {
      case 'polozky': {
        const v = polozkyZRiadkov(riadky)
        return v.ok ? { ok: true, krok: { druh, modul, polozky: v.polozky } } : v
      }
      case 'zostava': {
        const z = zostavy?.zostavy.find((x) => x.id === zostavaId) ?? (krok?.druh === 'zostava' && krok.zostavaId === zostavaId ? { id: krok.zostavaId, nazov: krok.nazov } : null)
        return z ? { ok: true, krok: { druh, modul, zostavaId: z.id, nazov: z.nazov } } : { ok: false, chyby: { zostava: 'Vyberte zostavu.' } }
      }
      case 'rychlyStart': {
        const s = konf?.rychleStarty.find((x) => x.id === startId)
        if (s) return { ok: true, krok: { druh, modul, nazov: s.nazov, start: { druh: 'definicia', id: s.id } } }
        if (krok?.druh === 'rychlyStart' && krok.modul === modul && krok.start.druh === 'vyskyty' && !startId) return { ok: true, krok }
        return { ok: false, chyby: { start: 'Vyberte rýchly štart.' } }
      }
      case 'prirazka': {
        const v = prirazkaZPola(prirazka)
        return v.ok ? { ok: true, krok: { druh, modul, prirazka: v.prirazka } } : { ok: false, chyby: { prirazka: v.chyba } }
      }
      case 'texty':
        return krokTextov(modul, texty)
    }
  }

  const uloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    const v = zostavKrok()
    if (!v.ok) {
      setChyby(v.chyby)
      setHlasenie({ druh: 'chyba', text: Object.values(v.chyby)[0] ?? 'Opravte označené polia.' })
      return
    }
    const s = krokySkriptuSchema.safeParse([v.krok])
    if (!s.success) {
      setHlasenie({ druh: 'chyba', text: s.error.issues[0]?.message ?? 'Krok nie je platný.' })
      return
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const ok = await onUloz(s.data[0] as KrokSkriptu)
    if (!ok) setHlasenie(null)
  }

  const vyberKonfiguratora = (ponuka: readonly KonfiguratorEditora[]) => (
    <VyberPola popis="Konfigurátor" value={modul} onChange={(e) => zmenModul(e.currentTarget.value)} chyba={chyby.modul ?? null} data-rz="konfigurator-kroku">
      <option value="">Vyberte konfigurátor</option>
      {ponuka.map((k) => (
        <option key={k.kod} value={k.kod}>
          {String(k.cislo).padStart(2, '0')} {k.nazov}
        </option>
      ))}
    </VyberPola>
  )

  return (
    <PanelSpravy
      nadpis={krok ? 'Upraviť krok' : 'Nový krok'}
      podnadpis={krok ? DRUHY.find((d) => d.druh === krok.druh)?.nazov : 'Čo má skript spraviť – agent kroky spraví po poradí, bez AI.'}
      onZavri={onZavri}
      rz="panel-kroku"
      paticka={
        <div className="w-full">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="quiet" size="md" onClick={onZavri}>
              Zrušiť
            </Button>
            <Button size="md" onClick={() => void uloz()} aria-disabled={hlasenie?.druh === 'pracuje' || undefined} data-rz="ulozit-krok">
              {krok ? 'Uložiť krok' : 'Pridať krok'}
            </Button>
          </div>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      }
    >
      {krok === null && (
        <fieldset data-rz="druh-kroku">
          <legend className="text-[15px] font-extrabold text-ink">Čo má krok spraviť</legend>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {druhy.map((d) => (
              <Volba
                key={d.druh}
                name={`${id}-druh`}
                value={d.druh}
                checked={druh === d.druh}
                onVyber={() => {
                  setDruh(d.druh)
                  setChyby({})
                  setHlasenie(null)
                  setModul('')
                }}
                rz={`druh-${d.druh}`}
              >
                {d.nazov}
              </Volba>
            ))}
          </div>
          {druh && <p className="mt-2 text-[13px] font-medium text-ink-2">{DRUHY.find((d) => d.druh === druh)?.popis}</p>}
          {chyby.druh && <p className="mt-2 text-sm font-semibold text-error">{chyby.druh}</p>}
        </fieldset>
      )}

      {druh === 'konfiguratory' && (
        <fieldset className={cx(krok === null && BLOK)} data-rz="konfiguratory-kroku">
          <legend className="text-[15px] font-extrabold text-ink">Ktoré konfigurátory zapnúť</legend>
          <p className="mt-0.5 text-[13px] font-medium text-ink-2">Zapnuté konfigurátory ostanú zapnuté – skript nič nevypína.</p>
          <div className="mt-1 grid sm:grid-cols-2">
            {konfiguratory.map((k) => (
              <Zaskrtnutie
                key={k.kod}
                popis={`${String(k.cislo).padStart(2, '0')}${NB}${k.nazov}`}
                checked={kody.includes(k.kod)}
                onChange={(z) => {
                  setKody((x) => (z ? [...x, k.kod] : x.filter((y) => y !== k.kod)))
                  setChyby({})
                }}
                className="ml-3"
              />
            ))}
          </div>
          {chyby.kody && <p className="mt-2 text-sm font-semibold text-error">{chyby.kody}</p>}
        </fieldset>
      )}

      {druh !== null && druh !== 'konfiguratory' && (
        <div className={cx(krok === null && BLOK, 'grid gap-4')}>
          {druh === 'polozky' && krok?.druh === 'polozky' ? (
            <p className="text-sm font-medium text-ink-2">
              Konfigurátor: <span className="font-bold text-ink">{konf?.nazov ?? modul}</span>
            </p>
          ) : (
            vyberKonfiguratora(druh === 'rychlyStart' ? sRychlymStartom : konfiguratory)
          )}

          {druh === 'polozky' && modul && (
            <PolozkyKroku
              riadky={riadky}
              onZmen={(r) => {
                setRiadky(r)
                setChyby({})
              }}
              cennik={cennik?.modul === modul ? cennik.polozky : null}
              bezneVymery={podklady.bezneVymery}
              chyby={chyby}
              nazovKonfiguratora={konf?.nazov ?? modul}
            />
          )}

          {druh === 'zostava' && modul && (
            <fieldset data-rz="zostavy-kroku">
              <legend className="text-[15px] font-extrabold text-ink">Zostava</legend>
              {zostavy?.modul !== modul ? (
                <p role="status" className="mt-2 text-sm font-medium text-ink-2">
                  Načítavajú sa zostavy…
                </p>
              ) : zostavy.zostavy.length === 0 ? (
                <p className="mt-2 text-sm font-medium text-ink-2">
                  {konf?.nazov} zatiaľ nemá žiadnu zostavu. Založíte ju v{' '}
                  <Link href={`${trasaKonfiguratora(modul)}?zalozka=zostavy`} className="font-bold text-accent-ink underline-offset-2 hover:underline">
                    Správe konfigurátora
                  </Link>
                  .
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {zostavy.zostavy.map((z) => (
                    <Volba key={z.id} name={`${id}-zostava`} value={z.id} checked={zostavaId === z.id} onVyber={() => setZostavaId(z.id)} doplnok={z.aktivna ? undefined : 'neaktívna'}>
                      {z.nazov}
                    </Volba>
                  ))}
                </div>
              )}
              {chyby.zostava && <p className="mt-2 text-sm font-semibold text-error">{chyby.zostava}</p>}
            </fieldset>
          )}

          {druh === 'rychlyStart' && modul && konf && (
            <fieldset data-rz="rychle-starty-kroku">
              <legend className="text-[15px] font-extrabold text-ink">Rýchly štart</legend>
              {krok?.druh === 'rychlyStart' && krok.start.druh === 'vyskyty' && (
                <p className="mt-1 text-[13px] font-medium text-ink-2">
                  Krok teraz zvolí {krok.start.vyskyty.length === 1 ? 'jednu prácu' : `${krok.start.vyskyty.length} prác`} uložených zo zákazky. Vyberte rýchly štart, ak ich chcete nahradiť.
                </p>
              )}
              {konf.rychleStarty.length === 0 ? (
                <p className="mt-2 text-sm font-medium text-ink-2">{konf.nazov} nemá rýchle štarty.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {konf.rychleStarty.map((s) => (
                    <Volba key={s.id} name={`${id}-start`} value={s.id} checked={startId === s.id} onVyber={() => setStartId(s.id)}>
                      {s.nazov}
                    </Volba>
                  ))}
                </div>
              )}
              {chyby.start && <p className="mt-2 text-sm font-semibold text-error">{chyby.start}</p>}
            </fieldset>
          )}

          {druh === 'prirazka' && modul && (
            <Pole
              popis="Prirážka"
              jednotka="%"
              inputMode="decimal"
              value={prirazka}
              onChange={(e) => {
                setPrirazka(e.currentTarget.value)
                setChyby({})
              }}
              chyba={chyby.prirazka ?? null}
              placeholder="napr. 25"
              napoveda="Skript ju nastaví konfigurátoru v zákazke a povie starú a novú hodnotu."
              className="max-w-56"
            />
          )}

          {druh === 'texty' && modul && <TextyKroku f={texty} onZmen={(t) => (setTexty(t), setChyby({}))} chyby={chyby} />}
        </div>
      )}
    </PanelSpravy>
  )
}

function infoZPodkladov(p: PolozkaZvyklosti | undefined) {
  return p ? { nazov: p.nazov, mj: p.mj, aktivna: p.aktivna, modulKod: p.modulKod } : undefined
}

/** Texty kroku: zaškrtnuté časti (poznámky, termín, splátky) a ich polia – nič vybrané vopred. */
function TextyKroku({ f, onZmen, chyby }: { f: PoliaTextovKroku; onZmen: (f: PoliaTextovKroku) => void; chyby: Readonly<Record<string, string>> }) {
  const id = useId()
  const sucet = sucetPercent(f.platby)
  return (
    <div data-rz="texty-kroku">
      <p className="text-[15px] font-extrabold text-ink">Čo má krok nastaviť</p>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">Ostatné texty konfigurátora ostanú, ako sú v zákazke.</p>
      {chyby.casti && <p className="mt-2 text-sm font-semibold text-error">{chyby.casti}</p>}

      <Zaskrtnutie popis="Poznámky" checked={f.menitPoznamky} onChange={(z) => onZmen({ ...f, menitPoznamky: z })} className="mt-1 ml-3" />
      {f.menitPoznamky && (
        <div className="mb-3 ml-1 border-l-2 border-line pl-4">
          {f.poznamky.length === 0 && <p className="text-sm font-medium text-ink-2">Bez poznámok – krok ich v zákazke vymaže.</p>}
          <ul className="flex flex-col gap-2">
            {f.poznamky.map((p, i) => (
              <li key={p.kluc} className="flex items-start gap-1">
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">Poznámka {i + 1}</span>
                  <textarea
                    rows={2}
                    value={p.text}
                    maxLength={4000}
                    aria-invalid={chyby[`poznamky.${i}`] ? true : undefined}
                    onChange={(e) => {
                      const text = e.currentTarget.value
                      onZmen({ ...f, poznamky: f.poznamky.map((x, j) => (j === i ? { ...x, text } : x)) })
                    }}
                    className={cx(TRIEDA_POLA, 'block resize-y py-2.5 leading-[1.45]')}
                  />
                </label>
                <Button variant="quiet" size="icon" aria-label={`Odstrániť poznámku ${i + 1}`} onClick={() => onZmen({ ...f, poznamky: f.poznamky.filter((_, j) => j !== i) })}>
                  <Icon name="zavriet" size={14} />
                </Button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => onZmen({ ...f, poznamky: [...f.poznamky, { kluc: novyKluc(), text: '' }] })} disabled={f.poznamky.length >= MAX_POZNAMOK} className={PRIDAT}>
            <Icon name="plus" size={14} strokeWidth={2.6} />
            Pridať poznámku
          </button>
        </div>
      )}

      <Zaskrtnutie popis="Termín" checked={f.menitTermin} onChange={(z) => onZmen({ ...f, menitTermin: z })} className="ml-3" />
      {f.menitTermin && (
        <div className="mb-3 ml-1 border-l-2 border-line pl-4">
          <Pole
            popis="Text termínu"
            value={f.termin}
            maxLength={500}
            placeholder="napr. cca 5 týždňov"
            onChange={(e) => onZmen({ ...f, termin: e.currentTarget.value })}
            chyba={chyby.termin ?? null}
            napoveda="Termín bude „dohodou“ s týmto textom; prázdny = iba dohodou."
          />
        </div>
      )}

      <Zaskrtnutie popis="Splátky" checked={f.menitPlatby} onChange={(z) => onZmen({ ...f, menitPlatby: z })} className="ml-3" />
      {f.menitPlatby && (
        <div className="ml-1 border-l-2 border-line pl-4">
          <p className="text-[13px] font-medium text-ink-2">V % zo sumy s DPH. Súčet musí byť 100{NB}%, alebo žiadne splátky.</p>
          <ol className="mt-2 flex flex-col gap-2">
            {f.platby.map((p, i) => (
              <li key={p.kluc} className="flex items-start gap-2">
                <Pole
                  popis={<span className="sr-only">Podiel {i + 1}. splátky</span>}
                  jednotka="%"
                  inputMode="decimal"
                  value={p.podiel}
                  onChange={(e) => {
                    const podiel = e.currentTarget.value
                    onZmen({ ...f, platby: f.platby.map((x, j) => (j === i ? { ...x, podiel } : x)) })
                  }}
                  chyba={chyby[`platby.${i}.podiel`] ?? null}
                  className="w-24 shrink-0"
                />
                <Pole
                  popis={<span className="sr-only">Kedy sa platí {i + 1}. splátka</span>}
                  value={p.udalost}
                  maxLength={300}
                  placeholder="napr. po podpise ZoD"
                  onChange={(e) => {
                    const udalost = e.currentTarget.value
                    onZmen({ ...f, platby: f.platby.map((x, j) => (j === i ? { ...x, udalost } : x)) })
                  }}
                  chyba={chyby[`platby.${i}.udalost`] ?? null}
                  className="min-w-0 flex-1"
                />
                <Button variant="quiet" size="icon" aria-label={`Odstrániť ${i + 1}. splátku`} onClick={() => onZmen({ ...f, platby: f.platby.filter((_, j) => j !== i) })}>
                  <Icon name="zavriet" size={14} />
                </Button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => onZmen({ ...f, platby: [...f.platby, { kluc: novyKluc(), podiel: zvysokDoSto(f.platby), udalost: '' }] })}
            disabled={f.platby.length >= MAX_SPLATOK}
            className={PRIDAT}
          >
            <Icon name="plus" size={14} strokeWidth={2.6} />
            Pridať splátku
          </button>
          {sucet !== null && (
            <p id={`${id}-sucet`} className={cx('mt-2 text-sm font-bold', chyby.platby ? 'text-error' : 'text-ink-2')}>
              Spolu <span className="num">{sucet.replace('.', ',')}{NB}%</span>
              {chyby.platby ? ` – ${chyby.platby}` : ''}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
