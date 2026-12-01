'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { PataFormulara } from '@/components/ui/PataFormulara'
import { Pole } from '@/components/ui/Pole'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { DataDefinicieSpravy, PolozkaDefinicieSpravy } from '@/lib/data/sprava/definicie'
import type { DefiniciaKonfiguratora, Dlazdica, Id, Krok, SnimkaCeny, TextyDefinicie } from '@/lib/kalkulacia/konfigurator/typy'
import { cenaDlazdice, type CenaNahladu } from '@/lib/sprava/definicia/nahlad'
import { textPodmienkyStavu, vetaPouzitiaPodoby } from '@/lib/sprava/definicia/texty'
import { dopadZmenyNaStarty, vetaDopaduNaStarty } from '@/lib/sprava/definicia/starty'
import { bezPoli, dlazdicaKariet, maKarty, maVeci, odkazyNa, odstranDlazdicu, posunDlazdicu, posunKrok, prepniSkrytie, ratanieZPloch, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { polozkyPreDefiniciu } from '@/lib/sprava/akcie-definicie'
import { zdrojeOverenia } from '@/lib/sprava/definicia/chyby'
import type { ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import { ulozDefiniciu, zakazkyNaStarejPodobe } from '@/lib/sprava/akcie-definicie'
import { vetaStarejPodoby } from '@/lib/sprava/definicia/podoba'
import { formatujCas } from '@/lib/store/texty'
import { useStavZoServera } from '../../useStavZoServera'
import { KartaDlazdice, KartaVlastnejPrace } from './KartaDlazdice'
import { KartyVyrobkov, PanelKarty } from './KartyVyrobkov'
import { PoskytovatelEditora, useEditor, type KontextEditora, type VysledokUlozenia } from './kontext'
import { PanelDlazdice, type CielDlazdice } from './PanelDlazdice'
import { PanelKroku, type CielKroku } from './PanelKroku'
import { TlacidlaRiadku } from './prvky'
import { PanelRychlehoStartu, RychleStartyEditora } from './RychleStarty'
import { ZhodyPoctovEditor } from './ZhodyPoctov'
import { CenaZCennikaDodavatela, PotrebnyVykon } from './PoliaK25'
import { veciSPasmamiVykonu } from '@/lib/sprava/definicia/k25'
import { dlazdiceNaKusy, maPoliaK17, mjDlazdic, nastavMjVlastnej, nastavSucetMnozstva, odkazyZInych } from '@/lib/sprava/definicia/k17'
import { mjL } from '@/lib/kalkulacia/format'
import { VyberPola } from '@/components/ui/Pole'

type Panel =
  | { druh: 'krok'; ciel: CielKroku }
  | { druh: 'dlazdica'; ciel: CielDlazdice }
  | { druh: 'start'; id: Id | null }
  /** karta výrobku (05): nová („+ … z cenníka“, prípadne s položkou z odkazu cenníka) alebo úprava */
  | { druh: 'karta'; dlazdica: Id; volba: Id | null; polozka: string | null }

/**
 * Správa → Konfigurátory → konfigurátor → **Dlaždice a voľby** (docs/KONFIGURATOR-DYNAMICKY.md §7, iba Admin): celý
 * konfigurátor ako ho uvidí rozpočtár – kroky s otázkou a kartami dlaždíc (cena ako v zákazke), detaily a odporúčania,
 * rýchle štarty s počtom a sumou, texty v názvoch. Klik otvorí panel (krok, dlaždica, rýchly štart); poradie
 * a odstránenie sa uložia hneď (oznam s Vrátiť). Ceny sú na čítanie – upravujú sa v cenníku.
 *
 * Ukladá sa vždy celá definícia (`ulozDefiniciu`) za sebou s verziou riadku nastavenia; revíziu, ktorú používa
 * zákazka, server nemení – vznikne nová (zákazky ostávajú na svojej).
 */
export function DlazdiceAVolby({ data: zoServera, nazovModulu }: { data: DataDefinicieSpravy; nazovModulu: string }) {
  const router = useRouter()
  const adresa = useSearchParams()
  const [stav, setStav] = useStavZoServera(zoServera)
  const [extra, setExtra] = useState<{ polozky: Record<string, PolozkaDefinicieSpravy>; ceny: Record<string, SnimkaCeny> }>({ polozky: {}, ceny: {} })
  const [oznam, setOznam] = useState<Hlasenie | null>(null)
  // „?krok=<id>“ v adrese (odkaz „Zvyčajné počty“ zo zákazky) otvorí rovno panel kroku; „?karta=<položka>“ (odkaz
  // „Ponúknuť v konfigurátore“ z cenníka, 05) formulár novej karty s vybranou položkou
  const [panel, setPanel] = useState<Panel | null>(() => {
    const k = adresa.get('krok')
    if (k && zoServera.definicia?.kroky.some((x) => x.id === k)) return { druh: 'krok', ciel: { druh: 'existujuci', id: k } }
    const polozka = adresa.get('karta')
    const karty = zoServera.definicia ? dlazdicaKariet(zoServera.definicia) : null
    if (polozka && karty) return { druh: 'karta', dlazdica: karty.dlazdica.id, volba: karty.parameter.volby.find((v) => v.katalog === polozka)?.id ?? null, polozka }
    return null
  })
  const verzia = useRef(stav.verziaRiadku)
  const fronta = useRef<Promise<void>>(Promise.resolve())
  const fokus = useRef<string | null>(null)
  const ulozRef = useRef<KontextEditora['uloz'] | null>(null)
  const nastavFokus = useCallback((x: string) => {
    fokus.current = x
  }, [])

  useEffect(() => {
    verzia.current = zoServera.verziaRiadku
  }, [zoServera.verziaRiadku])

  const uloz = useCallback(
    (def: DefiniciaKonfiguratora, moznosti: { oznam?: string; vratit?: DefiniciaKonfiguratora; bezDovetku?: boolean } = {}): Promise<VysledokUlozenia> =>
      new Promise((resolve) => {
        fronta.current = fronta.current.then(async () => {
          let v: Awaited<ReturnType<typeof ulozDefiniciu>>
          try {
            v = await ulozDefiniciu(stav.modulKod, def, verzia.current ?? undefined)
          } catch {
            v = { ok: false, dovod: 'chyba', sprava: 'Uloženie sa nepodarilo. Skontrolujte pripojenie a skúste to znova.' }
          }
          if (!v.ok) {
            const konflikt = v.dovod === 'konflikt'
            setOznam({ druh: 'chyba', text: v.sprava, akcia: konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
            return resolve({ ok: false, sprava: v.sprava, konflikt })
          }
          verzia.current = v.verziaRiadku
          setStav((s) => ({ ...s, definicia: v.definicia, definiciaId: v.definiciaId, revizia: v.revizia, verziaRiadku: v.verziaRiadku, zmenene: v.zmenene, pouziva: v.novaRevizia ? 0 : s.pouziva }))
          // k24 b-B3 (R8), b-B6: po zmene veta menuje rozpracované zákazky, ktoré si nechajú starú podobu (aj keď sa
          // menila už nová, nepoužitá revízia – odstránenie kroku po odstránení dlaždice)
          let podoba: string | null = null
          if (v.zmeny > 0 || v.novaRevizia) {
            const z = await zakazkyNaStarejPodobe(stav.modulKod).catch(() => null)
            podoba = vetaStarejPodoby(z?.ok ? z.zakazky : [], v.novaRevizia)
          }
          if (moznosti.oznam) {
            const vratit = moznosti.vratit
            setOznam({
              druh: 'ok',
              text: `${moznosti.oznam}${podoba && !moznosti.bezDovetku ? ` ${podoba}` : ''}`,
              akcia: vratit ? { text: 'Vrátiť', onClick: () => void ulozRef.current?.(vratit, { oznam: 'Zmena je vrátená.' }) } : undefined,
            })
          }
          resolve({ ok: true, varovania: v.varovania, zmeny: v.zmeny, novaRevizia: v.novaRevizia, podoba })
        })
      }),
    [router, setStav, stav.modulKod],
  )

  useEffect(() => {
    ulozRef.current = uloz
  }, [uloz])

  // položka z odkazu cenníka ešte nie je medzi položkami definície – názov a cena pre formulár karty
  const polozkaZOdkazu = panel?.druh === 'karta' ? panel.polozka : null
  useEffect(() => {
    if (!polozkaZOdkazu || zoServera.polozky[polozkaZOdkazu]) return
    let zrusene = false
    void polozkyPreDefiniciu(zoServera.modulKod, [polozkaZOdkazu]).then((v) => {
      if (!zrusene && v.ok) setExtra((e) => ({ polozky: { ...e.polozky, ...v.polozky }, ceny: { ...e.ceny, ...v.ceny } }))
    })
    return () => {
      zrusene = true
    }
  }, [polozkaZOdkazu, zoServera.modulKod, zoServera.polozky])

  // ceny na kartách (engine) – iba pri zmene definície alebo cien, nie pri každom písaní
  const cenyDlazdic = useMemo(() => {
    const out = new Map<string, CenaNahladu>()
    if (!stav.definicia) return out
    const ceny = { ...extra.ceny, ...stav.ceny }
    for (const { dlazdica } of vsetkyDlazdice(stav.definicia)) out.set(dlazdica.id, cenaDlazdice(dlazdica, { ceny, prirazka: stav.prirazka, texty: stav.definicia.texty, predajZCennika: stav.definicia.predajZCennika === true }))
    return out
  }, [stav.definicia, stav.ceny, stav.prirazka, extra.ceny])

  // po posune kroku alebo dlaždice ostane focus na tom istom tlačidle (riadok sa v DOM presunul)
  useLayoutEffect(() => {
    const f = fokus.current
    if (!f) return
    fokus.current = null
    document.querySelector<HTMLElement>(f)?.focus()
  }, [stav.definicia])

  if (!stav.definicia) {
    return (
      <BoxCasti nadpis="Dlaždice a voľby" data-rz="bez-definicie">
        <TeloBoxu>
          <p className="text-[15px] font-semibold text-ink">Tento konfigurátor sa skladá z cenníka (tabuľka).</p>
          <p className="mt-1 text-[13px] font-medium text-ink-2">
            Dlaždice a voľby zatiaľ nemá – rozpočtár v ňom vyberá položky z cenníka. Vytvorenie dlaždíc z cenníka príde v ďalšom vydaní.
          </p>
        </TeloBoxu>
      </BoxCasti>
    )
  }
  const def = stav.definicia
  // k17 (docs/KOLO-K17.md U12, U19, U21): súčty v MJ, zhoda počtov, MJ vlastnej položky – podľa tvaru definície
  const k17 = maPoliaK17(def)
  const kontext: KontextEditora = {
    kod: stav.modulKod,
    nazovModulu,
    data: stav,
    definicia: def,
    polozky: { ...extra.polozky, ...stav.polozky },
    ceny: { ...extra.ceny, ...stav.ceny },
    pridajPolozky: (polozky, ceny) => setExtra((e) => ({ polozky: { ...e.polozky, ...polozky }, ceny: { ...e.ceny, ...ceny } })),
    uloz,
    oznam: setOznam,
  }

  const posunKroku = async (k: Krok, smer: -1 | 1) => {
    const novy = posunKrok(def, k.id, smer)
    if (!novy) return
    nastavFokus(`[data-krok-id="${k.id}"] [data-smer="${smer < 0 ? 'hore' : 'dole'}"]`)
    const predtym = def
    setStav((s) => ({ ...s, definicia: novy }))
    const v = await uloz(novy, { oznam: `Krok „${k.nazov}“ je ${smer < 0 ? 'vyššie' : 'nižšie'}.` })
    if (!v.ok) setStav((s) => ({ ...s, definicia: predtym }))
  }

  return (
    <PoskytovatelEditora hodnota={kontext}>
      <div data-rz="dlazdice-a-volby">
        <p className="text-[13px] font-medium text-ink-2" data-rz="naposledy-zmenene">
          {/* „podoba N“ – tým istým slovom ako História zmien („Stavba – práca · podoba 2“, k21 B10, fáza C) */}
          {stav.zmenene ? `Naposledy zmenené ${formatujCas(stav.zmenene.kedy)}${stav.zmenene.kto ? ` · ${stav.zmenene.kto}` : ''}` : 'Zatiaľ bez zmien'} (podoba {stav.revizia}).{' '}
          {vetaPouzitiaPodoby(stav.pouziva)}{' '}
          Ceny sa upravujú v cenníku – tu sú na čítanie.
        </p>
        <RiadokStavu hlasenie={oznam} />

        <h2 className="sr-only">Kroky</h2>
        <div className="mt-5 grid gap-8" data-rz="kroky-definicie">
          {def.kroky.map((k, i) => (
            <KrokDefinicie
              key={k.id}
              krok={k}
              index={i}
              pocet={def.kroky.length}
              def={def}
              onPosun={(smer) => void posunKroku(k, smer)}
              onUpravKrok={() => setPanel({ druh: 'krok', ciel: { druh: 'existujuci', id: k.id } })}
              onDlazdica={(ciel) => setPanel({ druh: 'dlazdica', ciel })}
              onKarta={(dlazdica, volba) => setPanel({ druh: 'karta', dlazdica, volba, polozka: null })}
              onOznam={setOznam}
              cenyDlazdic={cenyDlazdic}
              nastavFokus={nastavFokus}
              setDefinicia={(d) => setStav((s) => ({ ...s, definicia: d }))}
              ine={zdrojeOverenia(stav)}
            />
          ))}
        </div>
        <Button variant="pridat" size="md" className="mt-4" aria-haspopup="dialog" onClick={() => setPanel({ druh: 'krok', ciel: { druh: 'novy' } })} data-rz="novy-krok">
          + Nový krok
        </Button>

        <div className="mt-10">
          <RychleStartyEditora onOtvor={(id) => setPanel({ druh: 'start', id })} />
        </div>
        <TextyDefinicie
          key={JSON.stringify(def.texty)}
          texty={def.texty}
          // „Inde“ iba pri veciach po miestnostiach (03, 04); 05 má veci iba podľa tvaru prepisu – miesto „Inde“ nemá
          sInde={vsetkyDlazdice(def).some((m) => m.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach') || def.texty.inde !== undefined}
          // k17 (J-N6-7): predvolená MJ vlastnej položky – definícia kola k17 alebo tá, ktorá ju už má
          jednotky={k17 || def.texty.mjVlastnej !== undefined ? stav.jednotky : null}
          uloz={(texty) => uloz({ ...def, texty })}
        />
        {(maVeci(def) || def.prepisPodlaPolozky !== undefined || k17) && (
          <PrepisPodlaPolozky
            key={`${String(def.prepisPodlaPolozky)}:${String(def.zlucitRiadky)}:${String(def.predajZCennika)}:${String(def.rozpocetPoSekciach)}:${String(def.udajeDoRiadku)}:${def.sucetMnozstva?.mj ?? ''}`}
            def={def}
            uloz={uloz}
          />
        )}
        {((k17 && dlazdiceNaKusy(def).length > 0) || def.zhodyPoctov !== undefined) && <ZhodyPoctovEditor key={JSON.stringify(def.zhodyPoctov ?? [])} def={def} />}
        {/* kolo k25 (R3, R7): cena z cenníka dodávateľa a potrebný výkon na m³ – nastavenia celého konfigurátora */}
        <CenaZCennikaDodavatela key={`cena:${String(def.cennikAkoNakup)}`} def={def} uloz={uloz} />
        <PotrebnyVykon key={`vykon:${JSON.stringify(def.vykonNaM3 ?? null)}:${veciSPasmamiVykonu(def).join('|')}`} def={def} uloz={uloz} />

        {panel?.druh === 'krok' && (
          <PanelKroku
            key={JSON.stringify(panel.ciel)}
            ciel={panel.ciel}
            onZavri={() => {
              setPanel(null)
              // panel otvorený odkazom („?krok=“) – po zatvorení sa adresa vráti bez neho (obnovenie ho neotvorí znova)
              if (adresa.has('krok')) {
                const u = new URL(window.location.href)
                u.searchParams.delete('krok')
                window.history.replaceState(null, '', u)
              }
            }}
          />
        )}
        {panel?.druh === 'dlazdica' && (
          <PanelDlazdice
            key={JSON.stringify(panel.ciel)}
            ciel={panel.ciel}
            onZavri={() => setPanel(null)}
            onUlozena={() => undefined}
          />
        )}
        {panel?.druh === 'start' && <PanelRychlehoStartu key={panel.id ?? 'novy'} id={panel.id} onZavri={() => setPanel(null)} />}
        {panel?.druh === 'karta' && (
          <PanelKarty
            key={`${panel.dlazdica}:${panel.volba ?? 'nova'}`}
            dlazdica={panel.dlazdica}
            volba={panel.volba}
            polozka={panel.polozka}
            onZavri={() => {
              setPanel(null)
              // odkaz z cenníka („?karta=“) – po zatvorení sa adresa vráti bez neho
              if (adresa.has('karta')) {
                const u = new URL(window.location.href)
                u.searchParams.delete('karta')
                window.history.replaceState(null, '', u)
              }
            }}
          />
        )}
      </div>
    </PoskytovatelEditora>
  )
}

function KrokDefinicie({
  krok,
  index,
  pocet,
  def,
  onPosun,
  onUpravKrok,
  onDlazdica,
  onKarta,
  onOznam,
  cenyDlazdic,
  nastavFokus,
  setDefinicia,
  ine,
}: {
  krok: Krok
  index: number
  pocet: number
  def: DefiniciaKonfiguratora
  onPosun: (smer: -1 | 1) => void
  onUpravKrok: () => void
  onDlazdica: (c: CielDlazdice) => void
  /** karta výrobku dlaždice s kartami (null = nová – „+ … z cenníka“) */
  onKarta: (dlazdica: Id, volba: Id | null) => void
  onOznam: (h: Hlasenie) => void
  cenyDlazdic: ReadonlyMap<string, CenaNahladu>
  nastavFokus: (selektor: string) => void
  setDefinicia: (d: DefiniciaKonfiguratora) => void
  /** ostatné konfigurátory (odporúčanie z iného konfigurátora – veta podmienky jeho názvami) */
  ine: readonly ZdrojDefinicieSpravy[]
}) {
  return (
    <BoxCasti
      nadpis={
        <>
          <span className="text-ink-2 num">{index + 1}.</span> {krok.nazov}
        </>
      }
      popis={
        <>
          {krok.otazka} · sekcia {krok.sekcia}
        </>
      }
      akcie={
        <span className="flex items-center gap-1">
          <TlacidlaRiadku nazov={`krok ${krok.nazov}`} prvy={index === 0} posledny={index === pocet - 1} onPosun={onPosun} />
          <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={onUpravKrok} data-rz="upravit-krok">
            <Icon name="ceruzka" size={14} />
            Upraviť krok<span className="sr-only"> {krok.nazov}</span>
          </Button>
        </span>
      }
      data-krok={krok.nazov}
      data-krok-id={krok.id}
    >
      <TeloBoxu>
        <MriezkaDlazdic dlazdice={krok.dlazdice} def={def} onDlazdica={onDlazdica} onOznam={onOznam} cenyDlazdic={cenyDlazdic} nastavFokus={nastavFokus} setDefinicia={setDefinicia} />
        {krok.dlazdice
          .filter((dl) => dl.kartyVolieb !== undefined)
          .map((dl) => (
            <KartyVyrobkov key={dl.id} dl={dl} onKarta={(volba) => onKarta(dl.id, volba)} />
          ))}
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Button variant="pridat" size="md" className="min-h-[78px] justify-start px-4" aria-haspopup="dialog" onClick={() => onDlazdica({ druh: 'nova', krokId: krok.id, kde: 'dlazdice' })} data-rz="nova-dlazdica">
            <Icon name="plus" size={18} />
            Nová dlaždica<span className="sr-only"> v kroku {krok.nazov}</span>
          </Button>
          {krok.vlastnaPraca && <KartaVlastnejPrace nazov={def.texty.vlastnaPraca} mnozstvo={!ratanieZPloch(def)} />}
        </div>

        {krok.detaily && (
          <section className="mt-6 border-t border-line-2 pt-4" aria-label={krok.detaily.nazov} data-rz="detaily">
            <h3 className={NADPIS_BLOKU}>{krok.detaily.nazov}</h3>
            <p className="mt-0.5 text-[13px] font-medium text-ink-2">Ukážu sa, keď {textPodmienkyStavu(def, krok.detaily.podmienka)}.</p>
            <div className="mt-3">
              <MriezkaDlazdic dlazdice={krok.detaily.dlazdice} def={def} onDlazdica={onDlazdica} onOznam={onOznam} cenyDlazdic={cenyDlazdic} nastavFokus={nastavFokus} setDefinicia={setDefinicia} />
            </div>
            <Button variant="pridat" size="sm" className="mt-3" aria-haspopup="dialog" onClick={() => onDlazdica({ druh: 'nova', krokId: krok.id, kde: 'detaily' })}>
              + Nová dlaždica v detailoch
            </Button>
          </section>
        )}

        {krok.odporucania.length > 0 && (
          <section className="mt-6 border-t border-line-2 pt-4" aria-label={`Odporúčania kroku ${krok.nazov}`} data-rz="odporucania">
            <h3 className={NADPIS_BLOKU}>Odporúčania</h3>
            <ul className="mt-2 grid gap-1.5">
              {krok.odporucania.map((o, i) => {
                const dl = def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === o.dlazdica)
                const ina = o.zKonfiguratora ? ine.find((x) => x.kod === o.zKonfiguratora?.modul) : undefined
                return (
                  <li key={i} className="text-sm font-medium text-ink-2" data-rz="odporucanie-kroku">
                    <span className="font-bold text-ink">{o.text}</span> → {dl?.nazov ?? '—'} · keď {textPodmienkyStavu(def, o.podmienka)}
                    {o.zKonfiguratora && ` · a v konfigurátore ${ina?.nazov ?? 'bez dlaždíc'} ${ina ? textPodmienkyStavu(ina.definicia, o.zKonfiguratora.podmienka) : ''}`.trimEnd()}
                    {o.aj && o.aj.length > 0 && ` · pridá aj ${o.aj.map((x) => def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === x.dlazdica)?.nazov ?? '—').join(', ')}`}
                    {o.tlacidlo && ` · tlačidlo „${o.tlacidlo}“`}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </TeloBoxu>
    </BoxCasti>
  )
}

/** Karty dlaždíc kroku (alebo detailov) s ⋯: upraviť, posunúť, skryť / zobraziť, odstrániť (uloží sa hneď, oznam s Vrátiť). */
function MriezkaDlazdic({
  dlazdice,
  def,
  onDlazdica,
  onOznam,
  cenyDlazdic,
  nastavFokus,
  setDefinicia,
}: {
  dlazdice: Dlazdica[]
  def: DefiniciaKonfiguratora
  onDlazdica: (c: CielDlazdice) => void
  onOznam: (h: Hlasenie) => void
  cenyDlazdic: ReadonlyMap<string, CenaNahladu>
  nastavFokus: (selektor: string) => void
  setDefinicia: (d: DefiniciaKonfiguratora) => void
}) {
  const { kod, uloz, data } = useEditor()
  if (dlazdice.length === 0) return <p className="text-sm font-medium text-ink-2">Krok zatiaľ nemá dlaždice.</p>
  return (
    <ul className="grid gap-3 md:grid-cols-2" aria-label="Dlaždice" data-modul={kod}>
      {dlazdice.map((dl, i) => (
        <li key={dl.id} className="relative" data-dlazdica-id={dl.id}>
          <KartaDlazdice dl={dl} cena={cenyDlazdic.get(dl.id) ?? { text: '', priklad: false, bezCeny: true }} onUprav={() => onDlazdica({ druh: 'existujuca', id: dl.id })} sPonukou />
          <span className="absolute inset-y-0 right-2 flex items-center">
            <PonukaAkcii
              nazov={`Ďalšie akcie – ${dl.nazov}`}
              polozky={[
                { text: 'Upraviť', onClick: () => onDlazdica({ druh: 'existujuca', id: dl.id }) },
                { text: 'Parametre a voľby', onClick: () => onDlazdica({ druh: 'existujuca', id: dl.id, cast: 'parametre' }) },
                { text: 'Posunúť vyššie', disabled: i === 0, onClick: () => void posun(dl, -1) },
                { text: 'Posunúť nižšie', disabled: i === dlazdice.length - 1, onClick: () => void posun(dl, 1) },
                { text: dl.skryta ? 'Zobraziť v zákazkách' : 'Skryť v nových zákazkách', onClick: () => void skry(dl), rz: 'skryt-dlazdicu' },
                { druh: 'oddelovac' },
                { text: 'Odstrániť', nebezpecna: true, onClick: () => void odstran(dl), rz: 'odstranit-dlazdicu' },
              ]}
            />
          </span>
        </li>
      ))}
    </ul>
  )

  async function posun(dl: Dlazdica, smer: -1 | 1) {
    const novy = posunDlazdicu(def, dl.id, smer)
    if (!novy) return
    nastavFokus(`[data-dlazdica-id="${dl.id}"] > button`)
    setDefinicia(novy)
    const v = await uloz(novy, { oznam: `Dlaždica „${dl.nazov}“ je ${smer < 0 ? 'vyššie' : 'nižšie'}.` })
    if (!v.ok) setDefinicia(def)
  }

  /**
   * Skrytá dlaždica sa v novej zákazke neponúka; zákazky, ktoré ju majú zapnutú, si ju nechajú (oznam s Vrátiť). Oznam
   * vymenuje rýchle štarty, ktoré ju prestanú (alebo znova začnú) pridávať (k21 A2); pri skrytí bez dovetku
   * „Existujúce zákazky si nechali …“ – veta to už povedala (k21 C10).
   */
  async function skry(dl: Dlazdica) {
    nastavFokus(`[data-dlazdica-id="${dl.id}"] > button`)
    const novy = prepniSkrytie(def, dl.id)
    const dopad = vetaDopaduNaStarty(dopadZmenyNaStarty(def, novy, dl.id, data))
    const text = dl.skryta ? `Dlaždica „${dl.nazov}“ sa znova ponúka v nových zákazkách.` : `Dlaždica „${dl.nazov}“ je skrytá – nové zákazky ju neponúknu, existujúce si ju nechajú.`
    await uloz(novy, { oznam: dopad ? `${text} ${dopad}` : text, vratit: def, bezDovetku: !dl.skryta })
  }

  async function odstran(dl: Dlazdica) {
    const odkazy = odkazyNa(def, dl.id)
    if (odkazy.length > 0) return onOznam({ druh: 'chyba', text: `Dlaždicu „${dl.nazov}“ ešte používa ${odkazy.join(', ')} – najprv ju odtiaľ odoberte.` })
    // k17: iný konfigurátor z nej ráta plochy, navrhuje alebo porovnáva počty
    const zInych = odkazyZInych(data.ine, def.modulKod, dl.id)
    if (zInych.length > 0) return onOznam({ druh: 'chyba', text: `Dlaždicu „${dl.nazov}“ používa iný konfigurátor: ${zInych.join(', ')} – najprv ju odoberte tam.` })
    await uloz(odstranDlazdicu(def, dl.id), { oznam: `Dlaždica „${dl.nazov}“ je odstránená.`, vratit: def })
  }
}

/**
 * Voľby definície o cenách a riadkoch zákazky (prepis podľa položky, zlučovanie, predaj z cenníka; 05 rozpočet po
 * sekciách a údaje výrobku do ponuky – chýbajúce = ako doteraz).
 */
type VolbyCien = { prepis: boolean; zlucit: boolean; predaj: boolean; poSekciach?: boolean; udaje?: boolean; /** k17: súčty aj v MJ („hod“); null = bez súčtu */ sucet?: string | null }

/**
 * Definícia s voľbami z formulára: nezapnutá voľba = pole preč (01 – 03 ostávajú bez nových polí). Zlučovanie riadkov
 * potrebuje prepis podľa položky – zapnutie zlučovania ho zapne, vypnutie prepisu vypne aj zlučovanie.
 */
export function definiciaSVolbamiCien(def: DefiniciaKonfiguratora, v: VolbyCien): DefiniciaKonfiguratora {
  const zlucit = v.zlucit && v.prepis
  const zaklad = bezPoli(def, 'prepisPodlaPolozky', 'zlucitRiadky', 'predajZCennika')
  const out: DefiniciaKonfiguratora = { ...zaklad, ...(v.prepis ? { prepisPodlaPolozky: true } : {}), ...(zlucit ? { zlucitRiadky: true } : {}), ...(v.predaj ? { predajZCennika: true } : {}) }
  // 05: rozpočet po sekciách a údaje výrobku do ponuky (nezapnuté = pole preč)
  const sekcie = v.poSekciach === undefined ? out : v.poSekciach ? { ...out, rozpocetPoSekciach: true } : bezPoli(out, 'rozpocetPoSekciach')
  const udaje = v.udaje === undefined ? sekcie : v.udaje ? { ...sekcie, udajeDoRiadku: true } : bezPoli(sekcie, 'udajeDoRiadku')
  // k17 (J-N6-5): súčty aj v MJ
  return v.sucet === undefined ? udaje : nastavSucetMnozstva(udaje, v.sucet)
}

/**
 * „Prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky“ (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.6,
 * §6 bod 8) – zaškrtnutie v boxe s pätkou; zmena platí pre nové zákazky. Pri definícii, ktorá zlučuje riadky alebo
 * predáva podľa cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 7 – 04), aj „Rovnaké položky v jednom riadku
 * rozpočtu“ a „Predaj podľa cenníka“; 03 ich nevidí.
 */
function PrepisPodlaPolozky({ def, uloz }: { def: DefiniciaKonfiguratora; uloz: (d: DefiniciaKonfiguratora) => Promise<VysledokUlozenia> }) {
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 11): rozpočet po sekciách a údaje výrobku – definícia s kartami alebo
  // s niektorou z volieb (01 – 04 ich nevidia)
  const podlahove = maKarty(def) || def.rozpocetPoSekciach !== undefined || def.udajeDoRiadku !== undefined
  // k17 (J-N6-5): „Súčty aj v …“ – definícia kola k17 alebo tá, ktorá súčet už má
  const k17 = maPoliaK17(def)
  const povodne: VolbyCien = {
    prepis: def.prepisPodlaPolozky === true,
    zlucit: def.zlucitRiadky === true,
    predaj: def.predajZCennika === true,
    ...(podlahove ? { poSekciach: def.rozpocetPoSekciach === true, udaje: def.udajeDoRiadku === true } : {}),
    ...(k17 ? { sucet: def.sucetMnozstva?.mj ?? null } : {}),
  }
  const [x, setX] = useState<VolbyCien>(povodne)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmenene = x.prepis !== povodne.prepis || x.zlucit !== povodne.zlucit || x.predaj !== povodne.predaj || x.poSekciach !== povodne.poSekciach || x.udaje !== povodne.udaje || x.sucet !== povodne.sucet
  // zlučovanie a predaj z cenníka podľa tvaru definície (04 – mriežka alebo voľba už je; k17), nie podľa kódu
  const rozsirene = def.zlucitRiadky !== undefined || def.predajZCennika !== undefined || def.kroky.some((k) => k.zobrazenie === 'mriezka') || k17
  const mj = mjDlazdic(def).filter((m) => m !== 'ks')
  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(definiciaSVolbamiCien(def, x))
    setHlasenie(v.ok ? { druh: 'ok', text: ['Uložené.', v.podoba].filter(Boolean).join(' ') } : { druh: 'chyba', text: v.sprava })
  }
  return (
    <BoxCasti
      nadpis={rozsirene ? 'Ceny a riadky v zákazke' : 'Prepísaná cena v zákazke'}
      popis={rozsirene ? 'Ako sa v zákazke ráta predaj, prepísaná cena a riadky rozpočtu.' : 'Keď rozpočtár v zákazke prepíše cenu riadku.'}
      className="mt-10"
      data-rz="prepis-podla-polozky"
    >
      <form noValidate onSubmit={odosli} aria-label={rozsirene ? 'Ceny a riadky v zákazke' : 'Prepísaná cena v zákazke'}>
        <TeloBoxu>
          <label className="flex min-h-11 items-start gap-3 py-2">
            <input type="checkbox" checked={x.prepis} onChange={(e) => setX({ ...x, prepis: e.currentTarget.checked, zlucit: e.currentTarget.checked && x.zlucit })} className="mt-0.5 shrink-0" data-rz="prepis-podla-polozky-zaskrtnutie" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">Prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky</span>
              <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                Napríklad rohový ventil za 6,00 € sa zmení naraz pri WC, umývadle aj dreze. Bez zaškrtnutia platí prepis iba pre jednu vec. Zmena platí pre nové zákazky – rozpracované ostávajú na svojej podobe.
                {rozsirene && x.zlucit && ' Rovnaké položky v jednom riadku to potrebujú – vypnutie vypne aj ich.'}
              </span>
            </span>
          </label>
          {rozsirene && (
            <>
              <label className="flex min-h-11 items-start gap-3 py-2">
                <input type="checkbox" checked={x.zlucit} onChange={(e) => setX({ ...x, zlucit: e.currentTarget.checked, prepis: e.currentTarget.checked || x.prepis })} className="mt-0.5 shrink-0" data-rz="zlucit-riadky-zaskrtnutie" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Rovnaké položky v jednom riadku rozpočtu</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                    Riadky s tou istou položkou cenníka sa v rozpočte a ponuke spoja – krabice zo zásuviek aj vypínačov sú jeden riadok. Zapnutie zapne aj „prepísaná cena platí pre položku“.
                  </span>
                </span>
              </label>
              <label className="flex min-h-11 items-start gap-3 py-2">
                <input type="checkbox" checked={x.predaj} onChange={(e) => setX({ ...x, predaj: e.currentTarget.checked })} className="mt-0.5 shrink-0" data-rz="predaj-z-cennika-zaskrtnutie" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Predaj podľa cenníka</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                    Položky, ktoré majú v cenníku vlastnú prirážku, si ju nechajú (napríklad zásuvky a vypínače 38 %); ostatné sa rátajú prirážkou konfigurátora. Vlastnú prirážku nastavíte pri položke v Položkách a cenách.
                  </span>
                </span>
              </label>
            </>
          )}
          {k17 && (
            <div className="py-2" data-rz="sucet-mnozstva">
              <label className="flex min-h-11 items-start gap-3">
                <input
                  type="checkbox"
                  checked={x.sucet !== null && x.sucet !== undefined}
                  onChange={(e) => setX({ ...x, sucet: e.currentTarget.checked ? (def.sucetMnozstva?.mj ?? mj[0] ?? 'hod') : null })}
                  className="mt-0.5 shrink-0"
                  data-rz="sucet-mnozstva-zaskrtnutie"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Súčty aj v jednotkách</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                    Hlavičky krokov, rozpočet naživo a spodná lišta ukážu aj súčet množstva – napríklad „52 hod · 1 820,00 €“ pri réžii. Rátajú sa dlaždice v tej jednotke.
                  </span>
                </span>
              </label>
              {x.sucet !== null && x.sucet !== undefined && (
                <VyberPola popis="Jednotka súčtu" value={x.sucet} onChange={(e) => setX({ ...x, sucet: e.currentTarget.value })} className="mt-2 sm:max-w-xs">
                  {[...new Set([x.sucet, ...mj])].map((z) => (
                    <option key={z} value={z}>
                      {mjL(z)}
                    </option>
                  ))}
                </VyberPola>
              )}
            </div>
          )}
          {podlahove && (
            <>
              <label className="flex min-h-11 items-start gap-3 py-2">
                <input type="checkbox" checked={x.poSekciach === true} onChange={(e) => setX({ ...x, poSekciach: e.currentTarget.checked })} className="mt-0.5 shrink-0" data-rz="po-sekciach-zaskrtnutie" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Rozpočet naživo po sekciách cenníka</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                    V zákazke vpravo jedna časť za každú sekciu cenníka (napríklad „Materiál“), nie za každý krok. Riadky sa nespájajú – podlaha s miestnosťami ostane vlastným riadkom.
                  </span>
                </span>
              </label>
              <label className="flex min-h-11 items-start gap-3 py-2">
                <input type="checkbox" checked={x.udaje === true} onChange={(e) => setX({ ...x, udaje: e.currentTarget.checked })} className="mt-0.5 shrink-0" data-rz="udaje-do-riadku-zaskrtnutie" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Údaje výrobku do ponuky</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-ink-2">
                    Výrobca, dekor, rozmer a kód z položky cenníka sa prenesú do riadku ponuky – klient uvidí „EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm“ ako pri ručnej položke. Údaje upravíte v cenníku pri položke.
                  </span>
                </span>
              </label>
            </>
          )}
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}

/**
 * Texty v názvoch riadkov („celý byt“, „vlastné množstvo“, „bez miestnosti“) a názov vlastnej dlaždice na konci kroku
 * („Vlastný materiál“; prázdne = „Vlastná práca“); pri veciach aj názov miesta bez miestnosti („Inde“) – formulár
 * v boxe s pätkou.
 */
function TextyDefinicie({ texty, sInde, jednotky, uloz }: { texty: TextyDefinicie; sInde: boolean; jednotky: DataDefinicieSpravy['jednotky'] | null; uloz: (t: TextyDefinicie) => Promise<VysledokUlozenia> }) {
  const [f, setF] = useState<TextyDefinicie>(texty)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmenene = JSON.stringify(f) !== JSON.stringify(texty)
  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    if ([f.vsetkyMiestnosti, f.vlastneMnozstvo, f.bezMiestnosti].some((x) => !x.trim())) return setHlasenie({ druh: 'chyba', text: 'Vyplňte všetky tri texty v názvoch riadkov.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const { vlastnaPraca, inde, mjVlastnej, ...zvysok } = f
    const v = await uloz(nastavMjVlastnej({ ...zvysok, ...(vlastnaPraca?.trim() ? { vlastnaPraca: vlastnaPraca.trim() } : {}), ...(inde?.trim() ? { inde: inde.trim() } : {}) }, mjVlastnej ?? null))
    setHlasenie(v.ok ? { druh: 'ok', text: 'Texty sú uložené.' } : { druh: 'chyba', text: v.sprava })
  }
  return (
    <BoxCasti nadpis="Texty v názvoch riadkov" popis="Čo sa pripíše za názov riadku namiesto zoznamu miestností a ako sa volá vlastná dlaždica na konci kroku." className="mt-10" data-rz="texty-definicie">
      <form noValidate onSubmit={odosli} aria-label="Texty v názvoch riadkov">
        <TeloBoxu className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Pole popis="Všetky miestnosti" value={f.vsetkyMiestnosti} maxLength={60} onChange={(e) => setF({ ...f, vsetkyMiestnosti: e.currentTarget.value })} napoveda="„Maľovanie – celý byt“" />
          <Pole popis="Vlastné množstvo" value={f.vlastneMnozstvo} maxLength={60} onChange={(e) => setF({ ...f, vlastneMnozstvo: e.currentTarget.value })} napoveda="keď rozpočtár zadá číslo" />
          <Pole popis="Bez miestnosti" value={f.bezMiestnosti} maxLength={60} onChange={(e) => setF({ ...f, bezMiestnosti: e.currentTarget.value })} napoveda="keď nie je vybraná žiadna" />
          <Pole
            popis="Názov vlastnej dlaždice"
            value={f.vlastnaPraca ?? ''}
            maxLength={60}
            placeholder="Vlastná práca"
            onChange={(e) => setF({ ...f, vlastnaPraca: e.currentTarget.value })}
            napoveda="na konci kroku – napríklad Vlastný materiál"
            data-rz="nazov-vlastnej"
          />
          {sInde && (
            <Pole
              popis="Názov miesta bez miestnosti"
              value={f.inde ?? ''}
              maxLength={30}
              placeholder="Inde"
              onChange={(e) => setF({ ...f, inde: e.currentTarget.value })}
              napoveda="kus veci bez miestnosti – čip aj názov riadku („WC, Inde 2×“)"
              data-rz="nazov-inde"
            />
          )}
          {jednotky && (
            <VyberPola
              popis="Jednotka vlastnej položky"
              value={f.mjVlastnej ?? ''}
              onChange={(e) => setF(nastavMjVlastnej(f, e.currentTarget.value || null))}
              napoveda="predvolená vo formulári vlastnej dlaždice – napríklad hod pri réžii"
              data-rz="mj-vlastnej"
            >
              <option value="">ks (predvolene)</option>
              {jednotky
                .filter((j) => (j.aktivna && j.znacka !== 'ks') || j.znacka === f.mjVlastnej)
                .map((j) => (
                  <option key={j.znacka} value={j.znacka}>
                    {mjL(j.znacka)}
                  </option>
                ))}
            </VyberPola>
          )}
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť texty" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}
