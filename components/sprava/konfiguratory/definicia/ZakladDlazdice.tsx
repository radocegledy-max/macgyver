'use client'

import { useId } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import { mjL } from '@/lib/kalkulacia/format'
import type { ClenPlochy, DefiniciaKonfiguratora, Dlazdica, Id, VelicinaMiestnosti, VyberMiestnosti, ZdrojMnozstva } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavOdvodene, nastavOkrem } from '@/lib/sprava/definicia/formular'
import { dlazdiceSMiestnostami, maPoliaK17, naPlochyPrace, nastavAj, nastavOkremNavrhu, nastavSlovaNavrhu, pracaPloch, zdrojePloch, type ZdrojPloch } from '@/lib/sprava/definicia/k17'
import { jeBezVeliciny, novyClen, rovnakeVeliciny, vetaRovnakejVeliciny } from '@/lib/sprava/definicia/veliciny'
import { NAVRHY_MNOZSTVA, textInde, VELICINY, VELICINY_ODVODENE, VYBERY_MIESTNOSTI, ZDROJE_MNOZSTVA } from '@/lib/sprava/definicia/texty'
import { bezPoli, bezSkupiny, idZNazvu, jeVec, maKarty, maVeci, naKusyPoMiestnostiach, naSkupinu, nastavBezHlavnehoRiadku, nastavKarty, parametreKariet, posunVZozname, premenujDlazdicu, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { pracaSkupiny, pracePreMaterial, type ZdrojDefinicieSpravy, type ZdrojSkupiny } from '@/lib/sprava/definicia/zdroje'
import { CHYBA_NAZVU_DLAZDICE, CHYBA_VELICINY } from '@/lib/sprava/definicia/chyby'
import { CenaEditor } from './CenaEditor'
import { useEditor } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { PodmienkaPraceEditor } from './PodmienkaPrace'
import { Blok, ikonyNaVyber, PoleCisla, PoleFraz, PoleZnaciek, RadaOkrem, RadaZnaciek, RIADOK_PANELA, TlacidlaRiadku, VyberIkony, Zaskrtni } from './prvky'
import { VazbaNaZakazkuEditor } from './VazbaNaZakazku'
import { KamIdePrvyKus, TvaryVeci, ZnackyDlazdice } from './Veci'

/** Známe značky miestností: zo šablóny a z definície (výbery miestností, návrhy). */
export function zname(def: DefiniciaKonfiguratora, sablona: readonly { znacky: readonly string[] }[]): string[] {
  const out = new Set<string>(sablona.flatMap((s) => s.znacky))
  const vyber = (v: VyberMiestnosti | null) => {
    if (!v) return
    if (v.druh === 'soZnackou' || v.druh === 'bezZnaciek') v.znacky.forEach((z) => out.add(z))
    if (v.druh === 'prvaSoZnackou') out.add(v.znacka)
  }
  for (const { dlazdica } of vsetkyDlazdice(def)) {
    if (dlazdica.mnozstvo.druh === 'miestnosti') vyber(dlazdica.mnozstvo.predvoleneMiestnosti)
    // nevybraná značka miesta prvého kusu (k24 b-B2) nie je značka
    if (dlazdica.mnozstvo.druh === 'kusyVMiestnostiach') for (const k of dlazdica.mnozstvo.predvolene) if ('znacka' in k && k.znacka !== '') out.add(k.znacka)
    if (dlazdica.navrhMnozstva?.znacka) out.add(dlazdica.navrhMnozstva.znacka)
  }
  for (const r of def.rychleStarty) r.vyskyty.forEach((v) => vyber(v.miestnosti))
  for (const k of def.kroky) for (const o of k.odporucania) if (o.vyskyt) vyber(o.vyskyt.miestnosti)
  return [...out].sort()
}

/** Predvolené polia zdroja množstva pri zmene druhu. */
function novyZdroj(druh: ZdrojMnozstva['druh'], dl: Dlazdica, def: DefiniciaKonfiguratora): ZdrojMnozstva {
  switch (druh) {
    case 'kusy':
      return { druh, predvolene: '1' }
    case 'vypinac':
      return { druh }
    case 'rozmer':
      return { druh, dlzka: '4' }
    case 'rucne':
      return { druh, predvolene: '1' }
    case 'miestnosti':
      return { druh, cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null }
    case 'odvodene': {
      const zdroj = vsetkyDlazdice(def).find((m) => m.dlazdica.id !== dl.id && m.dlazdica.mnozstvo.druh === 'miestnosti')
      return { druh, velicina: 'obvod', zDlazdice: zdroj?.dlazdica.id ?? '' }
    }
    case 'zPrace':
      // naSkupinu ho nahradí prvou prácou zdroja (ZakladDlazdice)
      return { druh, modul: '', dlazdica: dl.id, ak: null }
    case 'kusyVMiestnostiach':
      // ZakladDlazdice prepína cez naKusyPoMiestnostiach (bez hlavného riadku); prvý kus do ktorejkoľvek miestnosti
      return { druh, predvolene: [{ kazda: true }] }
    case 'plochyPrace':
      // plochy práce iného konfigurátora (kolo k17, J-N1-1) – modul a prácu doplní formulár Správy
      return { druh, modul: '', dlazdica: '', ak: null }
  }
}

/** Napoveda návrhu pri veci – čo klik na čip v zákazke spraví. */
function textNavrhuVeci(v: NonNullable<Dlazdica['navrhMnozstva']>['velicina']): string {
  switch (v) {
    case 'miestnostiSOknom':
      return 'Klik dá jeden kus do každej miestnosti s oknom.'
    case 'okna':
      return 'Klik dá do každej miestnosti toľko kusov, koľko má okien.'
    case 'dvere':
      return 'Klik dá do každej miestnosti toľko kusov, koľko má dverí.'
    case 'miestnostiSoZnackou':
      return 'Klik dá jeden kus do každej miestnosti so značkou (bez značky do každej miestnosti).'
    case 'miestnostiSDverami':
      return 'Klik dá jeden kus do každej miestnosti s dverami (so značkou iba do takých).'
  }
}

/** Prvá práca prvého zdroja (predvolená pri prepnutí na „Materiál k práci“). */
function prvaPraca(zdroje: readonly ZdrojDefinicieSpravy[]): { kod: string; dlazdica: Dlazdica } | null {
  for (const z of zdroje) {
    const prva = pracePreMaterial(z.definicia)[0]
    if (prva) return { kod: z.kod, dlazdica: prva.dlazdica }
  }
  return null
}

/**
 * Základ materiálu k práci: výber práce zdroja po krokoch („Murovanie a omietky › Nové priečky“) a „Iba pri“ –
 * podmienka nad voľbami a súčasťami tej práce. Názov, ikona a jednotka sa pri zmene práce doplnia (ak ich Admin nezmenil).
 */
function PracaSkupiny({ dl, m, zmen }: { dl: Dlazdica; m: ZdrojSkupiny; zmen: (dl: Dlazdica) => void }) {
  const { data } = useEditor()
  const zdroje = data.zdroje
  const praca = pracaSkupiny(zdroje, m)
  const hodnota = `${m.modul}:${m.dlazdica}`
  return (
    <>
      <VyberPola
        popis="Práca"
        value={hodnota}
        napoveda="Materiál sa v zákazke ponúkne, keď je táto práca vybraná; jej množstvo (m², bm, ks) sa vezme odtiaľ."
        onChange={(e) => {
          const [kod, id] = e.currentTarget.value.split(':') as [string, string]
          const nova = pracaSkupiny(zdroje, { modul: kod, dlazdica: id })
          if (nova) zmen(naSkupinu(dl, kod, nova.dlazdica, praca?.dlazdica ?? null))
        }}
        data-rz="praca-skupiny"
      >
        {!praca && <option value={hodnota}>práca, ktorá už nie je</option>}
        {zdroje.map((z) =>
          z.definicia.kroky.map((k) => {
            // veci bez hlavného riadku (WC, radiátor) nemajú množstvo práce, z ktorého by sa materiál rátal – neponúkajú sa
            const prace = pracePreMaterial(z.definicia).filter((x) => x.krok.id === k.id)
            if (prace.length === 0) return null
            return (
              <optgroup key={`${z.kod}:${k.id}`} label={zdroje.length > 1 ? `${z.nazov} › ${k.nazov}` : k.nazov}>
                {prace.map(({ dlazdica: d }) => (
                  <option key={d.id} value={`${z.kod}:${d.id}`}>
                    {d.nazov}
                  </option>
                ))}
              </optgroup>
            )
          }),
        )}
      </VyberPola>
      {praca && (
        <p className="text-[13px] font-medium text-ink-2" data-rz="kde-je-praca">
          {praca.zdroj.nazov} › {praca.krok.nazov} › {praca.dlazdica.nazov} · množstvo v {mjL(praca.dlazdica.mj)}
        </p>
      )}
      <PodmienkaPraceEditor
        popis="Iba pri"
        hodnota={m.ak}
        onZmen={(ak) => zmen({ ...dl, mnozstvo: { ...m, ak } })}
        praca={praca?.dlazdica ?? null}
        napoveda="Napríklad iba farebná maľba – biela môže mať vlastný materiál."
        rz="iba-pri"
      />
    </>
  )
}

/**
 * Základ dlaždice z plôch práce iného konfigurátora (kolo k17, J-N1-1): výber práce po konfigurátoroch a krokoch
 * („Stavba – práca › Obklady a dlažby › Pokládka dlažby“) a „Iba plochy, kde …“ – podmienka nad voľbami tej práce
 * (napríklad iba keramická dlažba). Rozpočtár potom pri výrobku ťuká plochy tej práce.
 */
function PlochyPraceEditor({ dl, m, zmen, zdroje }: { dl: Dlazdica; m: Extract<ZdrojMnozstva, { druh: 'plochyPrace' }>; zmen: (dl: Dlazdica) => void; zdroje: readonly ZdrojPloch[] }) {
  const { data } = useEditor()
  const praca = pracaPloch(data.ine, m)
  const hodnota = `${m.modul}:${m.dlazdica}`
  return (
    <>
      <VyberPola
        popis="Plochy práce"
        value={hodnota}
        napoveda="Výrobok sa ráta na plochy tejto práce v zákazke – rozpočtár ťukne, ktoré plochy dostane (m² sa vezmú odtiaľ)."
        onChange={(e) => {
          const [kod, id] = e.currentTarget.value.split(':') as [string, string]
          const nova = pracaPloch(data.ine, { modul: kod, dlazdica: id })
          if (nova) zmen(naPlochyPrace(dl, kod, nova.dlazdica))
        }}
        data-rz="plochy-prace"
      >
        {!praca && <option value={hodnota}>práca, ktorá už nie je</option>}
        {zdroje.map((z) =>
          z.zdroj.definicia.kroky.map((k) => {
            const prace = z.prace.filter((x) => x.krok.id === k.id)
            if (prace.length === 0) return null
            return (
              <optgroup key={`${z.zdroj.kod}:${k.id}`} label={`${z.zdroj.nazov} › ${k.nazov}`}>
                {prace.map(({ dlazdica: d }) => (
                  <option key={d.id} value={`${z.zdroj.kod}:${d.id}`}>
                    {d.nazov}
                  </option>
                ))}
              </optgroup>
            )
          }),
        )}
      </VyberPola>
      {praca && (
        <p className="text-[13px] font-medium text-ink-2" data-rz="kde-je-praca">
          {praca.zdroj.nazov} › {praca.krok.nazov} › {praca.dlazdica.nazov} · plochy v {mjL(praca.dlazdica.mj)}
        </p>
      )}
      <PodmienkaPraceEditor
        popis="Iba plochy, kde"
        hodnota={m.ak}
        onZmen={(ak) => zmen({ ...dl, mnozstvo: { ...m, ak } })}
        praca={praca?.dlazdica ?? null}
        vzdy="Všetky plochy práce"
        napoveda="Napríklad iba keramická dlažba – mozaiku môže rátať iný výrobok."
        rz="iba-plochy"
      />
    </>
  )
}

/**
 * Výber miestností (predvolené miestnosti dlaždice, výskyt rýchleho štartu). `sOkrem` = pri „so značkou“ aj „okrem
 * miestností so značkou“ (05 – izby bez kúpeľne a kuchyne); ukáže sa aj vtedy, keď ho výber už má.
 */
export function VyberMiestnostiEditor({ popis, hodnota, onZmen, navrhy, sPrvou = false, sOkrem = false }: { popis: string; hodnota: VyberMiestnosti; onZmen: (v: VyberMiestnosti) => void; navrhy: readonly string[]; sPrvou?: boolean; sOkrem?: boolean }) {
  const druhy = VYBERY_MIESTNOSTI.filter((v) => sPrvou || v.druh !== 'prvaSoZnackou')
  return (
    <div className="grid gap-2">
      <VyberPola
        popis={popis}
        value={hodnota.druh}
        onChange={(e) => {
          const druh = e.currentTarget.value as VyberMiestnosti['druh']
          const znacky = 'znacky' in hodnota ? hodnota.znacky : 'znacka' in hodnota ? [hodnota.znacka] : [navrhy[0] ?? 'izba']
          if (druh === 'vsetky' || druh === 'ziadne') onZmen({ druh })
          else if (druh === 'prvaSoZnackou') onZmen({ druh, znacka: znacky[0] ?? 'izba' })
          else onZmen({ druh, znacky })
        }}
      >
        {druhy.map((v) => (
          <option key={v.druh} value={v.druh}>
            {v.nazov}
          </option>
        ))}
      </VyberPola>
      {(hodnota.druh === 'soZnackou' || hodnota.druh === 'bezZnaciek') && (
        <PoleZnaciek
          popis={hodnota.druh === 'soZnackou' ? 'Aspoň jedna z týchto značiek' : 'Bez týchto značiek'}
          znacky={hodnota.znacky}
          navrhy={navrhy}
          onZmen={(znacky) => onZmen({ ...hodnota, znacky: znacky.length ? znacky : hodnota.znacky })}
          napoveda={<RadaZnaciek navrhy={navrhy} priklady={['mokra', 'izba', 'kuchyna']} />}
        />
      )}
      {hodnota.druh === 'soZnackou' && (sOkrem || hodnota.okrem !== undefined) && (
        <PoleZnaciek
          popis="Okrem miestností so značkou"
          znacky={hodnota.okrem ?? []}
          navrhy={navrhy}
          onZmen={(z) => onZmen(nastavOkrem(hodnota, z))}
          napoveda={<RadaOkrem />}
          rz="okrem"
        />
      )}
      {hodnota.druh === 'prvaSoZnackou' && (
        <PoleZnaciek popis="Značka" znacky={[hodnota.znacka]} navrhy={navrhy} onZmen={(z) => onZmen({ druh: 'prvaSoZnackou', znacka: z[z.length - 1] ?? hodnota.znacka })} />
      )}
    </div>
  )
}

export type ZakladDlazdiceProps = {
  dl: Dlazdica
  zmen: (dl: Dlazdica) => void
  /** definícia s touto dlaždicou (výbery krokov a dlaždíc) */
  def: DefiniciaKonfiguratora
  krokId: Id
  onKrok: (krokId: Id) => void
}

/** Panel dlaždice → Základ: názov, ikona, MJ, krok, sekcia, množstvo (6 druhov), cena hlavného riadku, viac výskytov. */
export function ZakladDlazdice({ dl, zmen, def, krokId, onKrok }: ZakladDlazdiceProps) {
  const id = useId()
  const { data } = useEditor()
  const krok = def.kroky.find((k) => k.id === krokId)
  const navrhy = zname(def, data.sablonaMiestnosti)
  const m = dl.mnozstvo
  // odvodené z miestností inej dlaždice – aj z plôch práce (k17, J-N1-3)
  const sMiestnostami = dlazdiceSMiestnostami(def, dl.id).map((dlazdica) => ({ dlazdica }))
  const sekcie = dl.sekcia === null || data.sekcie.includes(dl.sekcia) ? data.sekcie : [dl.sekcia, ...data.sekcie]
  const skupiny = [...new Set(vsetkyDlazdice(def).map((x) => x.dlazdica.skupinaMiestnosti).filter((x): x is string => x !== null))]
  const parametreVeliciny = (v: VelicinaMiestnosti) => dl.parametre.filter((p) => (v === 'obkladStien' ? p.typ === 'vyska' : v === 'jednaStena' ? p.typ === 'cislo' : false))
  const zmenClen = (i: number, c: ClenPlochy) => m.druh === 'miestnosti' && zmen({ ...dl, mnozstvo: { ...m, cleny: m.cleny.map((x, j) => (j === i ? c : x)) } })
  const rovnake = m.druh === 'miestnosti' ? rovnakeVeliciny(m.cleny) : new Map<number, number>()
  const nova = { nazov: dl.nazov, mj: dl.mj, sekcia: dl.sekcia ?? krok?.sekcia ?? '' }
  const skupina = m.druh === 'zPrace'
  const ponukaZPrace = data.zdroje.length > 0 && prvaPraca(data.zdroje) !== null
  // polia vecí (bez hlavného riadku, značky) – iba pri definícii alebo dlaždici tvaru vecí (01 a 02 ich nevidia)
  const veci = !skupina && (maVeci(def) || jeVec(dl))
  const bezHlavneho = dl.bezHlavnehoRiadku === true
  const kusyVMiestnostiach = m.druh === 'kusyVMiestnostiach'
  // vec v kroku s mriežkou (stĺpec): „Ako sa to volá“ a odkaz na zvyčajné počty kroku – 03 ich nevidí
  const vMriezke = kusyVMiestnostiach && krok?.zobrazenie === 'mriezka'
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2): polia podláh podľa tvaru definície (karty) alebo dlaždice, ktorá ich má
  const podlahova = maKarty(def)
  // k17 (docs/KOLO-K17.md U1 – U22): nové polia podľa tvaru definície – 01 – 05 ich nevidia, kým ich samy nemajú
  const k17 = maPoliaK17(def)
  const odvodeneRozsirene = m.druh === 'odvodene' && (podlahova || k17 || m.velicina !== 'obvod' || m.menej !== undefined || m.popis !== undefined || m.popisJedna !== undefined)
  const cenoveKarty = parametreKariet(dl)
  // karty: dlaždica z miestností v definícii s kartami (05), v definícii k17 aj vec a plochy práce (karty veci – U10)
  const sKartami = !skupina && (dl.kartyVolieb !== undefined || (cenoveKarty.length > 0 && ((podlahova && m.druh === 'miestnosti') || (k17 && (m.druh === 'miestnosti' || m.druh === 'kusyVMiestnostiach' || m.druh === 'plochyPrace')))))
  const plochy = zdrojePloch(data.ine, def.modulKod)
  // „Plochy z iného konfigurátora“ – v definícii kola k17 (prepnutie zapne karty) a keď je z čoho brať
  const ponukaPloch = plochy.length > 0 && k17

  return (
    <div data-rz="zaklad-dlazdice">
      <Blok nadpis="Dlaždica">
        <div className="grid gap-3">
          {/* k22 A4: prvý text názvu riadku ide za názvom, kým ho Admin sám nezmenil; k24 b-C1: povinný, bez predvoľby */}
          <Pole
            popis="Názov"
            value={dl.nazov}
            maxLength={120}
            onChange={(e) => zmen(premenujDlazdicu(dl, e.currentTarget.value))}
            chyba={dl.nazov.trim() === '' ? CHYBA_NAZVU_DLAZDICE : undefined}
            data-autofocus=""
            data-rz="nazov-dlazdice"
          />
          <VyberIkony ikona={dl.ikona} ikony={ikonyNaVyber(vsetkyDlazdice(def).map((x) => x.dlazdica.ikona))} onZmen={(ikona) => zmen({ ...dl, ikona })} />
          <div className="grid gap-3 sm:grid-cols-2">
            {!skupina && (
              <VyberPola popis="Jednotka" value={dl.mj} onChange={(e) => zmen({ ...dl, mj: e.currentTarget.value })}>
                {data.jednotky
                  .filter((j) => j.aktivna || j.znacka === dl.mj)
                  .map((j) => (
                    <option key={j.znacka} value={j.znacka}>
                      {mjL(j.znacka)}
                    </option>
                  ))}
              </VyberPola>
            )}
            <VyberPola popis="Krok" value={krokId} onChange={(e) => onKrok(e.currentTarget.value)}>
              {def.kroky.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nazov}
                </option>
              ))}
            </VyberPola>
          </div>
          <VyberPola popis="Sekcia v rozpočte" value={dl.sekcia ?? ''} onChange={(e) => zmen({ ...dl, sekcia: e.currentTarget.value || null })}>
            <option value="">Ako krok ({krok?.sekcia ?? '—'})</option>
            {sekcie.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </VyberPola>
          {!skupina && !bezHlavneho && (
            <Pole popis="Hlavný riadok medzi súčasťami" value={dl.nazovHlavnej} maxLength={120} onChange={(e) => zmen({ ...dl, nazovHlavnej: e.currentTarget.value })} napoveda="Napríklad „Pokládka“ – riadok nad prepínačmi súčastí v zákazke." />
          )}
          {veci && <ZnackyDlazdice dl={dl} def={def} onZmen={(znacky) => zmen(znacky.length > 0 ? { ...dl, znacky } : bezPoli(dl, 'znacky'))} />}
          {(vMriezke || dl.tvary !== undefined) && <TvaryVeci dl={dl} onZmen={zmen} />}
          {vMriezke && (
            <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="zvycajne-veci">
              {dl.zvycajne
                ? `Zvyčajné počty (koľko ${dl.tvary?.[2] ?? 'kusov'} býva v kuchyni, kúpeľni …) sa nastavujú v kroku ${krok?.nazov ?? ''} – „Upraviť krok“ › Zvyčajné počty.`
                : `Vec sa zvyčajnými počtami nevypĺňa – zapnete ich v kroku ${krok?.nazov ?? ''} („Upraviť krok“ › Zvyčajné počty).`}
            </p>
          )}
          {(k17 || dl.frazy !== undefined) && (
            <PoleFraz
              popis="Ďalšie mená pre agenta (nepovinné)"
              hodnota={dl.frazy ?? []}
              onZmen={(f) => zmen(f.length > 0 ? { ...dl, frazy: f } : bezPoli(dl, 'frazy'))}
              pocet={20}
              placeholder="napr. gauč, pohovka"
              napoveda="Ako ju rozpočtár povie agentovi inak než názvom – „pridaj gauč do obývačky“. Oddeľte čiarkou; agent porovnáva bez diakritiky."
              rz="frazy-dlazdice"
            />
          )}
        </div>
      </Blok>

      <Blok
        nadpis={skupina ? 'Materiál k práci' : 'Množstvo'}
        popis={skupina ? 'Z ktorej práce sa materiál ráta. Riadky materiálu (lepidlo, penetrácia …) sú v záložke Riadky materiálu.' : 'Odkiaľ sa vezme množstvo hlavného riadku.'}
        rz="mnozstvo-dlazdice"
      >
        <div className="grid gap-3">
          <VyberPola
            popis="Zdroj množstva"
            value={m.druh}
            napoveda={ZDROJE_MNOZSTVA.find((z) => z.druh === m.druh)?.popis}
            onChange={(e) => {
              const druh = e.currentTarget.value as ZdrojMnozstva['druh']
              if (druh === 'zPrace') {
                const prva = prvaPraca(data.zdroje)
                if (prva) zmen(naSkupinu(dl, prva.kod, prva.dlazdica, null))
                return
              }
              const zaklad = m.druh === 'zPrace' ? bezSkupiny(dl) : dl
              if (druh === 'plochyPrace') {
                const z = plochy[0]
                const praca = z?.prace[0]
                if (z && praca) zmen(naPlochyPrace(zaklad, z.zdroj.kod, praca.dlazdica))
                return
              }
              if (druh === 'kusyVMiestnostiach') return zmen(naKusyPoMiestnostiach(zaklad))
              const mnozstvo = novyZdroj(druh, zaklad, def)
              // návrh množstva sa uplatní iba pri kusoch (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.4 bod 2) – pri inom zdroji preč
              const bezNavrhu = druh !== 'kusy' && zaklad.navrhMnozstva !== null ? { navrhMnozstva: null } : {}
              zmen({ ...zaklad, mnozstvo, ...(druh !== 'miestnosti' ? { odpocty: [], skupinaMiestnosti: null } : {}), ...bezNavrhu })
            }}
          >
            {ZDROJE_MNOZSTVA.filter(
              (z) =>
                (z.druh !== 'odvodene' || sMiestnostami.length > 0 || m.druh === 'odvodene') &&
                (z.druh !== 'zPrace' || ponukaZPrace || m.druh === 'zPrace') &&
                (z.druh !== 'plochyPrace' || ponukaPloch || m.druh === 'plochyPrace'),
            ).map((z) => (
              <option key={z.druh} value={z.druh}>
                {z.nazov}
              </option>
            ))}
          </VyberPola>
          {(m.druh === 'kusy' || m.druh === 'rucne') && <PoleCisla popis="Predvolené množstvo" hodnota={m.predvolene} onZmen={(x) => x !== null && zmen({ ...dl, mnozstvo: { ...m, predvolene: x } })} jednotka={mjL(dl.mj)} className="max-w-48" />}
          {m.druh === 'rozmer' && <PoleCisla popis="Predvolená dĺžka" hodnota={m.dlzka} onZmen={(x) => x !== null && zmen({ ...dl, mnozstvo: { ...m, dlzka: x } })} jednotka="m" napoveda="Výška je najčastejšia výška miestností zákazky." className="max-w-48" />}
          {kusyVMiestnostiach && <KamIdePrvyKus predvolene={m.predvolene} onZmen={(predvolene) => zmen({ ...dl, mnozstvo: { ...m, predvolene } })} znacky={navrhy} sablona={data.sablonaMiestnosti} inde={textInde(def.texty)} sOkrem={k17} />}
          {(m.druh === 'kusy' || kusyVMiestnostiach) && (
            <div data-rz="navrh-mnozstva">
              <Zaskrtni
                popis="Ponúknuť návrh množstva"
                napoveda={
                  kusyVMiestnostiach
                    ? 'Čip „Do každej miestnosti s oknom · 4“ v zákazke – klik pridá kusy do každej miestnosti podľa návrhu.'
                    : 'Čip „podľa okien: 4“ pri počítadle – počet okien, dverí alebo miestností zákazky.'
                }
                checked={dl.navrhMnozstva !== null}
                onZmen={(x) =>
                  zmen({
                    ...dl,
                    navrhMnozstva: x ? (kusyVMiestnostiach ? { text: 'Do každej miestnosti s oknom', velicina: 'miestnostiSOknom', znacka: null } : { text: 'podľa okien', velicina: 'okna', znacka: null }) : null,
                  })
                }
              />
              {dl.navrhMnozstva && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <VyberPola
                    popis="Návrh podľa"
                    value={dl.navrhMnozstva.velicina}
                    onChange={(e) => dl.navrhMnozstva && zmen({ ...dl, navrhMnozstva: { ...dl.navrhMnozstva, velicina: e.currentTarget.value as 'okna' } })}
                    napoveda={kusyVMiestnostiach ? textNavrhuVeci(dl.navrhMnozstva.velicina) : undefined}
                  >
                    {/* „Miestnosti s dverami“ (k17, J-N3-1) dáva kus do miestnosti – iba pri veciach po miestnostiach */}
                    {NAVRHY_MNOZSTVA.filter((n) => n.velicina !== 'miestnostiSDverami' || kusyVMiestnostiach || dl.navrhMnozstva?.velicina === n.velicina).map((n) => (
                      <option key={n.velicina} value={n.velicina}>
                        {n.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  <Pole popis="Text čipu" value={dl.navrhMnozstva.text} maxLength={60} onChange={(e) => dl.navrhMnozstva && zmen({ ...dl, navrhMnozstva: { ...dl.navrhMnozstva, text: e.currentTarget.value } })} />
                  {(dl.navrhMnozstva.velicina === 'miestnostiSoZnackou' || dl.navrhMnozstva.velicina === 'miestnostiSDverami') && (
                    <PoleZnaciek
                      popis={dl.navrhMnozstva.velicina === 'miestnostiSDverami' ? 'Iba miestnosti so značkou (nepovinné)' : 'Iba miestnosti so značkou'}
                      znacky={dl.navrhMnozstva.znacka ? [dl.navrhMnozstva.znacka] : []}
                      navrhy={navrhy}
                      onZmen={(z) => {
                        const n = dl.navrhMnozstva
                        if (!n) return
                        const znacka = z[z.length - 1] ?? null
                        zmen({ ...dl, navrhMnozstva: znacka === null ? bezPoli({ ...n, znacka }, 'okrem') : nastavOkremNavrhu({ ...n, znacka }, n.okrem ?? []) })
                      }}
                    />
                  )}
                  {(k17 || dl.navrhMnozstva.okrem !== undefined) && dl.navrhMnozstva.znacka !== null && (
                    <PoleZnaciek
                      popis="Okrem miestností so značkou"
                      znacky={dl.navrhMnozstva.okrem ?? []}
                      navrhy={navrhy}
                      onZmen={(z) => dl.navrhMnozstva && zmen({ ...dl, navrhMnozstva: nastavOkremNavrhu(dl.navrhMnozstva, z) })}
                      napoveda={<RadaOkrem uvod="Napríklad do každej izby okrem kúpeľne a kuchyne" />}
                      rz="okrem-navrhu"
                    />
                  )}
                  {(k17 || dl.navrhMnozstva.slova !== undefined) && (
                    <div className="sm:col-span-2">
                      <PoleFraz
                        popis="Slová pre agenta (nepovinné)"
                        hodnota={dl.navrhMnozstva.slova ?? []}
                        onZmen={(f) => dl.navrhMnozstva && zmen({ ...dl, navrhMnozstva: nastavSlovaNavrhu(dl.navrhMnozstva, f) })}
                        max={80}
                        placeholder="napr. do kazdej izby, ku kazdemu oknu"
                        napoveda="Koncovky príkazu – „pridaj klimatizáciu do každej izby“ spraví to isté ako klik na čip. Oddeľte čiarkou."
                        rz="slova-navrhu"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {m.druh === 'zPrace' && <PracaSkupiny dl={dl} m={m} zmen={zmen} />}
          {m.druh === 'plochyPrace' && <PlochyPraceEditor dl={dl} m={m} zmen={zmen} zdroje={plochy} />}
          {m.druh === 'odvodene' && !odvodeneRozsirene && (
            <VyberPola popis="Obvod miestností s dlaždicou" value={m.zDlazdice} onChange={(e) => zmen({ ...dl, mnozstvo: { ...m, zDlazdice: e.currentTarget.value } })}>
              {sMiestnostami.map((x) => (
                <option key={x.dlazdica.id} value={x.dlazdica.id}>
                  {x.dlazdica.nazov}
                </option>
              ))}
            </VyberPola>
          )}
          {m.druh === 'odvodene' && odvodeneRozsirene && (
            // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 5): obvod / obvod bez dverí / počet miestností inej dlaždice
            <div className="grid gap-3" data-rz="odvodene">
              <div className="grid gap-3 sm:grid-cols-2">
                <VyberPola
                  popis="Čo sa ráta"
                  value={m.velicina}
                  onChange={(e) => zmen({ ...dl, mnozstvo: nastavOdvodene(m, { velicina: e.currentTarget.value as typeof m.velicina }) })}
                  napoveda={VELICINY_ODVODENE.find((v) => v.velicina === m.velicina)?.popis}
                  data-rz="velicina-odvodena"
                >
                  {VELICINY_ODVODENE.map((v) => (
                    <option key={v.velicina} value={v.velicina}>
                      {v.nazov}
                    </option>
                  ))}
                </VyberPola>
                <VyberPola popis="Z miestností dlaždice" value={m.zDlazdice} onChange={(e) => zmen({ ...dl, mnozstvo: m.aj ? nastavAj({ ...m, zDlazdice: e.currentTarget.value }, m.aj) : { ...m, zDlazdice: e.currentTarget.value } })} napoveda="Rátajú sa miestnosti, kde je táto dlaždica (vo všetkých jej výskytoch).">
                  {sMiestnostami.map((x) => (
                    <option key={x.dlazdica.id} value={x.dlazdica.id}>
                      {x.dlazdica.nazov}
                    </option>
                  ))}
                </VyberPola>
              </div>
              {(k17 || m.aj !== undefined) && sMiestnostami.length > 1 && (
                <fieldset className="min-w-0" data-rz="aj-z-dlazdic">
                  <legend className="text-sm font-bold text-ink">Aj z miestností dlaždíc</legend>
                  <p className="mt-0.5 text-[13px] font-medium text-ink-2">Napríklad silikón z dlažby aj obkladu – miestnosť, ktorú majú obe, sa ráta raz.</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {sMiestnostami
                      .filter((x) => x.dlazdica.id !== m.zDlazdice)
                      .map((x) => {
                        const ma = (m.aj ?? []).includes(x.dlazdica.id)
                        return (
                          <label key={x.dlazdica.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola">
                            <input type="checkbox" checked={ma} onChange={(e) => zmen({ ...dl, mnozstvo: nastavAj(m, e.currentTarget.checked ? [...(m.aj ?? []), x.dlazdica.id] : (m.aj ?? []).filter((y) => y !== x.dlazdica.id)) })} />
                            {x.dlazdica.nazov}
                          </label>
                        )
                      })}
                  </div>
                </fieldset>
              )}
              {m.velicina === 'pocetMiestnosti' && (
                <>
                  <PoleCisla
                    popis="O koľko menej"
                    hodnota={m.menej ?? '0'}
                    onZmen={(x) => x !== null && zmen({ ...dl, mnozstvo: nastavOdvodene(m, { menej: x }) })}
                    miest={0}
                    jednotka={m.menej === '1' ? 'miestnosť' : 'miestností'}
                    napoveda="Prechodové lišty: o jednu menej, než je miestností s novou podlahou (3 miestnosti = 2 lišty). Rozpočtár počet v zákazke zmení."
                    className="[&>.relative]:max-w-48"
                    rz="menej"
                  />
                  <Pole
                    popis="Veta pri návrhu (nepovinné)"
                    value={m.popis ?? ''}
                    maxLength={160}
                    placeholder="o jednu menej než miestností s novou podlahou"
                    onChange={(e) => zmen({ ...dl, mnozstvo: nastavOdvodene(m, { popis: e.currentTarget.value }) })}
                    napoveda="V zákazke za číslom: „Návrh: 2 – <veta>“."
                  />
                  <Pole
                    popis="Veta pri jednej miestnosti (nepovinné)"
                    value={m.popisJedna ?? ''}
                    maxLength={160}
                    placeholder="Jedna miestnosť – prechodová lišta zvyčajne netreba."
                    onChange={(e) => zmen({ ...dl, mnozstvo: nastavOdvodene(m, { popisJedna: e.currentTarget.value }) })}
                    napoveda="Keď má podlaha iba jednu miestnosť a návrh je 0."
                  />
                </>
              )}
            </div>
          )}
          {m.druh === 'miestnosti' && (
            <>
              <fieldset className="min-w-0">
                <legend className="text-sm font-bold text-ink">Čo sa počíta v miestnostiach</legend>
                <ol className="mt-1.5 grid gap-2" aria-label="Členy množstva">
                  {m.cleny.map((c, i) => {
                    const pars = parametreVeliciny(c.velicina)
                    // k24 b-C5: nová veličina bez výberu (povinná); tá istá veličina dvakrát = veta (ráta sa dvakrát)
                    const bez = jeBezVeliciny(c)
                    const rovnaka = rovnake.get(i)
                    return (
                      <li key={c.id} className={RIADOK_PANELA} data-rz="clen-mnozstva">
                        <div className="flex items-end gap-2">
                          <VyberPola
                            popis={`${i + 1}. veličina`}
                            value={c.velicina}
                            onChange={(e) => {
                              const v = e.currentTarget.value as VelicinaMiestnosti
                              zmenClen(i, { ...c, velicina: v, parameter: parametreVeliciny(v)[0]?.id ?? null })
                            }}
                            chyba={bez ? CHYBA_VELICINY : undefined}
                            napoveda={rovnaka !== undefined ? vetaRovnakejVeliciny(c, rovnaka) : undefined}
                            className="min-w-0 flex-1"
                            data-rz="velicina-clena"
                          >
                            {bez && <option value="">— vyberte, čo sa počíta —</option>}
                            {VELICINY.map((v) => (
                              <option key={v.velicina} value={v.velicina}>
                                {v.nazov} – {v.popis}
                              </option>
                            ))}
                          </VyberPola>
                          <TlacidlaRiadku
                            nazov={`${i + 1}. veličinu`}
                            prvy={i === 0}
                            posledny={i === m.cleny.length - 1}
                            onPosun={(smer) => {
                              const cleny = posunVZozname(m.cleny, i, smer)
                              if (cleny) zmen({ ...dl, mnozstvo: { ...m, cleny } })
                            }}
                            onOdober={m.cleny.length > 1 ? () => zmen({ ...dl, mnozstvo: { ...m, cleny: m.cleny.filter((_, j) => j !== i) } }) : undefined}
                          />
                        </div>
                        {(c.velicina === 'obkladStien' || c.velicina === 'jednaStena') && (
                          <VyberPola popis={c.velicina === 'obkladStien' ? 'Výška podľa parametra' : 'Dĺžka steny podľa parametra'} value={c.parameter ?? ''} onChange={(e) => zmenClen(i, { ...c, parameter: e.currentTarget.value || null })} className="mt-2">
                            <option value="">{c.velicina === 'obkladStien' ? 'výška miestnosti' : '— vyberte parameter Číslo —'}</option>
                            {pars.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nazov}
                              </option>
                            ))}
                          </VyberPola>
                        )}
                        <div className="mt-2">
                          <PodmienkaVyskytuEditor popis="Počíta sa" vzdy="Vždy" hodnota={c.podmienka} onZmen={(podmienka) => zmenClen(i, { ...c, podmienka })} dlazdica={dl} />
                        </div>
                      </li>
                    )
                  })}
                </ol>
                <Button
                  variant="pridat"
                  size="sm"
                  className="mt-2"
                  onClick={() => zmen({ ...dl, mnozstvo: { ...m, cleny: [...m.cleny, novyClen(m.cleny)] } })}
                  data-rz="pridat-velicinu"
                >
                  + Veličina
                </Button>
              </fieldset>
              <VyberMiestnostiEditor popis="Predvolené miestnosti" hodnota={m.predvoleneMiestnosti} onZmen={(predvoleneMiestnosti) => zmen({ ...dl, mnozstvo: { ...m, predvoleneMiestnosti } })} navrhy={navrhy} sOkrem={podlahova} />
              <Zaskrtni
                popis="Pri vlastnom množstve odhadnúť obvod"
                napoveda="Súčasti podľa obvodu (sokel) dostanú obvod štvorca z plochy – inak 0."
                checked={m.odhadPriVlastnom === 'stvorec'}
                onZmen={(x) => zmen({ ...dl, mnozstvo: { ...m, odhadPriVlastnom: x ? 'stvorec' : null } })}
              />
              <div>
                <Pole
                  popis="Skupina miestností (nepovinné)"
                  list={`${id}-skupiny`}
                  value={dl.skupinaMiestnosti ?? ''}
                  onChange={(e) => {
                    const x = e.currentTarget.value.trim()
                    zmen({ ...dl, skupinaMiestnosti: x ? idZNazvu(x, [], 's') : null })
                  }}
                  napoveda="Miestnosť môže byť iba v jednej dlaždici skupiny – napríklad podlaha: laminát alebo dlažba."
                  className="max-w-xs"
                />
                <datalist id={`${id}-skupiny`}>
                  {skupiny.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            </>
          )}
        </div>
      </Blok>

      {!skupina && (k17 || dl.kZakazke !== undefined) && <VazbaNaZakazkuEditor dl={dl} zmen={zmen} def={def} />}

      {!skupina && veci && (
        <Blok nadpis="Riadky v rozpočte" rz="riadky-veci">
          <Zaskrtni
            popis="Bez hlavného riadku – cenu tvoria súčasti"
            napoveda="Vec (WC, radiátor) nemá jeden hlavný riadok: v rozpočte sú iba riadky zo záložky „Z čoho sa skladá“, každý so svojou položkou cenníka a prepínačom."
            checked={bezHlavneho}
            onZmen={(x) => zmen(nastavBezHlavnehoRiadku(dl, x))}
            rz="bez-hlavneho-riadku"
          />
        </Blok>
      )}

      {!skupina && !bezHlavneho && (
        <Blok nadpis="Cena hlavného riadku" popis="Platí, keď cenu neurčí voľba parametra s cenou." rz="cena-dlazdice-editor">
          <CenaEditor popis="Cena" cena={dl.cena} onZmen={(cena) => zmen({ ...dl, cena })} dlazdica={dl} nova={nova} />
        </Blok>
      )}

      {!skupina && (
        <Blok nadpis="Viac výskytov">
          <Zaskrtni
            popis="Dá sa pridať viackrát"
            napoveda="Napríklad dve rôzne dlažby – tlačidlo „+ Pridať ďalšiu dlažbu“."
            checked={dl.opakovanie !== null}
            onZmen={(x) => zmen({ ...dl, opakovanie: x ? { pridatText: `ďalšiu ${dl.nazov.toLowerCase()}` } : null })}
          />
          {dl.opakovanie && !dl.kartyVolieb && (
            <Pole
              popis="Text tlačidla za „Pridať“"
              value={dl.opakovanie.pridatText}
              maxLength={60}
              onChange={(e) => zmen({ ...dl, opakovanie: { pridatText: e.currentTarget.value } })}
              napoveda={`V zákazke: „+ Pridať ${dl.opakovanie.pridatText}“.`}
            />
          )}
          {sKartami && <AkoSaUkazuVyskyty dl={dl} zmen={zmen} />}
        </Blok>
      )}
    </div>
  )
}

/**
 * Viac výskytov → **„Ako sa ukážu výskyty“** (05, docs/KONFIGURATOR-PODLAHA.md §6.2 bod 1): zoznam (ako 01) alebo karty
 * výrobkov podľa cenového parametra – každá karta je jeden výskyt, nadpis nad blokmi pridaných („Pridané podlahy“).
 * Karty spravuje stránka Dlaždice a voľby (pod kartou dlaždice) – „+ … z cenníka“.
 */
function AkoSaUkazuVyskyty({ dl, zmen }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void }) {
  const cenove = parametreKariet(dl)
  const k = dl.kartyVolieb
  const prvy = cenove[0]
  return (
    <div className="mt-2 grid gap-3 border-t border-line-2 pt-3" data-rz="ako-sa-ukazu-vyskyty">
      <div>
        <Segmented
          label="Ako sa ukážu výskyty"
          value={k ? 'karty' : 'zoznam'}
          onChange={(x) => zmen(x === 'karty' && prvy ? nastavKarty(dl, { parameter: prvy.id, nadpis: 'Pridané výrobky' }) : nastavKarty(dl, null))}
          options={[
            { value: 'zoznam', label: 'Zoznam' },
            { value: 'karty', label: 'Karty výrobkov' },
          ]}
          className="max-w-sm"
        />
        <p className="mt-1.5 text-[13px] font-medium text-ink-2">
          {k
            ? 'Karty: rozpočtár ťukne na výrobok (kartu) a potom na miestnosti; každá karta najviac raz. Karty pribúdajú „+ … z cenníka“ pod kartou dlaždice.'
            : 'Zoznam: rozpočtár pridá výskyt tlačidlom a voľbu vyberie v ňom.'}
        </p>
      </div>
      {k && (
        <div className="grid gap-3 sm:grid-cols-2">
          <VyberPola popis="Karty podľa parametra" value={k.parameter} onChange={(e) => zmen(nastavKarty(dl, { ...k, parameter: e.currentTarget.value }))} napoveda="Parameter s cenou – každá jeho voľba je karta.">
            {!cenove.some((p) => p.id === k.parameter) && <option value={k.parameter}>parameter, ktorý už nie je</option>}
            {cenove.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nazov}
              </option>
            ))}
          </VyberPola>
          <Pole popis="Nadpis nad pridanými" value={k.nadpis} maxLength={80} onChange={(e) => zmen(nastavKarty(dl, { ...k, nadpis: e.currentTarget.value }))} napoveda="Napríklad „Pridané podlahy“ – nad blokmi pod kartami." data-rz="nadpis-kariet" />
        </div>
      )}
    </div>
  )
}
