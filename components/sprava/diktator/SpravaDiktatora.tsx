'use client'

import { useMemo, useState, useTransition } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Button, ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import {
  aplikujPredvolbuCislovania,
  farbaKrokuMeta,
  FARBY_KROKOV_DIKTATORA,
  formatujCisloProjektuDiktatora,
  normalizujCislovanieFirmy,
  normalizujSablonuFirmy,
  predvoleneCislovanieFirmy,
  predvolenaSablonaFirmy,
  PREDVOLBY_CISLOVANIA,
  TOKENY_MASKY,
  zostavMaskuCislovania,
  type CislovanieFirmyDiktator,
  type FarbaKrokuId,
  type FirmaDiktatora,
  type NastaveniaDiktatora,
  type OsobaDiktatora,
  type SablonaFirmyDiktator,
  type SablonaKrokuDiktatora,
  type TypNadvaznostiDiktatora,
} from '@/lib/diktator'
import { ulozNastaveniaDiktatora } from '@/lib/diktator/akcie'
import { TRASY } from '@/lib/moduly'

export type SpravaDiktatoraProps = {
  pociatocneNastavenia: NastaveniaDiktatora
  firmy: FirmaDiktatora[]
  interniPouzivatelia: OsobaDiktatora[]
  admin: boolean
}

/**
 * Správa → Diktátor (`/sprava/diktator`, odkukané z `DiktatorSettingsSection.tsx` v Terminátorovi):
 * 1. Zapnutie nástroja Diktátor podľa firiem MacGyvera,
 * 2. Číselník externých osôb (stavbyvedúci, stolári, projektanti) popri účtoch MacGyvera,
 * 3. Per-firma skladačka číslovania projektov so živým náhľadom a 6 predvoľbami + vlastnou maskou,
 * 4. Pravidlá výpočtu termínov a vzory názvov pre Kalendár a Úlohy,
 * 5. Predvolená šablóna krokov (`1..X`) pre vybranú firmu.
 */
