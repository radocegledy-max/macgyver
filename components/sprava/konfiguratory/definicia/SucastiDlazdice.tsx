'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { mjL } from '@/lib/kalkulacia/format'
import type { DefiniciaKonfiguratora, Dlazdica, Odpocet, PravidloSucasti, Sucast, VelicinaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { cenaPodlaVolby } from '@/lib/kalkulacia/konfigurator'
import { nastavHlavne, nastavKrat, nastavZnackyRiadku, novePravidloKusov, pravidloRiadku, prepniHmotu, rataZnackyRiadkov, znackyRiadkovDefinicie, type RiadokSpotreby } from '@/lib/sprava/definicia/formular'
import { nazovVeliciny, PRAVIDLA_RIADKU_MATERIALU, PRAVIDLA_SUCASTI, textCeny, textPodmienkyPrace, textPravidla, textSucastiVeci, VELICINY, vetaNazvuSucasti } from '@/lib/sprava/definicia/texty'
import { bezDlazdiceOdpoctu, bezPoli, jeVec, maKarty, maVeci, miestoDlazdice, nahradDlazdicu, nastavHlavnu, novaSpotreba, novaSucast, novyOdpocet, novyRiadokMaterialu, posunVZozname, premenujSucast, sucastiSCipom, vsetkyDlazdice, zmenDlazdicuOdpoctu } from '@/lib/sprava/definicia/upravy'
import { pracaSkupiny } from '@/lib/sprava/definicia/zdroje'
import { CHYBA_DLAZDICE_ODPOCTU, CHYBA_NAZVU_RIADKU, CHYBA_NOVEHO_RIADKU } from '@/lib/sprava/definicia/chyby'
import { miestnostiNahladu } from '@/lib/sprava/definicia/nahlad'
import { nahladRiadkuSucasti, type UkazkaNazvu } from '@/lib/sprava/definicia/sablona'
import { maPoliaK17, nahladZParametra, nastavZParametra, parametreCisla } from '@/lib/sprava/definicia/k17'
import { CenaEditor } from './CenaEditor'
import { FormularSpotreby } from './FormularSpotreby'
import { useEditor } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { PodmienkaPraceEditor } from './PodmienkaPrace'
import { Blok, PoleCisla, PoleZnaciek, RIADOK_PANELA, RozbalovaciRiadok, TlacidlaRiadku, Zaskrtni } from './prvky'
import { SablonaNazvu } from './SablonaNazvu'
import { PravidloKusovDlazdic } from './Veci'

type PravidloHlavne = Extract<PravidloSucasti, { druh: 'hlavne' }>

function novePravidlo(druh: PravidloSucasti['druh'], dl: Dlazdica, def: DefiniciaKonfiguratora): PravidloSucasti {
  switch (druh) {
    case 'hlavne':
      return { druh }
    case 'cleny':
      return { druh, cleny: [dl.mnozstvo.druh === 'miestnosti' ? (dl.mnozstvo.cleny[0]?.id ?? 'plocha') : 'plocha'] }
    case 'miestnosti':
      return { druh, velicina: 'obvodBezDveri' }
    case 'pocetMiestnosti':
      return { druh, koeficient: '1' }
    case 'pevne':
      return { druh, mnozstvo: '1' }
    case 'spotreba':
      return novaSpotreba(dl)
    case 'kusyDlazdic':
      return novePravidloKusov(def, dl)
  }
}

/**
 * Panel dlaždice → Súčasti: ďalšie riadky výskytu (špárovanie, sokel, penetrácia) – názov, cena, pravidlo množstva.
 * `otvorena` = súčasť rozbalená hneď (skok z chyby alebo z náhľadu).
 */
export function SucastiDlazdice({ dl, zmen, sekcia, otvorena }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; sekcia: string; otvorena?: string }) {
  if (dl.mnozstvo.druh === 'zPrace') return <RiadkyMaterialu dl={dl} zmen={zmen} sekcia={sekcia} />
  return <SucastiBezne dl={dl} zmen={zmen} sekcia={sekcia} prvaOtvorena={otvorena ?? null} />
}

function SucastiBezne({ dl, zmen, sekcia, prvaOtvorena }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; sekcia: string; prvaOtvorena: string | null }) {
  const { data, definicia } = useEditor()
  const [otvorena, setOtvorena] = useState<string | null>(prvaOtvorena)
  const [nazov, setNazov] = useState('')
  // k24 b-A2: „+ Pridať riadok“ bez názvu nepridá nič – pole povie, čo chýba
  const [bezNazvu, setBezNazvu] = useState(false)
  const ukazka = useMemo<UkazkaNazvu>(() => ({ miestnosti: miestnostiNahladu(data.sablonaMiestnosti, definicia), def: definicia }), [data.sablonaMiestnosti, definicia])
  const [oznam, setOznam] = useState<{ text: string; vratit: () => void } | null>(null)
  const cleny = dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny : []
  const zmenSucast = (i: number, s: Sucast) => zmen({ ...dl, sucasti: dl.sucasti.map((x, j) => (j === i ? s : x)) })
  // veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6 bod 5): počet na kus, počet kusov dlaždíc so značkou, „Iba pri voľbe“,
  // text čipu „Ešte sa hodí“ – iba pri definícii alebo dlaždici tvaru vecí (01 a 02 tieto polia nevidia)
  const defTu = miestoDlazdice(definicia, dl.id) ? nahradDlazdicu(definicia, dl) : definicia
  const veci = maVeci(definicia) || jeVec(dl)
  const bezHlavneho = dl.bezHlavnehoRiadku === true
  const naKusy = dl.mnozstvo.druh === 'kusyVMiestnostiach' || dl.mnozstvo.druh === 'kusy'
  // dlaždica áno / nie (Nový rozvádzač, prívod): číslo pravidla je celé množstvo riadku – „15 m“, „2 ks“
  const vypinac = dl.mnozstvo.druh === 'vypinac'
  // značky riadku (krabica, kabel) – iba keď ich niečo ráta (pravidlo „riadky, ktoré vzniknú“, súhrn kroku) alebo ich
  // súčasť už má; 01 – 03 ich nevidia
  const znackyRiadku = rataZnackyRiadkov(defTu)
  const navrhyZnaciek = znackyRiadkovDefinicie(defTu)
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 4): rezerva a dĺžka kusu pri „Počet z množstva“, „Riadok nesie dlaždicu“ –
  // definícia s kartami alebo súčasť, ktorá ich už má (01 – 04 ich nevidia)
  const podlahova = maKarty(definicia)
  // k17 (J-N2-1 = J-N5-3): „× [Dĺžka trasy] na kus“ – číselné parametre dlaždice
  const k17 = maPoliaK17(defTu)
  const cisla = parametreCisla(dl)
  // „Iba pri voľbe“ má zmysel pri dlaždici s voľbami alebo zaškrtnutím
  const sVolbami = dl.parametre.some((p) => 'volby' in p || p.typ === 'prepinac')
  // uložené súčasti dlaždice (kolo k25 R8 – kde je pole, rozhoduje uložená podoba, nie rozpísaná)
  const ulozene = miestoDlazdice(definicia, dl.id)?.dlazdica.sucasti ?? []
  /** Jednotka poľa „Počet na kus“: „m na kus“; pri kusoch „ks“ (ako doteraz). */
  const jednotkaNaKus = (mj: string) => (mj === 'ks' ? mjL(mj) : `${mjL(mj)} na kus`)
  return (
    <div data-rz="sucasti-dlazdice">
      <Blok
        nadpis={bezHlavneho ? `Z čoho sa skladá (${dl.sucasti.length})` : `Súčasti (${dl.sucasti.length})`}
        popis={
          bezHlavneho
            ? 'Riadky montáže jedného kusu – každý so svojou položkou cenníka. Rozpočtár ich v zákazke vypína prepínačom; vypnuté ponúkne „Ešte sa hodí“.'
            : 'Ďalšie riadky výskytu – rozpočtár ich v zákazke zapína prepínačom (špárovanie, sokel, penetrácia). Súčasti príplatok nedostávajú.'
        }
      >
        {dl.sucasti.length === 0 && <p className="text-sm font-medium text-ink-2">{bezHlavneho ? 'Vec zatiaľ nemá riadky – pridajte prvý nižšie (napríklad Osadenie).' : 'Dlaždica nemá súčasti.'}</p>}
        <ol className="grid gap-2" aria-label={bezHlavneho ? 'Z čoho sa skladá' : 'Súčasti'}>
          {dl.sucasti.map((s, i) => {
            const cip = sucastiSCipom(dl, s)
            const hlavne = s.mnozstvo.druh === 'hlavne' ? s.mnozstvo : null
            // čo editor ukazuje rovno (ako doteraz) a čo pribudne pod „Ďalšie možnosti“ (kolo k25 R8 – jadro to ráta
            // pri každej dlaždici mimo materiálu k práci: počet na jednotku, číslo pri veci, rezerva a dĺžka kusu, „Iba pri voľbe“).
            // Rozhoduje uložená podoba súčasti – pole, do ktorého Admin práve píše, sa nepresunie (focus ostane).
            const vzor = ulozene.find((x) => x.id === s.id && x.mnozstvo.druh === s.mnozstvo.druh)
            const hlavneVzor = vzor?.mnozstvo.druh === 'hlavne' ? vzor.mnozstvo : null
            const ukazKrat = hlavne !== null && ((veci && naKusy) || hlavneVzor?.krat !== undefined)
            const ukazZParametra = hlavne !== null && ((k17 && cisla.length > 0) || hlavneVzor?.zParametra !== undefined)
            const ukazRezervu = hlavne !== null && (hlavneVzor?.rezerva !== undefined || hlavneVzor?.delitel !== undefined || hlavneVzor?.zParametra !== undefined || (podlahova && !naKusy && !vypinac))
            const ukazPodmienku = veci || vzor?.podmienka != null
            const dalsieKrat = hlavne !== null && !ukazKrat
            const dalsieZParametra = hlavne !== null && !ukazZParametra && cisla.length > 0
            const dalsieRezerva = hlavne !== null && !ukazRezervu
            const dalsiePodmienka = !ukazPodmienku && sVolbami
            // počet na jednotku: rovno ako doteraz (veci na kusy, vyplnené číslo); pod „Ďalšie možnosti“ ľudsky podľa MJ dlaždice
            const mnozstvoVypinaca = vypinac && (veci || dalsieKrat)
            const napovedaPoctu = naKusy
              ? (s.mj ?? dl.mj) === 'ks'
                ? 'Koľko tohto riadku ide na jeden kus – napríklad 2 rohové ventily pri umývadle.'
                : 'Koľko tohto riadku ide na jeden kus – napríklad 4 m kábla na každú zásuvku. Smie mať desatinnú čiarku.'
              : mnozstvoVypinaca
                ? 'Koľko tohto riadku sa pridá, keď je dlaždica zapnutá – napríklad 15 m kábla prípojky.'
                : dalsieKrat
                  ? `Koľko tohto riadku ide na 1 ${mjL(dl.mj)} hlavného množstva – napríklad 6,7 m rúry na 1 m² podlahového kúrenia.`
                  : undefined
            const polePoctu = (m: PravidloHlavne) => (
              <PoleCisla
                popis={naKusy ? 'Počet na kus' : mnozstvoVypinaca ? 'Množstvo' : dalsieKrat ? `Počet na 1 ${mjL(dl.mj)}` : 'Násobok hlavného množstva'}
                kladne
                hodnota={m.krat ?? '1'}
                onZmen={(x) => x !== null && zmenSucast(i, { ...s, mnozstvo: nastavKrat(m, x) })}
                napoveda={napovedaPoctu}
                jednotka={naKusy ? jednotkaNaKus(s.mj ?? dl.mj) : dalsieKrat && !vypinac ? `${mjL(s.mj ?? dl.mj)} na ${mjL(dl.mj)}` : mjL(s.mj ?? dl.mj)}
                // úzke je iba pole – nápoveda pod ním ide na šírku formulára
                className="[&>.relative]:max-w-48"
                rz="pocet-na-kus"
              />
            )
            const poleZParametra = (m: PravidloHlavne) => (
              <div className="grid gap-2" data-rz="z-parametra">
                <VyberPola
                  popis="Krát číslo pri veci"
                  value={m.zParametra ?? ''}
                  onChange={(e) => zmenSucast(i, { ...s, mnozstvo: nastavZParametra(m, e.currentTarget.value || null) })}
                  napoveda="Množstvo riadku sa ešte vynásobí číslom, ktoré rozpočtár zadá pri veci – napríklad rúry podľa dĺžky trasy, pracovná doska podľa dĺžky linky."
                  className="sm:max-w-sm"
                >
                  <option value="">bez násobku</option>
                  {m.zParametra !== undefined && !cisla.some((c) => c.id === m.zParametra) && <option value={m.zParametra}>číslo, ktoré už nie je</option>}
                  {cisla.map((c) => (
                    <option key={c.id} value={c.id}>
                      × {c.nazov}
                      {c.jednotka ? ` (${c.jednotka})` : ''}
                    </option>
                  ))}
                </VyberPola>
                {m.zParametra !== undefined && (
                  <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="nahlad-z-parametra">
                    {nahladZParametra(dl, s.id, definicia.texty) ?? 'Pri predvolených voľbách sa riadok neráta – náhľad sa neukáže.'}
                  </p>
                )}
              </div>
            )
            const poleRezervy = (m: PravidloHlavne) => (
              <RezervaADlzka
                p={m}
                // s násobkom číslom (k17) je dĺžka kusu v jednotke toho čísla – „jedna konzola na 1,5 m trasy“
                mj={(m.zParametra !== undefined ? cisla.find((c) => c.id === m.zParametra)?.jednotka : undefined) || dl.mj}
                mjRiadku={s.mj ?? dl.mj}
                zParametra={m.zParametra !== undefined}
                vseobecne={dalsieRezerva}
                onZmen={(p) => zmenSucast(i, { ...s, mnozstvo: p })}
              />
            )
            const polePodmienky = () => (
              <div data-rz="iba-pri-volbe">
                <PodmienkaVyskytuEditor
                  popis="Iba pri voľbe"
                  vzdy="Vždy"
                  hodnota={s.podmienka ?? null}
                  onZmen={(podmienka) => zmenSucast(i, podmienka === null ? bezPoli(s, 'podmienka') : { ...s, podmienka })}
                  dlazdica={dl}
                  rz="podmienka-sucasti"
                />
                {(s.podmienka != null || sVolbami) && (
                  <p className="mt-1 text-[13px] font-medium text-ink-2">
                    {veci ? 'Riadok sa ráta, iba keď má vec takúto voľbu – napríklad rohové ventily iba pri stojankovej batérii. Pri inej voľbe ho rozpočtár neuvidí.' : 'Riadok sa ráta, iba keď má dlaždica takúto voľbu – napríklad penetrácia iba pri savom podklade. Pri inej voľbe ho rozpočtár neuvidí.'}
                  </p>
                )}
              </div>
            )
            return (
              <li key={s.id} data-sucast={s.nazov}>
                <RozbalovaciRiadok
                  nazov={s.nazov}
                  popis={veci ? textSucastiVeci(s, dl, defTu) : `${textPravidla(s.mnozstvo, dl, null, defTu)} · ${textCeny(s.cena, dl)}${s.zapnuta ? '' : ' · predvolene vypnutá'}`}
                  otvoreny={otvorena === s.id}
                  onPrepni={(o) => setOtvorena(o ? s.id : null)}
                  cinnosti={
                    <TlacidlaRiadku
                      nazov={`${bezHlavneho ? 'riadok' : 'súčasť'} ${s.nazov}`}
                      prvy={i === 0}
                      posledny={i === dl.sucasti.length - 1}
                      onPosun={(smer) => {
                        const sucasti = posunVZozname(dl.sucasti, i, smer)
                        if (sucasti) zmen({ ...dl, sucasti })
                      }}
                      onOdober={() => {
                        const predtym = dl
                        zmen({ ...dl, sucasti: dl.sucasti.filter((x) => x.id !== s.id) })
                        setOznam({ text: `${bezHlavneho ? 'Riadok' : 'Súčasť'} „${s.nazov}“ je ${bezHlavneho ? 'odstránený' : 'odstránená'} – uloží sa s dlaždicou.`, vratit: () => zmen(predtym) })
                      }}
                    />
                  }
                >
                  <div className="grid gap-3">
                    {/* k24 b-A2: názov riadku v rozpočte ide za názvom, kým ho Admin neprepíše; nápoveda povie, čo bude v ponuke */}
                    <Pole
                      popis="Názov (prepínač v zákazke)"
                      value={s.nazov}
                      maxLength={120}
                      onChange={(e) => zmenSucast(i, premenujSucast(s, e.currentTarget.value))}
                      napoveda={vetaNazvuSucasti(s, nahladRiadkuSucasti(s, dl, definicia.texty, ukazka))}
                      chyba={s.nazov.trim() === '' ? CHYBA_NAZVU_RIADKU : undefined}
                      data-rz="nazov-sucasti"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <VyberPola popis="Jednotka" value={s.mj ?? ''} onChange={(e) => zmenSucast(i, { ...s, mj: e.currentTarget.value || null })}>
                        <option value="">ako dlaždica ({mjL(dl.mj)})</option>
                        {data.jednotky
                          .filter((j) => j.aktivna || j.znacka === s.mj)
                          .map((j) => (
                            <option key={j.znacka} value={j.znacka}>
                              {mjL(j.znacka)}
                            </option>
                          ))}
                      </VyberPola>
                      <VyberPola popis="Sekcia v rozpočte" value={s.sekcia ?? ''} onChange={(e) => zmenSucast(i, { ...s, sekcia: e.currentTarget.value || null })}>
                        <option value="">ako dlaždica</option>
                        {(s.sekcia && !data.sekcie.includes(s.sekcia) ? [s.sekcia, ...data.sekcie] : data.sekcie).map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </VyberPola>
                    </div>
                    <CenaEditor popis="Cena" cena={s.cena} onZmen={(cena) => zmenSucast(i, { ...s, cena })} dlazdica={dl} nova={{ nazov: s.nazov, mj: s.mj ?? dl.mj, sekcia: s.sekcia ?? sekcia }} />
                    {cenaPodlaVolby(dl, s) && (
                      <p className="text-[13px] font-medium text-ink-2" data-rz="cena-podla-volby">
                        Cena sa viaže na voľbu: rozpočtár vidí cenu pri každej voľbe. Vlastnú voľbu zo zákazky (napríklad vlastný radiátor s cenou) uloží správca do Správy – pribudne tu ako nová voľba s položkou cenníka.
                      </p>
                    )}
                    <VyberPola popis="Množstvo" value={s.mnozstvo.druh} onChange={(e) => zmenSucast(i, { ...s, mnozstvo: novePravidlo(e.currentTarget.value as PravidloSucasti['druh'], dl, defTu) })}>
                      {PRAVIDLA_SUCASTI.filter((p) =>
                        p.druh === 'cleny' || p.druh === 'miestnosti' || p.druh === 'pocetMiestnosti'
                          ? dl.mnozstvo.druh === 'miestnosti' || s.mnozstvo.druh === p.druh
                          : p.druh === 'kusyDlazdic'
                            ? veci || s.mnozstvo.druh === p.druh
                            : p.druh !== 'spotreba' || s.mnozstvo.druh === 'spotreba',
                      ).map((p) => (
                        <option key={p.druh} value={p.druh}>
                          {p.druh === 'hlavne' && naKusy && veci ? 'Podľa počtu kusov' : p.nazov}
                        </option>
                      ))}
                    </VyberPola>
                    {hlavne && ukazKrat && polePoctu(hlavne)}
                    {hlavne && ukazZParametra && poleZParametra(hlavne)}
                    {hlavne && ukazRezervu && poleRezervy(hlavne)}
                    {s.mnozstvo.druh === 'kusyDlazdic' && <PravidloKusovDlazdic p={s.mnozstvo} dl={dl} def={defTu} onZmen={(p) => zmenSucast(i, { ...s, mnozstvo: p })} />}
                    {s.mnozstvo.druh === 'cleny' && (
                      <fieldset>
                        <legend className="text-sm font-bold text-ink">Ktoré časti</legend>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {cleny.map((c) => {
                            const m = s.mnozstvo as Extract<PravidloSucasti, { druh: 'cleny' }>
                            const ma = m.cleny.includes(c.id)
                            return (
                              <label key={c.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola">
                                <input
                                  type="checkbox"
                                  checked={ma}
                                  onChange={(e) => {
                                    const nove = e.currentTarget.checked ? [...m.cleny, c.id] : m.cleny.filter((x) => x !== c.id)
                                    if (nove.length > 0) zmenSucast(i, { ...s, mnozstvo: { druh: 'cleny', cleny: nove } })
                                  }}
                                />
                                {nazovVeliciny(c.velicina)}
                              </label>
                            )
                          })}
                        </div>
                      </fieldset>
                    )}
                    {s.mnozstvo.druh === 'miestnosti' && (
                      <VyberPola popis="Veličina vybraných miestností" value={s.mnozstvo.velicina} onChange={(e) => zmenSucast(i, { ...s, mnozstvo: { druh: 'miestnosti', velicina: e.currentTarget.value as VelicinaMiestnosti } })}>
                        {VELICINY.filter((v) => v.velicina !== 'obkladStien' && v.velicina !== 'jednaStena').map((v) => (
                          <option key={v.velicina} value={v.velicina}>
                            {v.nazov} – {v.popis}
                          </option>
                        ))}
                      </VyberPola>
                    )}
                    {s.mnozstvo.druh === 'pocetMiestnosti' && (
                      <PoleCisla popis="Koeficient × počet miestností" hodnota={s.mnozstvo.koeficient} onZmen={(x) => x !== null && zmenSucast(i, { ...s, mnozstvo: { druh: 'pocetMiestnosti', koeficient: x } })} className="max-w-48" />
                    )}
                    {s.mnozstvo.druh === 'pevne' && (
                      <PoleCisla popis="Pevné množstvo" hodnota={s.mnozstvo.mnozstvo} onZmen={(x) => x !== null && zmenSucast(i, { ...s, mnozstvo: { druh: 'pevne', mnozstvo: x } })} jednotka={mjL(s.mj ?? dl.mj)} className="max-w-48" />
                    )}
                    {ukazPodmienku && polePodmienky()}
                    {/* kolo k25 (R8): polia, ktoré jadro pri tomto tvare dlaždice ráta a editor ich doteraz skrýval */}
                    {(dalsieKrat || dalsieZParametra || dalsieRezerva || dalsiePodmienka) && (
                      <Rozbalenie
                        nazov="Ďalšie možnosti"
                        popis={[dalsieKrat && 'počet na jednotku', dalsieZParametra && 'krát číslo pri veci', dalsieRezerva && 'rezerva a balenie', dalsiePodmienka && 'iba pri voľbe'].filter(Boolean).join(' · ')}
                        className="-mx-2"
                        triedaObsahu="grid gap-3 px-2 pt-1"
                        rz="dalsie-moznosti-sucasti"
                      >
                        {hlavne && dalsieKrat && polePoctu(hlavne)}
                        {hlavne && dalsieZParametra && poleZParametra(hlavne)}
                        {hlavne && dalsieRezerva && poleRezervy(hlavne)}
                        {dalsiePodmienka && polePodmienky()}
                      </Rozbalenie>
                    )}
                    {(znackyRiadku || s.znacky !== undefined) && (
                      <PoleZnaciek
                        popis="Značky riadku"
                        znacky={s.znacky ?? []}
                        navrhy={navrhyZnaciek}
                        onZmen={(z) => zmenSucast(i, nastavZnackyRiadku(s, z))}
                        napoveda="Podľa značky sa riadky rátajú inde – napríklad krabice pre sadru alebo káble v súhrne pod krokom."
                        rz="znacky-riadku"
                      />
                    )}
                    <div>
                      {veci ? (
                        <Zaskrtni
                          popis="Pridá sa sám"
                          napoveda="Vypnutý riadok rozpočtár uvidí v „Ešte sa hodí“ a pridá ho jedným klikom."
                          checked={s.zapnuta}
                          onZmen={(zapnuta) => zmenSucast(i, { ...s, zapnuta })}
                          rz="prida-sa-sam"
                        />
                      ) : (
                        <Zaskrtni popis="Predvolene zapnutá" checked={s.zapnuta} onZmen={(zapnuta) => zmenSucast(i, { ...s, zapnuta })} />
                      )}
                      {bezHlavneho && (podlahova || s.hlavna === true) && (
                        <Zaskrtni
                          popis="Riadok nesie dlaždicu"
                          napoveda="Dlaždica stojí na tomto riadku: ✕ pri ňom v rozpočte odoberie celú dlaždicu a jej hlavička v zákazke ukáže jeho množstvo – napríklad „4 bal“ pri podložke. Iba jeden riadok."
                          checked={s.hlavna === true}
                          onZmen={(x) => zmen(nastavHlavnu(dl, x ? s.id : null))}
                          rz="nesie-dlazdicu"
                        />
                      )}
                      {(s.mnozstvo.druh === 'hlavne' && (s.mnozstvo.krat !== undefined || s.mnozstvo.rezerva !== undefined || s.mnozstvo.delitel !== undefined)) || (s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.delitel !== undefined) ? (
                        // číslo pravidla (4 m na kus, 1 na každé 4) – v zákazke sa mení iba to číslo (jadro, fáza A §11 bod 4)
                        <Zaskrtni
                          popis="Číslo sa dá zmeniť v zákazke"
                          napoveda={
                            s.mnozstvo.druh === 'hlavne' && (s.mnozstvo.rezerva !== undefined || s.mnozstvo.delitel !== undefined)
                              ? 'Rozpočtár pri riadku v zákazke zmení rezervu a dĺžku kusu („+ [5] % · lišta má [2,4] m“); „pôvodné“ vráti čísla zo Správy, správca ich vie uložiť do Správy.'
                              : s.mnozstvo.druh === 'hlavne'
                                ? `Rozpočtár zmení „${textPravidla(s.mnozstvo, dl, s.mj)}“ pri riadku v zákazke; „pôvodné“ vráti číslo zo Správy.`
                                : s.mnozstvo.textDelitela !== undefined
                                  ? `Rozpočtár zmení „${s.mnozstvo.textDelitela} …“ pri riadku v zákazke; „pôvodné“ vráti číslo zo Správy, správca ho vie uložiť do Správy.`
                                  : 'Rozpočtár zmení „jeden na každých …“ pri riadku v zákazke; „pôvodné“ vráti číslo zo Správy.'
                          }
                          checked={s.upravitelna}
                          onZmen={(upravitelna) => zmenSucast(i, { ...s, upravitelna })}
                          rz="cislo-v-zakazke"
                        />
                      ) : (
                        <Zaskrtni popis="Množstvo sa dá prepísať" napoveda="Rozpočtár ho zmení v zákazke, „prepočítať“ vráti pravidlo (soklové lišty)." checked={s.upravitelna} onZmen={(upravitelna) => zmenSucast(i, { ...s, upravitelna })} />
                      )}
                    </div>
                    {veci && !s.zapnuta && (
                      <Pole
                        popis="Text čipu Ešte sa hodí"
                        value={s.cip ?? ''}
                        maxLength={60}
                        placeholder={s.nazov}
                        onChange={(e) => zmenSucast(i, e.currentTarget.value.trim() === '' ? bezPoli(s, 'cip') : { ...s, cip: e.currentTarget.value })}
                        napoveda={
                          cip.length > 0
                            ? `Jedným čipom sa pridá aj: ${cip.map((x) => x.nazov).join(', ')}.`
                            : 'Riadky s rovnakým textom pridá jeden čip – napríklad „Rohový ventil s montážou“ pridá montáž aj ventil. Prázdne = názov riadku.'
                        }
                        data-rz="text-cipu"
                      />
                    )}
                    <Rozbalenie nazov={bezHlavneho ? 'Názov riadku v rozpočte' : 'Názov riadku súčasti'} triedaObsahu="pt-1">
                      <SablonaNazvu sablona={s.nazovRiadku} onZmen={(nazovRiadku) => zmenSucast(i, { ...s, nazovRiadku })} dlazdica={dl} texty={definicia.texty} nahradny={s.nazov} />
                    </Rozbalenie>
                  </div>
                </RozbalovaciRiadok>
              </li>
            )
          })}
        </ol>
        <RiadokStavu hlasenie={oznam ? { druh: 'ok', text: oznam.text, akcia: { text: 'Vrátiť', onClick: () => (oznam.vratit(), setOznam(null)) } } : null} />
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Pole
            popis={bezHlavneho ? 'Nový riadok' : 'Nová súčasť'}
            value={nazov}
            maxLength={120}
            placeholder={bezHlavneho ? 'napr. Rohový ventil' : 'napr. Špárovanie'}
            onChange={(e) => {
              setNazov(e.currentTarget.value)
              if (e.currentTarget.value.trim() !== '') setBezNazvu(false)
            }}
            chyba={bezNazvu ? CHYBA_NOVEHO_RIADKU : undefined}
            className="min-w-0 flex-1 basis-40"
            data-rz="nova-sucast"
          />
          <Button
            variant="pridat"
            size="md"
            onClick={() => {
              if (nazov.trim() === '') return setBezNazvu(true)
              const s = novaSucast(dl, nazov.trim())
              zmen({ ...dl, sucasti: [...dl.sucasti, s] })
              setOtvorena(s.id)
              setNazov('')
            }}
            data-rz="pridat-sucast"
          >
            {bezHlavneho ? '+ Pridať riadok' : '+ Pridať súčasť'}
          </Button>
        </div>
      </Blok>
    </div>
  )
}

/**
 * Materiál k práci → **Riadky materiálu** (docs/KONFIGURATOR-MATERIAL.md §7 bod 2): čo sa k práci kúpi – názov,
 * položka cenníka (pevná alebo podľa variantu), spotreba z práce vo formulári s náhľadom vety, „Iba keď“ (podmienka
 * nad prácou), predvolene zapnutý (inak „Ešte sa hodí“), značka „lepidlá, hmoty a farby“ a názov riadku v rozpočte.
 */
function RiadkyMaterialu({ dl, zmen, sekcia }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; sekcia: string }) {
  const { data, definicia, polozky } = useEditor()
  /** Názov materiálu do náhľadu názvu riadku: položka cenníka (pri variante predvoleného výrobku), inak variant, inak riadok. */
  const nazovMaterialu = (s: Sucast): string => {
    const c = s.cena
    if (c.druh === 'katalog') return polozky[c.katalog]?.nazov ?? s.nazov
    if (c.druh !== 'podlaParametra') return s.nazov
    const p = dl.parametre.find((x) => x.id === c.parameter)
    const volby = p && 'volby' in p ? (p.volby as { id: string; nazov: string }[]) : []
    const v = p && 'predvolena' in p ? (p.predvolena ?? volby[0]?.id) : undefined
    const kat = v ? c.volby[v] : undefined
    return (kat ? polozky[kat]?.nazov : undefined) ?? volby.find((x) => x.id === v)?.nazov ?? s.nazov
  }
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [nazov, setNazov] = useState('')
  const [bezNazvu, setBezNazvu] = useState(false)
  const [oznam, setOznam] = useState<{ text: string; vratit: () => void } | null>(null)
  const praca = dl.mnozstvo.druh === 'zPrace' ? (pracaSkupiny(data.zdroje, dl.mnozstvo)?.dlazdica ?? null) : null
  const zmenSucast = (i: number, s: Sucast) => zmen({ ...dl, sucasti: dl.sucasti.map((x, j) => (j === i ? s : x)) })
  // variant s voľbami (nie rezerva) – „Iba pri voľbe“ riadku materiálu
  const sVolbami = dl.parametre.some((p) => p.typ === 'cena' && p.volby.length > 0)
  /** Cena riadku do zoznamu: položka cenníka menom; cena podľa variantu spotreby sa neopakuje (povie to spotreba). */
  const textCenyRiadku = (s: Sucast): string | null => {
    const c = s.cena
    if (c.druh === 'katalog') return polozky[c.katalog]?.nazov ?? 'položka cenníka'
    if (c.druh === 'ziadna') return 'bez ceny – doplní rozpočtár'
    if (s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === c.parameter) return null
    return `cena podľa variantu ${dl.parametre.find((x) => x.id === c.parameter)?.nazov ?? ''}`.trim()
  }
  return (
    <div data-rz="sucasti-dlazdice">
      <Blok
        nadpis={`Riadky materiálu (${dl.sucasti.length})`}
        popis="Čo sa k práci kúpi. Množstvo sa ráta z práce v zákazke; rozpočtár riadok vypne prepínačom „dodá klient“."
      >
        {dl.sucasti.length === 0 && <p className="text-sm font-medium text-ink-2">Materiál zatiaľ nemá riadky – pridajte prvý nižšie (napríklad lepidlo).</p>}
        <ol className="grid gap-2" aria-label="Riadky materiálu">
          {dl.sucasti.map((s, i) => (
            <li key={s.id} data-sucast={s.nazov}>
              <RozbalovaciRiadok
                nazov={s.nazov}
                popis={[textPravidla(s.mnozstvo, dl, s.mj), textCenyRiadku(s), s.ak ? `iba keď ${textPodmienkyPrace(praca, s.ak)}` : null, s.zapnuta ? null : 'ešte sa hodí (pridá ho rozpočtár)'].filter(Boolean).join(' · ')}
                otvoreny={otvorena === s.id}
                onPrepni={(o) => setOtvorena(o ? s.id : null)}
                cinnosti={
                  <TlacidlaRiadku
                    nazov={`riadok ${s.nazov}`}
                    prvy={i === 0}
                    posledny={i === dl.sucasti.length - 1}
                    onPosun={(smer) => {
                      const sucasti = posunVZozname(dl.sucasti, i, smer)
                      if (sucasti) zmen({ ...dl, sucasti })
                    }}
                    onOdober={() => {
                      const predtym = dl
                      zmen({ ...dl, sucasti: dl.sucasti.filter((x) => x.id !== s.id) })
                      setOznam({ text: `Riadok „${s.nazov}“ je odstránený – uloží sa s materiálom.`, vratit: () => zmen(predtym) })
                    }}
                  />
                }
              >
                <div className="grid gap-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Pole
                      popis="Názov riadku"
                      value={s.nazov}
                      maxLength={120}
                      onChange={(e) => zmenSucast(i, { ...s, nazov: e.currentTarget.value })}
                      napoveda="V zákazke pri prepínači – napríklad Lepidlo na obklad."
                      chyba={s.nazov.trim() === '' ? CHYBA_NAZVU_RIADKU : undefined}
                    />
                    <VyberPola popis="Sekcia v rozpočte" value={s.sekcia ?? ''} onChange={(e) => zmenSucast(i, { ...s, sekcia: e.currentTarget.value || null })}>
                      <option value="">ako materiál</option>
                      {data.sekcie.map((x) => (
                        <option key={x} value={x}>
                          {x}
                        </option>
                      ))}
                    </VyberPola>
                  </div>
                  <CenaEditor popis="Cena" cena={s.cena} onZmen={(cena) => zmenSucast(i, { ...s, cena })} dlazdica={dl} nova={{ nazov: s.nazov, mj: s.mj ?? dl.mj, sekcia: s.sekcia ?? sekcia }} mjRiadku={s.mj ?? dl.mj} />
                  <VyberPola
                    popis="Ako sa ráta množstvo"
                    value={s.mnozstvo.druh}
                    onChange={(e) => zmenSucast(i, pravidloRiadku(e.currentTarget.value as 'spotreba' | 'pevne' | 'hlavne', s, novaSpotreba(dl)))}
                    data-rz="pravidlo-riadku"
                  >
                    {PRAVIDLA_RIADKU_MATERIALU.map((p) => (
                      <option key={p.druh} value={p.druh}>
                        {p.nazov}
                      </option>
                    ))}
                    {!PRAVIDLA_RIADKU_MATERIALU.some((p) => p.druh === s.mnozstvo.druh) && <option value={s.mnozstvo.druh}>{textPravidla(s.mnozstvo, dl)} (materiál k práci to nevie)</option>}
                  </VyberPola>
                  {s.mnozstvo.druh === 'spotreba' && <FormularSpotreby dl={dl} s={s as RiadokSpotreby} praca={praca} zmen={(x) => zmenSucast(i, x)} zmenDlazdicu={zmen} />}
                  {s.mnozstvo.druh === 'pevne' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <PoleCisla popis="Pevný počet" hodnota={s.mnozstvo.mnozstvo} onZmen={(x) => x !== null && zmenSucast(i, { ...s, mnozstvo: { druh: 'pevne', mnozstvo: x } })} jednotka={mjL(s.mj ?? dl.mj)} />
                      <VyberJednotky s={s} dl={dl} onZmen={(mj) => zmenSucast(i, { ...s, mj })} />
                    </div>
                  )}
                  {s.mnozstvo.druh === 'hlavne' && <VyberJednotky s={s} dl={dl} onZmen={(mj) => zmenSucast(i, { ...s, mj })} />}
                  {/* kolo k25 (R8): počet na jednotku práce a „Iba pri voľbe“ variantu – jadro ich v materiáli k práci ráta */}
                  {(s.mnozstvo.druh === 'hlavne' || sVolbami || s.podmienka != null) && (
                    <Rozbalenie
                      nazov="Ďalšie možnosti"
                      popis={[s.mnozstvo.druh === 'hlavne' && 'počet na jednotku práce', (sVolbami || s.podmienka != null) && 'iba pri voľbe variantu'].filter(Boolean).join(' · ')}
                      predvolene={s.podmienka != null || (s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined)}
                      className="-mx-2"
                      triedaObsahu="grid gap-3 px-2 pt-1"
                      rz="dalsie-moznosti-sucasti"
                    >
                      {s.mnozstvo.druh === 'hlavne' && (
                        <PoleCisla
                          popis={`Počet na 1 ${mjL(praca?.mj ?? dl.mj)} práce`}
                          kladne
                          hodnota={s.mnozstvo.krat ?? '1'}
                          onZmen={(x) => x !== null && s.mnozstvo.druh === 'hlavne' && zmenSucast(i, { ...s, mnozstvo: nastavKrat(s.mnozstvo, x) })}
                          napoveda="Napríklad 2 m tesniacej pásky na 1 m práce. 1 = rovnaké ako množstvo práce."
                          jednotka={`${mjL(s.mj ?? dl.mj)} na ${mjL(praca?.mj ?? dl.mj)}`}
                          className="[&>.relative]:max-w-48"
                          rz="pocet-na-jednotku-prace"
                        />
                      )}
                      {(sVolbami || s.podmienka != null) && (
                        <div data-rz="iba-pri-volbe">
                          <PodmienkaVyskytuEditor
                            popis="Iba pri voľbe"
                            vzdy="Vždy"
                            hodnota={s.podmienka ?? null}
                            onZmen={(podmienka) => zmenSucast(i, podmienka === null ? bezPoli(s, 'podmienka') : { ...s, podmienka })}
                            dlazdica={dl}
                            rz="podmienka-sucasti"
                          />
                          <p className="mt-1 text-[13px] font-medium text-ink-2">Riadok sa ráta, iba keď je v materiáli zvolený takýto variant – napríklad penetrácia iba pri flexibilnom lepidle.</p>
                        </div>
                      )}
                    </Rozbalenie>
                  )}
                  <PodmienkaPraceEditor
                    popis="Iba keď"
                    hodnota={s.ak ?? null}
                    onZmen={(ak) => zmenSucast(i, { ...s, ak })}
                    praca={praca}
                    vzdy="Pri každej práci"
                    napoveda="Napríklad tvárnice iba pri murovanej priečke, sieťka iba keď ju stierkovanie má."
                    rz="iba-ked"
                  />
                  <div>
                    <Zaskrtni
                      popis="Pridá sa sám"
                      napoveda="Vypnutý riadok rozpočtár uvidí v „Ešte sa hodí“ a pridá ho jedným klikom."
                      checked={s.zapnuta}
                      onZmen={(zapnuta) => zmenSucast(i, { ...s, zapnuta })}
                    />
                    <Zaskrtni popis="Počet sa dá prepísať" napoveda="Rozpočtár zmení počet v zákazke (napríklad zakrývacie fólie); „prepočítať“ vráti výpočet." checked={s.upravitelna} onZmen={(upravitelna) => zmenSucast(i, { ...s, upravitelna })} />
                    <Zaskrtni
                      popis="Patrí medzi lepidlá, hmoty a farby"
                      napoveda="Rýchly štart „Iba lepidlá, hmoty a farby“ pridá iba takéto riadky."
                      checked={(s.znacky ?? []).includes('hmota')}
                      onZmen={(x) => zmenSucast(i, prepniHmotu(s, x))}
                      rz="hmota"
                    />
                  </div>
                  <Rozbalenie nazov="Názov riadku v rozpočte" triedaObsahu="pt-1">
                    <SablonaNazvu sablona={s.nazovRiadku} onZmen={(nazovRiadku) => zmenSucast(i, { ...s, nazovRiadku })} dlazdica={dl} texty={definicia.texty} nahradny={s.nazov} sMaterialom material={nazovMaterialu(s)} />
                  </Rozbalenie>
                </div>
              </RozbalovaciRiadok>
            </li>
          ))}
        </ol>
        <RiadokStavu hlasenie={oznam ? { druh: 'ok', text: oznam.text, akcia: { text: 'Vrátiť', onClick: () => (oznam.vratit(), setOznam(null)) } } : null} />
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Pole
            popis="Nový riadok materiálu"
            value={nazov}
            maxLength={120}
            placeholder="napr. Penetrácia"
            onChange={(e) => {
              setNazov(e.currentTarget.value)
              if (e.currentTarget.value.trim() !== '') setBezNazvu(false)
            }}
            chyba={bezNazvu ? CHYBA_NOVEHO_RIADKU : undefined}
            className="min-w-0 flex-1 basis-40"
            data-rz="novy-riadok"
          />
          <Button
            variant="pridat"
            size="md"
            onClick={() => {
              if (nazov.trim() === '') return setBezNazvu(true)
              const s = novyRiadokMaterialu(dl, nazov.trim(), praca)
              zmen({ ...dl, sucasti: [...dl.sucasti, s] })
              setOtvorena(s.id)
              setNazov('')
            }}
            data-rz="pridat-riadok"
          >
            + Pridať riadok materiálu
          </Button>
        </div>
      </Blok>
    </div>
  )
}