export function SpravaDiktatora({
  pociatocneNastavenia,
  firmy,
  interniPouzivatelia,
  admin,
}: SpravaDiktatoraProps) {
  const [nastavenia, setNastavenia] = useState<NastaveniaDiktatora>(pociatocneNastavenia)
  const [vybranaFirmaId, setVybranaFirmaId] = useState<string>(
    () => firmy.find((f) => f.predvolena)?.id ?? firmy[0]?.id ?? '',
  )
  const [noveMeno, setNoveMeno] = useState('')
  const [novaFunkcia, setNovaFunkcia] = useState('')
  const [novyEmail, setNovyEmail] = useState('')
  const [zmenene, setZmenene] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [uklada, startTransition] = useTransition()

  const vybranaFirma = useMemo(
    () => firmy.find((f) => f.id === vybranaFirmaId) ?? firmy[0] ?? null,
    [firmy, vybranaFirmaId],
  )

  const vsetkyOsoby = useMemo<OsobaDiktatora[]>(
    () => [...interniPouzivatelia, ...nastavenia.externeOsoby],
    [interniPouzivatelia, nastavenia.externeOsoby],
  )

  const cislovanie = useMemo(
    () => normalizujCislovanieFirmy(nastavenia.cislovaniePodlaFirmy[vybranaFirmaId], vybranaFirma),
    [nastavenia.cislovaniePodlaFirmy, vybranaFirmaId, vybranaFirma],
  )

  const sablona = useMemo(
    () => normalizujSablonuFirmy(nastavenia.sablonyPodlaFirmy[vybranaFirmaId], vybranaFirmaId),
    [nastavenia.sablonyPodlaFirmy, vybranaFirmaId],
  )

  const zapnuteIds = useMemo(
    () => new Set(nastavenia.zapnuteFirmyIds ?? firmy.filter((f) => f.aktivna).map((f) => f.id)),
    [nastavenia.zapnuteFirmyIds, firmy],
  )

  const zmen = (zmena: (prev: NastaveniaDiktatora) => NastaveniaDiktatora) => {
    if (!admin) return
    setNastavenia((prev) => zmena(prev))
    setZmenene(true)
    setHlasenie(null)
  }

  const uloz = () => {
    if (!admin) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladám nastavenia Diktátora…' })
    startTransition(async () => {
      const res = await ulozNastaveniaDiktatora(nastavenia)
      if (!res.ok) {
        setHlasenie({ druh: 'chyba', text: res.sprava })
        return
      }
      setNastavenia(res.nastavenia)
      setZmenene(false)
      setHlasenie({ druh: 'ok', text: 'Nastavenia Diktátora (číslovanie, šablóny aj osoby) sú uložené.' })
    })
  }

  const prepniFirmu = (firmaId: string, zapnut: boolean) => {
    zmen((prev) => {
      const aktualne = prev.zapnuteFirmyIds ?? firmy.filter((f) => f.aktivna).map((f) => f.id)
      return {
        ...prev,
        zapnuteFirmyIds: zapnut
          ? Array.from(new Set([...aktualne, firmaId]))
          : aktualne.filter((id) => id !== firmaId),
      }
    })
  }

  const upravCislovanie = (
    patch:
      | Partial<CislovanieFirmyDiktator>
      | ((cur: CislovanieFirmyDiktator) => CislovanieFirmyDiktator),
  ) => {
    if (!vybranaFirmaId) return
    zmen((prev) => {
      const cur = normalizujCislovanieFirmy(prev.cislovaniePodlaFirmy[vybranaFirmaId], vybranaFirma)
      const dalsieRaw = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch }
      const sMaskou: CislovanieFirmyDiktator = dalsieRaw.pouzitVlastnuMasku
        ? dalsieRaw
        : { ...dalsieRaw, maska: zostavMaskuCislovania(dalsieRaw) }
      return {
        ...prev,
        cislovaniePodlaFirmy: {
          ...prev.cislovaniePodlaFirmy,
          [vybranaFirmaId]: normalizujCislovanieFirmy(sMaskou, vybranaFirma),
        },
      }
    })
  }

  const upravSablonu = (
    patch: Partial<SablonaFirmyDiktator> | ((cur: SablonaFirmyDiktator) => SablonaFirmyDiktator),
  ) => {
    if (!vybranaFirmaId) return
    zmen((prev) => {
      const cur = normalizujSablonuFirmy(prev.sablonyPodlaFirmy[vybranaFirmaId], vybranaFirmaId)
      const dalsieRaw = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch }
      return {
        ...prev,
        sablonyPodlaFirmy: {
          ...prev.sablonyPodlaFirmy,
          [vybranaFirmaId]: normalizujSablonuFirmy(dalsieRaw, vybranaFirmaId),
        },
      }
    })
  }

  const upravKrokSablony = (krokId: string, fn: (k: SablonaKrokuDiktatora) => SablonaKrokuDiktatora) => {
    upravSablonu((tpl) => ({ ...tpl, kroky: tpl.kroky.map((k) => (k.id === krokId ? fn(k) : k)) }))
  }

  const pridajKrokSablony = () => {
    upravSablonu((tpl) => {
      const posledny = tpl.kroky[tpl.kroky.length - 1]
      const idx = tpl.kroky.length
      const farba = farbaKrokuMeta(undefined, idx)
      const novy: SablonaKrokuDiktatora = {
        id: `tpl-${vybranaFirmaId.slice(0, 6)}-${Date.now().toString(36).slice(-5)}`,
        nazov: `Nový krok ${idx + 1}`,
        popis: '',
        trvanieDni: 3,
        posunDni: 0,
        rezimNadvaznosti: posledny ? 'after' : 'start',
        predchodcoviaIds: posledny ? [posledny.id] : [],
        farbaId: farba.id,
        predvolenaOsobaId: posledny?.predvolenaOsobaId || '',
        predvolenaOsobaMeno: posledny?.predvolenaOsobaMeno,
        predvolenaOsobaEmail: posledny?.predvolenaOsobaEmail,
        doKalendara: true,
        doUloh: true,
      }
      return { ...tpl, kroky: [...tpl.kroky, novy] }
    })
  }

  const posunKrokSablony = (idx: number, delta: -1 | 1) => {
    upravSablonu((tpl) => {
      const ciel = idx + delta
      if (ciel < 0 || ciel >= tpl.kroky.length) return tpl
      const kopia = [...tpl.kroky]
      const [presunuty] = kopia.splice(idx, 1)
      kopia.splice(ciel, 0, presunuty as SablonaKrokuDiktatora)
      return { ...tpl, kroky: kopia }
    })
  }

  const zmazKrokSablony = (krokId: string) => {
    if (sablona.kroky.length <= 1) return
    upravSablonu((tpl) => {
      const ostavaju = tpl.kroky.filter((k) => k.id !== krokId)
      const vycistene = ostavaju.map((k, idx) => {
        const pred = k.predchodcoviaIds.filter((id) => id !== krokId)
        if (k.rezimNadvaznosti !== 'start' && pred.length === 0) {
          const zaloha = idx > 0 ? [ostavaju[idx - 1]!.id] : []
          return {
            ...k,
            rezimNadvaznosti: zaloha.length > 0 ? k.rezimNadvaznosti : ('start' as const),
            predchodcoviaIds: zaloha,
          }
        }
        return { ...k, predchodcoviaIds: pred }
      })
      return { ...tpl, kroky: vycistene }
    })
  }

  const obnovPredvoleneFirmy = () => {
    if (!vybranaFirmaId) return
    zmen((prev) => ({
      ...prev,
      cislovaniePodlaFirmy: {
        ...prev.cislovaniePodlaFirmy,
        [vybranaFirmaId]: predvoleneCislovanieFirmy(vybranaFirma),
      },
      sablonyPodlaFirmy: {
        ...prev.sablonyPodlaFirmy,
        [vybranaFirmaId]: predvolenaSablonaFirmy(vybranaFirmaId),
      },
    }))
  }

  const pridajExternuOsobu = () => {
    const meno = noveMeno.trim()
    if (!meno) return
    zmen((prev) => ({
      ...prev,
      externeOsoby: [
        ...prev.externeOsoby,
        {
          id: `ext-${Date.now().toString(36)}`,
          meno,
          funkcia: novaFunkcia.trim(),
          email: novyEmail.trim().toLowerCase(),
          externe: true,
        },
      ],
    }))
    setNoveMeno('')
    setNovaFunkcia('')
    setNovyEmail('')
  }

  const zmazExternuOsobu = (id: string) => {
    zmen((prev) => ({
      ...prev,
      externeOsoby: prev.externeOsoby.filter((o) => o.id !== id),
    }))
  }

  const ukazka0 = formatujCisloProjektuDiktatora(cislovanie, cislovanie.dalsieCislo)
  const ukazka1 = formatujCisloProjektuDiktatora(cislovanie, cislovanie.dalsieCislo + 1)
  const ukazka2 = formatujCisloProjektuDiktatora(cislovanie, cislovanie.dalsieCislo + 2)

  return (
    <div className="flex flex-col gap-5" data-rz="sprava-diktatora">
      <HlavickaSpravy
        nazov="Diktátor"
        popis="Zapnutie Diktátora podľa firiem, skladačka číslovania projektov, predvolené šablóny krokov a číselník zodpovedných osôb."
        akcie={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href={TRASY.diktator} variant="secondary">
              <Icon name="kalendar" size={15} />
              Otvoriť Diktátor
            </ButtonLink>
            {admin && (
              <Button disabled={uklada} onClick={uloz} data-rz="ulozit-spravu-diktatora">
                <Icon name="fajka" size={15} />
                {uklada ? 'Ukladám…' : zmenene ? 'Uložiť nastavenia' : 'Uložené'}
              </Button>
            )}
          </div>
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      {/* 1. ZAPNUTIE DIKTÁTORA PODĽA FIRMY */}
      <section aria-label="Zapnutie Diktátora podľa firmy" className="flex flex-col gap-2">
        <h2 className="px-1 text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
          1. Zapnutie nástroja Diktátor podľa firmy
        </h2>
        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
          {firmy.map((f) => {
            const zapnuta = zapnuteIds.has(f.id)
            const vybrana = f.id === vybranaFirmaId
            return (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-[200px] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-ink">{f.nazov}</span>
                    {f.predvolena && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-ink">
                        Predvolená firma
                      </span>
                    )}
                    <span
                      className={cx(
                        'rounded-full px-2 py-0.5 text-[11px] font-bold',
                        zapnuta ? 'bg-profit-soft text-profit' : 'bg-card-2 text-ink-2',
                      )}
                    >
                      {zapnuta ? 'Zapnuté v Diktátorovi' : 'Vypnuté'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-ink-2">
                    Predpona ponúk: <strong className="num text-ink">{f.predponaCisla || 'bez predpony'}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Button
                    variant={vybrana ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setVybranaFirmaId(f.id)}
                  >
                    {vybrana ? 'Upravuješ nižšie' : 'Nastaviť šablónu'}
                  </Button>
                  <span id={`dikt-firma-${f.id}`} className="sr-only">
                    Zapnúť Diktátor pre {f.nazov}
                  </span>
                  <Prepinac
                    oznacenie={`dikt-firma-${f.id}`}
                    zapnuty={zapnuta}
                    disabled={!admin}
                    onPrepni={(v) => prepniFirmu(f.id, v)}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 2. ČÍSELNÍK ZODPOVEDNÝCH OSÔB (EXTERNÍ SPOLUPRACOVNÍCI + ÚČTY MACGYVERA) */}
      <section aria-label="Zodpovedné osoby pre Diktátor" className="flex flex-col gap-2">
        <h2 className="px-1 text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
          2. Zodpovedné osoby a subdodávatelia ({vsetkyOsoby.length})
        </h2>
        <div className="flex flex-col gap-3 rounded-card border border-line bg-card p-4">
          <p className="text-[13px] text-ink-2">
            V Diktátorovi sa automaticky ponúkajú všetci aktívni používatelia MacGyvera ({interniPouzivatelia.length}).
            Nižšie môžeš doplniť aj stavbyvedúcich, stolárov či majstrov bez prihlasovacieho účtu.
          </p>

          {nastavenia.externeOsoby.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {nastavenia.externeOsoby.map((os) => (
                <span
                  key={os.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card-2 px-3 py-1 text-[12.5px] font-semibold text-ink"
                >
                  <span>
                    {os.meno}
                    {os.funkcia ? ` · ${os.funkcia}` : ''}
                  </span>
                  {admin && (
                    <button
                      type="button"
                      onClick={() => zmazExternuOsobu(os.id)}
                      aria-label={`Odstrániť osobu ${os.meno}`}
                      className="text-ink-2 hover:text-error"
                    >
                      <Icon name="zavriet" size={12} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {admin && (
            <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Meno a priezvisko</span>
                <input
                  type="text"
                  value={noveMeno}
                  onChange={(e) => setNoveMeno(e.target.value)}
                  placeholder="napr. Tibor Garaj"
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Profesia / funkcia</span>
                <input
                  type="text"
                  value={novaFunkcia}
                  onChange={(e) => setNovaFunkcia(e.target.value)}
                  placeholder="napr. Stolárska výroba"
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">E-mail (voliteľné)</span>
                <input
                  type="email"
                  value={novyEmail}
                  onChange={(e) => setNovyEmail(e.target.value)}
                  placeholder="meno@firma.sk"
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                />
              </label>
              <Button variant="secondary" size="sm" disabled={!noveMeno.trim()} onClick={pridajExternuOsobu}>
                <Icon name="plus" size={14} />
                Pridať osobu
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* 3. SKLADAČKA ČÍSLOVANIA PROJEKTOV PODĽA FIRMY */}
      {vybranaFirma && (
        <section aria-label="Číslovanie projektov" className="flex flex-col gap-2">
          <h2 className="px-1 text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
            3. Číslovanie projektov — {vybranaFirma.nazov}
          </h2>

          <div className="flex flex-col gap-4 rounded-card border border-line bg-card p-4 sm:p-5">
            {/* Živý náhľad vygenerovaného čísla */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-accent-2 bg-accent-soft px-4 py-3">
              <div>
                <div className="text-[12px] font-bold text-ink-2">
                  Živý náhľad číslovania ({vybranaFirma.nazov})
                </div>
                <div className="num mt-0.5 text-[22px] font-extrabold tracking-[-0.02em] text-accent-ink">
                  {ukazka0}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-ink-2">Nasledujúce v rade:</span>
                <span className="num rounded-full border border-line bg-card px-2.5 py-0.5 text-[12px] font-bold text-ink">
                  {ukazka1}
                </span>
                <span className="num rounded-full border border-line bg-card px-2.5 py-0.5 text-[12px] font-bold text-ink">
                  {ukazka2}
                </span>
              </div>
            </div>

            {/* 6 rýchlych 1-klik predvolieb */}
            <div>
              <span className="mb-1.5 block text-[12.5px] font-bold text-ink-2">
                Rýchle predvoľby tvaru čísla projektu
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {PREDVOLBY_CISLOVANIA.map((p) => {
                  const aktivna = !cislovanie.pouzitVlastnuMasku && cislovanie.predvolba === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!admin}
                      onClick={() => upravCislovanie((cur) => aplikujPredvolbuCislovania(cur, p.id, vybranaFirma))}
                      className={cx(
                        'flex flex-col gap-0.5 rounded-[10px] border px-3 py-2 text-left transition-colors',
                        aktivna
                          ? 'border-accent bg-accent-soft'
                          : 'border-line bg-card hover:border-accent/50 hover:bg-card-2/50',
                      )}
                    >
                      <span className={cx('num text-[13.5px] font-bold', aktivna ? 'text-accent-ink' : 'text-ink')}>
                        {p.ukazka}
                      </span>
                      <span className="text-[11.5px] text-ink-2">{p.nazov}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Detailné parametre skladania čísla */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Písmená pred číslom (prefix)</span>
                <input
                  type="text"
                  disabled={!admin}
                  value={cislovanie.prefix}
                  placeholder="napr. SPR, MN, KUCH (alebo prázdne)"
                  onChange={(e) =>
                    upravCislovanie({ prefix: e.target.value.toUpperCase(), pouzitVlastnuMasku: false })
                  }
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13.5px] font-semibold text-ink focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Oddeľovač za písmenami</span>
                <select
                  disabled={!admin}
                  value={cislovanie.oddelovacPrefix}
                  onChange={(e) => upravCislovanie({ oddelovacPrefix: e.target.value, pouzitVlastnuMasku: false })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                >
                  <option value="-">Pomlčka ( - )</option>
                  <option value="/">Lomka ( / )</option>
                  <option value=".">Bodka ( . )</option>
                  <option value="_">Podčiarkovník ( _ )</option>
                  <option value="">Bez oddeľovača</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Zobrazenie roku</span>
                <select
                  disabled={!admin}
                  value={cislovanie.formatRoka}
                  onChange={(e) =>
                    upravCislovanie({ formatRoka: e.target.value as '4' | '2' | 'none', pouzitVlastnuMasku: false })
                  }
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                >
                  <option value="4">Celý rok — 4 číslice (2026)</option>
                  <option value="2">Skrátený rok — 2 číslice (26)</option>
                  <option value="none">Bez roku (iba poradie)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Poradie roku a čísla</span>
                <select
                  disabled={!admin || cislovanie.formatRoka === 'none'}
                  value={cislovanie.poziciaRoka}
                  onChange={(e) =>
                    upravCislovanie({ poziciaRoka: e.target.value as 'before' | 'after', pouzitVlastnuMasku: false })
                  }
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink disabled:opacity-50"
                >
                  <option value="before">Rok → Poradové číslo</option>
                  <option value="after">Poradové číslo → Rok</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Oddeľovač rok / číslo</span>
                <select
                  disabled={!admin || cislovanie.formatRoka === 'none'}
                  value={cislovanie.oddelovacRokCislo}
                  onChange={(e) => upravCislovanie({ oddelovacRokCislo: e.target.value, pouzitVlastnuMasku: false })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink disabled:opacity-50"
                >
                  <option value="/">Lomka ( / )</option>
                  <option value="-">Pomlčka ( - )</option>
                  <option value=".">Bodka ( . )</option>
                  <option value="">Bez oddeľovača (spojené)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Zarovnanie čísla nulami</span>
                <select
                  disabled={!admin}
                  value={String(cislovanie.pocetNul)}
                  onChange={(e) => upravCislovanie({ pocetNul: Number(e.target.value) as 1 | 2 | 3 | 4 })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                >
                  <option value="1">Bez núl (1, 2, 48)</option>
                  <option value="2">Na 2 miesta (01, 48)</option>
                  <option value="3">Na 3 miesta (001, 048)</option>
                  <option value="4">Na 4 miesta (0001, 0048)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Písmená na konci (sufix)</span>
                <input
                  type="text"
                  disabled={!admin}
                  value={cislovanie.sufix}
                  placeholder="napr. -SK, /A (voliteľné)"
                  onChange={(e) => upravCislovanie({ sufix: e.target.value, pouzitVlastnuMasku: false })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Aktuálny rok série</span>
                <input
                  type="number"
                  disabled={!admin}
                  min={2020}
                  max={2100}
                  value={cislovanie.rokSerie}
                  onChange={(e) =>
                    upravCislovanie({ rokSerie: Math.max(2020, Math.min(2100, Number(e.target.value) || 2026)) })
                  }
                  className="num min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13.5px] font-semibold text-ink"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Nasledujúce poradové číslo</span>
                <input
                  type="number"
                  disabled={!admin}
                  min={1}
                  max={999999}
                  value={cislovanie.dalsieCislo}
                  onChange={(e) => upravCislovanie({ dalsieCislo: Math.max(1, Number(e.target.value) || 1) })}
                  className="num min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13.5px] font-semibold text-ink"
                />
              </label>
            </div>

            {/* Vlastná maska */}
            <div className="flex flex-col gap-2.5 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div id="dikt-vlastna-maska" className="text-[13.5px] font-bold text-ink">
                    Vlastná maska tvaru (pre ľubovoľnú kombináciu znakov)
                  </div>
                  <div className="text-[12px] text-ink-2">
                    Premenné: <code>{'{PISMENA}'}</code>, <code>{'{RRRR}'}</code>, <code>{'{RR}'}</code>,{' '}
                    <code>{'{CISLO}'}</code>, <code>{'{SUFIX}'}</code>
                  </div>
                </div>
                <Prepinac
                  oznacenie="dikt-vlastna-maska"
                  zapnuty={cislovanie.pouzitVlastnuMasku}
                  disabled={!admin}
                  onPrepni={(v) => upravCislovanie({ pouzitVlastnuMasku: v, predvolba: v ? 'custom' : cislovanie.predvolba })}
                />
              </div>

              {cislovanie.pouzitVlastnuMasku && (
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    disabled={!admin}
                    value={cislovanie.maska}
                    placeholder="napr. {PISMENA}-{RRRR}/{CISLO}"
                    onChange={(e) =>
                      upravCislovanie({ pouzitVlastnuMasku: true, predvolba: 'custom', maska: e.target.value })
                    }
                    className="num min-h-9 rounded-[9px] border border-line bg-card px-3 text-[13.5px] font-semibold text-ink"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {TOKENY_MASKY.map((tok) => (
                      <Button
                        key={tok}
                        variant="secondary"
                        size="sm"
                        disabled={!admin}
                        onClick={() =>
                          upravCislovanie({
                            pouzitVlastnuMasku: true,
                            predvolba: 'custom',
                            maska: `${cislovanie.maska}${tok}`,
                          })
                        }
                      >
                        + {tok}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Prepínače správania číslovania */}
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-3">
                <span id="dikt-rocne-nulovanie" className="text-[13.5px] text-ink">
                  Automaticky vynulovať číselný rad na <strong>1</strong> od 1. januára nového roka
                </span>
                <Prepinac
                  oznacenie="dikt-rocne-nulovanie"
                  zapnuty={cislovanie.nulovatRocne}
                  disabled={!admin}
                  onPrepni={(v) => upravCislovanie({ nulovatRocne: v })}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span id="dikt-rucny-prepis" className="text-[13.5px] text-ink">
                  Povoliť ručné prepísanie čísla projektu priamo v hlavičke projektu
                </span>
                <Prepinac
                  oznacenie="dikt-rucny-prepis"
                  zapnuty={cislovanie.povolitRucnyPrepis}
                  disabled={!admin}
                  onPrepni={(v) => upravCislovanie({ povolitRucnyPrepis: v })}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. PRAVIDLÁ VÝPOČTU A VZORY NÁZVOV */}
      {vybranaFirma && (
        <section aria-label="Pravidlá výpočtu" className="flex flex-col gap-2">
          <h2 className="px-1 text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
            4. Výpočet termínov a vzory názvov — {vybranaFirma.nazov}
          </h2>
          <div className="flex flex-col gap-4 rounded-card border border-line bg-card p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-bold text-ink-2">Predvolený smer výpočtu harmonogramu</span>
                <Segmented
                  label="Predvolený smer výpočtu"
                  value={sablona.smer}
                  onChange={(v) => upravSablonu({ smer: v })}
                  options={[
                    { value: 'backward', label: 'Spätne od ukončenia' },
                    { value: 'forward', label: 'Od štartu dopredu' },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-bold text-ink-2">Započítavané dni</span>
                <Segmented
                  label="Započítavané dni"
                  value={sablona.rezimDni}
                  onChange={(v) => upravSablonu({ rezimDni: v })}
                  options={[
                    { value: 'workdays', label: 'Pracovné dni + sviatky SR' },
                    { value: 'calendar', label: 'Kalendárne dni (Po–Ne)' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Tvar záznamu v Kalendári</span>
                <input
                  type="text"
                  disabled={!admin}
                  value={sablona.vzorKalendara}
                  onChange={(e) => upravSablonu({ vzorKalendara: e.target.value })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink"
                />
                <span className="text-[11.5px] text-ink-2">
                  Premenné: <code>{'{{cislo}}'}</code>, <code>{'{{osoba}}'}</code>, <code>{'{{krok}}'}</code>,{' '}
                  <code>{'{{projekt}}'}</code>
                </span>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-bold text-ink-2">Tvar názvu úlohy</span>
                <input
                  type="text"
                  disabled={!admin}
                  value={sablona.vzorUlohy}
                  onChange={(e) => upravSablonu({ vzorUlohy: e.target.value })}
                  className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink"
                />
                <span className="text-[11.5px] text-ink-2">
                  Premenné: <code>{'{{cislo}}'}</code>, <code>{'{{osoba}}'}</code>, <code>{'{{krok}}'}</code>,{' '}
                  <code>{'{{projekt}}'}</code>
                </span>
              </label>
            </div>
          </div>
        </section>
      )}

      {/* 5. PREDVOLENÁ ŠABLÓNA KROKOV (1..X) PRE VYBRANÚ FIRMU */}
      {vybranaFirma && (
        <section aria-label="Predvolená šablóna krokov" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
              5. Predvolená šablóna krokov ({sablona.kroky.length}) — {vybranaFirma.nazov}
            </h2>
            {admin && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="secondary" size="sm" onClick={obnovPredvoleneFirmy}>
                  <Icon name="vratit" size={14} />
                  Obnoviť predvolené
                </Button>
                <Button size="sm" onClick={pridajKrokSablony}>
                  <Icon name="plus" size={14} />
                  Pridať predvolený krok
                </Button>
              </div>
            )}
          </div>

          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
            {sablona.kroky.map((krok, idx) => {
              const farba = farbaKrokuMeta(krok.farbaId, idx)
              const ineKroky = sablona.kroky.filter((k) => k.id !== krok.id)
              return (
                <div
                  key={krok.id}
                  className="flex flex-col gap-3 px-4 py-3.5"
                  style={{ borderLeft: `4px solid ${farba.solid}` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex min-w-[240px] flex-1 items-center gap-2">
                      <span
                        className="num inline-flex size-6 shrink-0 items-center justify-center rounded-[7px] border text-[12px] font-extrabold"
                        style={{
                          backgroundColor: farba.bg,
                          color: farba.text,
                          borderColor: farba.border,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        disabled={!admin}
                        value={krok.nazov}
                        onChange={(e) => upravKrokSablony(krok.id, (k) => ({ ...k, nazov: e.target.value }))}
                        className="min-h-9 w-full rounded-[9px] border border-line bg-card px-2.5 text-[13.5px] font-bold text-ink"
                      />
                    </div>

                    {admin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => posunKrokSablony(idx, -1)}
                          aria-label={`Posunúť krok ${krok.nazov} vyššie`}
                          className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-ink-2 hover:bg-card-2 disabled:opacity-35"
                        >
                          <Icon name="dole" size={13} className="rotate-180" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sablona.kroky.length - 1}
                          onClick={() => posunKrokSablony(idx, 1)}
                          aria-label={`Posunúť krok ${krok.nazov} nižšie`}
                          className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-ink-2 hover:bg-card-2 disabled:opacity-35"
                        >
                          <Icon name="dole" size={13} />
                        </button>
                        {sablona.kroky.length > 1 && (
                          <button
                            type="button"
                            onClick={() => zmazKrokSablony(krok.id)}
                            aria-label={`Odstrániť krok ${krok.nazov}`}
                            className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-error hover:bg-error-soft"
                          >
                            <Icon name="zavriet" size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    disabled={!admin}
                    value={krok.popis}
                    placeholder="Predvolené zadanie úlohy pre zodpovednú osobu…"
                    onChange={(e) => upravKrokSablony(krok.id, (k) => ({ ...k, popis: e.target.value }))}
                    className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink"
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-bold text-ink-2">Časový rámec (dni)</span>
                      <input
                        type="number"
                        disabled={!admin}
                        min={1}
                        max={365}
                        value={krok.trvanieDni}
                        onChange={(e) =>
                          upravKrokSablony(krok.id, (k) => ({
                            ...k,
                            trvanieDni: Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                          }))
                        }
                        className="num min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-bold text-ink-2">Nadväznosť kroku</span>
                      <select
                        disabled={!admin}
                        value={krok.rezimNadvaznosti}
                        onChange={(e) => {
                          const rezim = e.target.value as TypNadvaznostiDiktatora
                          upravKrokSablony(krok.id, (k) => {
                            if (rezim === 'start') return { ...k, rezimNadvaznosti: 'start', predchodcoviaIds: [] }
                            const zaloha =
                              k.predchodcoviaIds.length > 0
                                ? k.predchodcoviaIds
                                : idx > 0
                                  ? [sablona.kroky[idx - 1]!.id]
                                  : ineKroky[0]
                                    ? [ineKroky[0].id]
                                    : []
                            return {
                              ...k,
                              rezimNadvaznosti: rezim,
                              predchodcoviaIds:
                                rezim === 'parallel_start' || rezim === 'parallel_end' ? zaloha.slice(0, 1) : zaloha,
                            }
                          })
                        }}
                        className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                      >
                        <option value="start">Prvý krok (štart projektu)</option>
                        <option value="after">Po dokončení kroku (sekvenčne)</option>
                        <option value="parallel_start">Paralelne — spoločný štart</option>
                        <option value="parallel_end">Paralelne — spoločný koniec</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-bold text-ink-2">Posun / odstup (dni)</span>
                      <input
                        type="number"
                        disabled={!admin}
                        min={-60}
                        max={180}
                        value={krok.posunDni}
                        onChange={(e) =>
                          upravKrokSablony(krok.id, (k) => ({
                            ...k,
                            posunDni: Math.max(-60, Math.min(180, Number(e.target.value) || 0)),
                          }))
                        }
                        className="num min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-bold text-ink-2">Prednastavená zodpovedná osoba</span>
                      <select
                        disabled={!admin}
                        value={krok.predvolenaOsobaId}
                        onChange={(e) => {
                          const pid = e.target.value
                          const vybrana = vsetkyOsoby.find((o) => o.id === pid)
                          upravKrokSablony(krok.id, (k) => ({
                            ...k,
                            predvolenaOsobaId: pid,
                            predvolenaOsobaMeno: vybrana?.meno,
                            predvolenaOsobaEmail: vybrana?.email || undefined,
                          }))
                        }}
                        className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink"
                      >
                        <option value="">Bez predvolenej osoby</option>
                        {vsetkyOsoby.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.meno}
                            {o.funkcia ? ` (${o.funkcia})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {krok.rezimNadvaznosti !== 'start' && ineKroky.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {sablona.kroky.map((kand, cIdx) => {
                        if (kand.id === krok.id) return null
                        const vybrany = krok.predchodcoviaIds.includes(kand.id)
                        return (
                          <button
                            key={kand.id}
                            type="button"
                            disabled={!admin}
                            onClick={() => {
                              upravKrokSablony(krok.id, (k) => {
                                if (k.rezimNadvaznosti === 'parallel_start' || k.rezimNadvaznosti === 'parallel_end') {
                                  return { ...k, predchodcoviaIds: [kand.id] }
                                }
                                const dalsie = vybrany
                                  ? k.predchodcoviaIds.filter((id) => id !== kand.id)
                                  : [...k.predchodcoviaIds, kand.id]
                                return dalsie.length > 0 ? { ...k, predchodcoviaIds: dalsie } : k
                              })
                            }}
                            className={cx(
                              'inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-[12px] font-bold transition-colors',
                              vybrany
                                ? 'border-accent bg-accent text-na-akcente'
                                : 'border-line bg-card text-ink hover:bg-card-2',
                            )}
                          >
                            Krok {cIdx + 1}: {kand.nazov}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-ink-2">Farba:</span>
                      {FARBY_KROKOV_DIKTATORA.map((col) => {
                        const aktivna = col.id === krok.farbaId
                        return (
                          <button
                            key={col.id}
                            type="button"
                            disabled={!admin}
                            title={col.nazov}
                            aria-label={`Farba ${col.nazov} pre ${krok.nazov}`}
                            onClick={() => upravKrokSablony(krok.id, (k) => ({ ...k, farbaId: col.id as FarbaKrokuId }))}
                            className="inline-flex size-6 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: col.bg,
                              border: aktivna ? `2.5px solid ${col.solid}` : `1px solid ${col.border}`,
                            }}
                          >
                            {aktivna && <span className="size-2 rounded-full" style={{ backgroundColor: col.solid }} />}
                          </button>
                        )
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-2">
                        <span id={`tpl-kal-${krok.id}`} className="text-[12.5px] font-semibold text-ink">
                          Kalendár
                        </span>
                        <Prepinac
                          oznacenie={`tpl-kal-${krok.id}`}
                          zapnuty={krok.doKalendara}
                          disabled={!admin}
                          onPrepni={(v) => upravKrokSablony(krok.id, (k) => ({ ...k, doKalendara: v }))}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span id={`tpl-ulohy-${krok.id}`} className="text-[12.5px] font-semibold text-ink">
                          Úlohy
                        </span>
                        <Prepinac
                          oznacenie={`tpl-ulohy-${krok.id}`}
                          zapnuty={krok.doUloh}
                          disabled={!admin}
                          onPrepni={(v) => upravKrokSablony(krok.id, (k) => ({ ...k, doUloh: v }))}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