/** Jednotka riadku bez spotreby (pevný počet, ako práca). */
function VyberJednotky({ s, dl, onZmen }: { s: Sucast; dl: Dlazdica; onZmen: (mj: string | null) => void }) {
  const { data } = useEditor()
  return (
    <VyberPola popis="Jednotka" value={s.mj ?? ''} onChange={(e) => onZmen(e.currentTarget.value || null)}>
      <option value="">ako práca ({mjL(dl.mj)})</option>
      {data.jednotky
        .filter((j) => j.aktivna || j.znacka === s.mj)
        .map((j) => (
          <option key={j.znacka} value={j.znacka}>
            {mjL(j.znacka)}
          </option>
        ))}
    </VyberPola>
  )
}

/** Panel dlaždice → Odpočty: odpočet plôch iných výskytov v tej istej miestnosti (maľba bez farebnej steny a obkladu). */
export function OdpoctyDlazdice({ dl, zmen, def }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora }) {
  const cleny = dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny : []
  const sMiestnostami = vsetkyDlazdice(def)
    .map((x) => x.dlazdica)
    .filter((x) => x.mnozstvo.druh === 'miestnosti')
  const zmenOdpocet = (i: number, o: Odpocet) => zmen({ ...dl, odpocty: dl.odpocty.map((x, j) => (j === i ? o : x)) })
  if (dl.mnozstvo.druh !== 'miestnosti') {
    return (
      <Blok nadpis="Odpočty" rz="odpocty-dlazdice">
        <p className="text-sm font-medium text-ink-2">Odpočty majú iba dlaždice s množstvom z miestností.</p>
      </Blok>
    )
  }
  return (
    <div data-rz="odpocty-dlazdice">
      <Blok nadpis={`Odpočty (${dl.odpocty.length})`} popis="V tej istej miestnosti sa odpočíta plocha iných výskytov – napríklad biela maľba bez farebnej steny a bez obkladu. Odpočty idú v poradí, nikdy pod nulu.">
        {dl.odpocty.length === 0 && <p className="text-sm font-medium text-ink-2">Dlaždica nič neodpočítava.</p>}
        <ol className="grid gap-2" aria-label="Odpočty">
          {dl.odpocty.map((o, i) => {
            // nový odpočet je bez dlaždice (k22 C5) – časti jej plochy a podmienka výskytov až po výbere
            const bez = bezDlazdiceOdpoctu(o)
            const ina = bez ? undefined : (sMiestnostami.find((x) => x.id === o.odcitaj.dlazdica) ?? dl)
            const inaCleny = ina && ina.mnozstvo.druh === 'miestnosti' ? ina.mnozstvo.cleny : []
            return (
              <li key={i} className={RIADOK_PANELA} data-rz="odpocet">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 pt-2 text-sm font-bold text-ink">
                    {i + 1}. − {o.popis || 'odpočet'}
                  </p>
                  <TlacidlaRiadku
                    nazov={`odpočet ${o.popis || i + 1}`}
                    prvy={i === 0}
                    posledny={i === dl.odpocty.length - 1}
                    onPosun={(smer) => {
                      const odpocty = posunVZozname(dl.odpocty, i, smer)
                      if (odpocty) zmen({ ...dl, odpocty })
                    }}
                    onOdober={() => zmen({ ...dl, odpocty: dl.odpocty.filter((_, j) => j !== i) })}
                  />
                </div>
                <div className="mt-1 grid gap-3">
                  <VyberPola popis="Od čoho" value={o.clen} onChange={(e) => zmenOdpocet(i, { ...o, clen: e.currentTarget.value })}>
                    {cleny.map((c) => (
                      <option key={c.id} value={c.id}>
                        {nazovVeliciny(c.velicina)}
                      </option>
                    ))}
                  </VyberPola>
                  <PodmienkaVyskytuEditor popis="Pri výskytoch" vzdy="Pri všetkých" hodnota={o.ak} onZmen={(ak) => zmenOdpocet(i, { ...o, ak })} dlazdica={dl} />
                  <VyberPola
                    popis="Odpočítať plochu dlaždice"
                    value={o.odcitaj.dlazdica}
                    chyba={bez ? CHYBA_DLAZDICE_ODPOCTU : undefined}
                    onChange={(e) => {
                      // k22 B4: popis ide za dlaždicou, kým ho Admin sám neprepísal
                      const x = sMiestnostami.find((y) => y.id === e.currentTarget.value)
                      zmenOdpocet(i, zmenDlazdicuOdpoctu(o, x, ina))
                    }}
                    data-rz="dlazdica-odpoctu"
                  >
                    {bez && <option value="">— vyberte dlaždicu —</option>}
                    {sMiestnostami.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.id === dl.id ? `${x.nazov} (iné výskyty tejto dlaždice)` : x.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  {ina && (
                    <fieldset>
                      <legend className="text-sm font-bold text-ink">Ktoré časti jej plochy</legend>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {inaCleny.map((c) => {
                          const ma = o.odcitaj.cleny.includes(c.id)
                          return (
                            <label key={c.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola">
                              <input
                                type="checkbox"
                                checked={ma}
                                onChange={(e) => {
                                  const nove = e.currentTarget.checked ? [...o.odcitaj.cleny, c.id] : o.odcitaj.cleny.filter((x) => x !== c.id)
                                  if (nove.length > 0) zmenOdpocet(i, { ...o, odcitaj: { ...o.odcitaj, cleny: nove } })
                                }}
                              />
                              {nazovVeliciny(c.velicina)}
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>
                  )}
                  {ina && <PodmienkaVyskytuEditor popis="Z jej výskytov" vzdy="Zo všetkých" hodnota={o.odcitaj.ak} onZmen={(ak) => zmenOdpocet(i, { ...o, odcitaj: { ...o.odcitaj, ak } })} dlazdica={ina} />}
                  <Pole
                    popis="Popis v rozpise"
                    value={o.popis}
                    maxLength={60}
                    placeholder="napr. obklad"
                    onChange={(e) => zmenOdpocet(i, { ...o, popis: e.currentTarget.value })}
                    napoveda="V zákazke „− 13,52 obklad“ pri miestnosti. Kým ho neprepíšete, ide za vybranou dlaždicou."
                    data-rz="popis-odpoctu"
                  />
                </div>
              </li>
            )
          })}
        </ol>
        <Button
          variant="pridat"
          size="sm"
          className="mt-3"
          onClick={() => zmen({ ...dl, odpocty: [...dl.odpocty, novyOdpocet(dl)] })}
          data-rz="pridat-odpocet"
        >
          + Pridať odpočet
        </Button>
      </Blok>
    </div>
  )
}

/**
 * „Počet z množstva“ → **rezerva a dĺžka kusu** (05 soklové lišty, docs/KONFIGURATOR-PODLAHA.md §6.2 bod 4): „+ [5] %
 * rezerva“ a „jeden kus na [2,4] m“ s textom pred dĺžkou („lišta má“) – počet = nahor(množstvo + rezerva ÷ dĺžka kusu).
 * Prázdne pole = bez rezervy / bez delenia.
 */
function RezervaADlzka({
  p,
  mj,
  mjRiadku,
  zParametra = false,
  vseobecne = false,
  onZmen,
}: {
  p: Extract<PravidloSucasti, { druh: 'hlavne' }>
  mj: string
  mjRiadku: string
  /** súčasť s násobkom číselným parametrom (k17) – príklad s trasou namiesto líšt */
  zParametra?: boolean
  /** pod „Ďalšie možnosti“ pri ľubovoľnej dlaždici (kolo k25 R8) – príklad s balením namiesto líšt */
  vseobecne?: boolean
  onZmen: (p: Extract<PravidloSucasti, { druh: 'hlavne' }>) => void
}) {
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-xl bg-card-2 p-3" data-rz="rezerva-a-dlzka">
      <legend className="sr-only">Rezerva a dĺžka kusu</legend>
      <p className="text-[13px] font-medium text-ink-2">
        {zParametra
          ? `Nepovinné – napríklad konzoly: 5 m trasy + 10 % = 5,5 m, jedna konzola na 1,5 m → 4 ks. S dĺžkou kusu sa počet zaokrúhli nahor na celé ${mjL(mjRiadku)}.`
          : vseobecne
            ? `Nepovinné – napríklad systémová doska: 20 m² + 10 % = 22 m², jedno balenie na 2,4 m² → 10 balení. S deliteľom sa počet zaokrúhli nahor na celé ${mjL(mjRiadku)}.`
            : `Napríklad soklové lišty: obvod miestností 43,60 m + 5 % = 45,78 m, lišta má 2,4 m → 20 ks. Počet sa zaokrúhli nahor na celé ${mjL(mjRiadku)}.`}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <PoleCisla
          popis="Rezerva"
          hodnota={p.rezerva ?? null}
          prazdne
          placeholder="bez rezervy"
          jednotka="%"
          onZmen={(x) => onZmen(nastavHlavne(p, { rezerva: x }))}
          napoveda="Pripočíta sa k množstvu pred delením – na prerez a odpad."
          className="[&>.relative]:max-w-40"
          rz="rezerva-pravidla"
        />
        <PoleCisla
          popis="Jeden kus na"
          kladne
          hodnota={p.delitel ?? null}
          prazdne
          placeholder="bez delenia"
          jednotka={mjL(mj)}
          onZmen={(x) => onZmen(nastavHlavne(p, { delitel: x }))}
          napoveda={
            vseobecne
              ? `Na koľko ${mjL(mj)} vystačí jeden kus alebo balenie – napríklad doska na 2,4 m². Prázdne = riadok v ${mjL(mj)} bez delenia.`
              : `Dĺžka jedného kusu v ${mjL(mj)} – napríklad lišta má 2,4 m. Prázdne = riadok v ${mjL(mj)} bez delenia.`
          }
          className="[&>.relative]:max-w-40"
          rz="dlzka-kusu"
        />
      </div>
      {p.delitel !== undefined && (
        <Pole
          popis="Text pred dĺžkou (nepovinné)"
          value={p.textDelitela ?? ''}
          maxLength={60}
          placeholder="jeden kus na"
          onChange={(e) => onZmen(nastavHlavne(p, { textDelitela: e.currentTarget.value }))}
          napoveda="V zákazke: „20 ks – … · lišta má [2,4] m“."
          className="sm:max-w-sm"
          data-rz="text-dlzky"
        />
      )}
    </fieldset>
  )
}
