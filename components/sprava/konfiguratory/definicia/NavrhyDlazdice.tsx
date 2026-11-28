'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { textPodmienkyStavu } from '@/lib/sprava/definicia/texty'
import type { DefiniciaKonfiguratora, Dlazdica, Id, NavrhMiestnosti, PoznamkaVyskytu, Prepojenie, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { vyskytySPrepojenia } from '@/lib/kalkulacia/konfigurator/volby'
import {
  dlazdicePrepojenia,
  kymNiePridana,
  nastavKym,
  nastavMapovanie,
  nastavNavrhy,
  nastavOkrem,
  nastavPoznamky,
  novaPoznamka,
  novePrepojenie,
  novyNavrhMiestnosti,
  zmenZdrojPrepojenia,
} from '@/lib/sprava/definicia/formular'
import { ineNahladu, miestnostiNahladu, nahladNavrhu, textPredpokladu, uvodNahladu } from '@/lib/sprava/definicia/nahlad'
import { bezPoli, frazyZTextu, posunVZozname, sFrazami, vsetkyDlazdice, znackyPravidiel } from '@/lib/sprava/definicia/upravy'
import { useEditor } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { Blok, PoleZnaciek, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'
import { zname } from './ZakladDlazdice'

/**
 * Panel dlaždice → **Návrhy** (05 Podlaha, docs/KONFIGURATOR-PODLAHA.md §6.2 body 6 – 8): tiché čipy „Naraz:“ v bloku
 * podlahy (text, výber miestností s „okrem“ alebo podľa prepojenia, slová pre agenta) s náhľadom nad šablónou
 * miestností, návrh z iného konfigurátora (konfigurátor, dlaždica a parameter tam, tabuľka mapovania volieb, veta
 * a tlačidlo pásu, frázy agenta) s predpokladom, z čoho náhľad vychádza, a vety v bloku podľa voľby („kým nie je
 * pridaná …“). Všetko ľudskou rečou, ukladá sa s dlaždicou.
 */
export function NavrhyDlazdice({ dl, zmen, def }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora }) {
  const { data } = useEditor()
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, def), [data.sablonaMiestnosti, def])
  const ine = useMemo(() => data.ine.filter((x) => x.kod !== def.modulKod), [data.ine, def.modulKod])
  const nahlad = useMemo(() => ineNahladu(def, ine, miestnosti, data.vypocet), [def, ine, miestnosti, data.vypocet])
  return (
    <div data-rz="navrhy-dlazdice">
      <NavrhyNaraz dl={dl} zmen={zmen} def={def} miestnosti={miestnosti} ine={nahlad.ine} />
      <PrepojenieEditor dl={dl} zmen={zmen} ine={ine} predpoklad={nahlad.predpoklady.find((p) => p.modul === dl.prepojenie?.modul) ?? null} miestnosti={miestnosti} stavIne={nahlad.ine} />
      <PoznamkyEditor dl={dl} zmen={zmen} def={def} />
    </div>
  )
}

/** Slová alebo frázy pre agenta oddelené čiarkou – uložia sa normalizované po opustení poľa. */
function PoleFraz({ popis, hodnota, onZmen, napoveda, max = 120, rz }: { popis: string; hodnota: readonly string[]; onZmen: (f: string[]) => void; napoveda: string; max?: number; rz?: string }) {
  const [text, setText] = useState(hodnota.join(', '))
  const [posledna, setPosledna] = useState(hodnota)
  if (posledna !== hodnota) {
    setPosledna(hodnota)
    if (frazyZTextu(text, max).join('|') !== hodnota.join('|')) setText(hodnota.join(', '))
  }
  return (
    <Pole
      popis={popis}
      value={text}
      maxLength={600}
      placeholder="napr. izby, izieb"
      onChange={(e) => setText(e.currentTarget.value)}
      onBlur={() => onZmen(frazyZTextu(text, max))}
      napoveda={napoveda}
      data-rz={rz}
    />
  )
}

type VyberNavrhu = NavrhMiestnosti['vyber']
const DRUHY_NAVRHU: { druh: 'soZnackou' | 'bezZnaciek' | 'vsetky' | 'podlaPrepojenia'; nazov: string }[] = [
  { druh: 'soZnackou', nazov: 'Miestnosti so značkou' },
  { druh: 'bezZnaciek', nazov: 'Miestnosti bez značiek' },
  { druh: 'vsetky', nazov: 'Všetky miestnosti' },
  { druh: 'podlaPrepojenia', nazov: 'Ako v návrhu z iného konfigurátora' },
]

function NavrhyNaraz({ dl, zmen, def, miestnosti, ine }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora; miestnosti: Parameters<typeof nahladNavrhu>[2]['miestnosti']; ine: Parameters<typeof nahladNavrhu>[2]['ine'] }) {
  const { data } = useEditor()
  const navrhy = dl.navrhyMiestnosti ?? []
  const znacky = zname(def, data.sablonaMiestnosti)
  const zmenNavrh = (i: number, n: NavrhMiestnosti) => zmen(nastavNavrhy(dl, navrhy.map((x, j) => (j === i ? n : x))))
  const vyber = (n: NavrhMiestnosti, druh: (typeof DRUHY_NAVRHU)[number]['druh']): VyberNavrhu => {
    if (druh === 'vsetky' || druh === 'podlaPrepojenia') return { druh }
    const z = 'znacky' in n.vyber ? n.vyber.znacky : [znacky.includes('izba') ? 'izba' : (znacky[0] ?? 'izba')]
    return druh === 'soZnackou' ? { druh, znacky: z } : { druh: 'bezZnaciek', znacky: z }
  }
  return (
    <Blok
      nadpis={`Naraz: – návrhy miestností (${navrhy.length})`}
      popis="Tiché čipy v bloku podlahy („Izby · 3“) – ťuk dá podlahu do všetkých tých miestností naraz (aj ich presunie z inej podlahy)."
      rz="navrhy-naraz"
    >
      {navrhy.length === 0 && <p className="text-sm font-medium text-ink-2">Dlaždica zatiaľ nemá návrhy – rozpočtár ťuká miestnosti po jednej.</p>}
      <ol className="grid gap-2" aria-label="Návrhy Naraz">
        {navrhy.map((n, i) => {
          const v = nahladNavrhu(dl, n, { miestnosti, ine })
          return (
            <li key={n.id} className={RIADOK_PANELA} data-navrh={n.text}>
              <div className="flex items-end gap-1">
                <Pole popis={`${i + 1}. text čipu`} value={n.text} maxLength={80} onChange={(e) => zmenNavrh(i, { ...n, text: e.currentTarget.value })} className="min-w-0 flex-1" data-rz="text-navrhu" />
                <TlacidlaRiadku
                  nazov={`návrh ${n.text}`}
                  prvy={i === 0}
                  posledny={i === navrhy.length - 1}
                  onPosun={(smer) => {
                    const x = posunVZozname(navrhy, i, smer)
                    if (x) zmen(nastavNavrhy(dl, x))
                  }}
                  onOdober={() => zmen(nastavNavrhy(dl, navrhy.filter((_, j) => j !== i)))}
                />
              </div>
              <div className="mt-2 grid gap-2">
                <VyberPola popis="Ktoré miestnosti" value={n.vyber.druh} onChange={(e) => zmenNavrh(i, { ...n, vyber: vyber(n, e.currentTarget.value as (typeof DRUHY_NAVRHU)[number]['druh']) })} data-rz="vyber-navrhu">
                  {DRUHY_NAVRHU.filter((x) => x.druh !== 'podlaPrepojenia' || dl.prepojenie || n.vyber.druh === 'podlaPrepojenia').map((x) => (
                    <option key={x.druh} value={x.druh}>
                      {x.nazov}
                    </option>
                  ))}
                </VyberPola>
                {n.vyber.druh !== 'podlaPrepojenia' && n.vyber.druh !== 'vsetky' && (
                  <ZnackyVyberu vyber={n.vyber as Extract<VyberMiestnosti, { druh: 'soZnackou' | 'bezZnaciek' }>} navrhy={znacky} onZmen={(x) => zmenNavrh(i, { ...n, vyber: x })} />
                )}
                <PoleFraz
                  popis="Slová pre agenta (nepovinné)"
                  hodnota={n.slova ?? []}
                  onZmen={(f) => zmenNavrh(i, sFrazami(n, 'slova', f))}
                  max={80}
                  napoveda="Tvary, ktorými ho rozpočtár povie agentovi – „pridaj laminát do izieb“. Oddeľte čiarkou; agent porovnáva bez diakritiky."
                />
                <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="nahlad-navrhu">
                  {uvodNahladu(data.sablonaMiestnosti, miestnosti.length)}: <strong className="font-bold text-ink">{v.text}</strong>
                </p>
              </div>
            </li>
          )
        })}
      </ol>
      {navrhy.length < 10 && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => zmen(nastavNavrhy(dl, [...navrhy, novyNavrhMiestnosti(dl, znacky)]))} data-rz="pridat-navrh">
          + Pridať návrh
        </Button>
      )}
    </Blok>
  )
}

/** Značky výberu miestností: „aspoň jedna z“ a „okrem“ (pri „so značkou“), alebo „bez týchto“. */
function ZnackyVyberu({ vyber, navrhy, onZmen }: { vyber: Extract<VyberMiestnosti, { druh: 'soZnackou' | 'bezZnaciek' }>; navrhy: readonly string[]; onZmen: (v: VyberMiestnosti) => void }) {
  return (
    <>
      <PoleZnaciek
        popis={vyber.druh === 'soZnackou' ? 'Aspoň jedna z týchto značiek' : 'Bez týchto značiek'}
        znacky={vyber.znacky}
        navrhy={navrhy}
        onZmen={(z) => onZmen({ ...vyber, znacky: z.length ? z : vyber.znacky })}
        napoveda="Značky má miestnosť zo šablóny (Správa › Jednotky a miestnosti) – napríklad izba, mokra, kuchyna."
      />
      {vyber.druh === 'soZnackou' && (
        <PoleZnaciek
          popis="Okrem miestností so značkou"
          znacky={vyber.okrem ?? []}
          navrhy={navrhy}
          onZmen={(z) => onZmen(nastavOkrem(vyber, z))}
          napoveda="Napríklad izby bez kúpeľne a kuchyne: izba okrem mokra, kuchyna."
          rz="okrem"
        />
      )}
    </>
  )
}

function PrepojenieEditor({
  dl,
  zmen,
  ine,
  predpoklad,
  miestnosti,
  stavIne,
}: {
  dl: Dlazdica
  zmen: (dl: Dlazdica) => void
  ine: readonly { kod: string; nazov: string; definicia: DefiniciaKonfiguratora }[]
  predpoklad: ReturnType<typeof ineNahladu>['predpoklady'][number] | null
  miestnosti: Parameters<typeof nahladNavrhu>[2]['miestnosti']
  stavIne: Parameters<typeof nahladNavrhu>[2]['ine']
}) {
  const pr = dl.prepojenie
  const moznosti = ine.filter((x) => dlazdicePrepojenia(x.definicia).length > 0)
  const ina = pr ? ine.find((x) => x.kod === pr.modul) : undefined
  const tamDlazdice = ina ? dlazdicePrepojenia(ina.definicia) : []
  const tam = pr ? tamDlazdice.find((x) => x.dlazdica.id === pr.dlazdica) : undefined
  const podla = tam?.parametre.find((p) => p.id === pr?.podla)
  const cenove = dl.parametre.filter((p) => p.typ === 'cena')
  const tu = pr ? dl.parametre.find((p) => p.id === pr.parameter) : undefined
  const volbyTu = tu && 'volby' in tu ? tu.volby : []
  const nastav = (x: Prepojenie) => zmen({ ...dl, prepojenie: x })
  const skupiny = useMemo(() => (pr ? vyskytySPrepojenia(dl, stavIne, miestnosti) : []), [pr, dl, stavIne, miestnosti])
  const nazvy = new Map(miestnosti.map((m) => [m.kod, m.nazov || m.kod]))
  return (
    <Blok nadpis="Návrh z iného konfigurátora" popis="Keď sa v inom konfigurátore robí podobná práca (pokládka plávajúcej podlahy), rozpočtár dostane pás s návrhom tých istých miestností jedným klikom. Riadky od neho nezávisia." rz="prepojenie">
      <Zaskrtni
        popis="Navrhnúť podľa iného konfigurátora"
        napoveda={moznosti.length === 0 && !pr ? 'Žiadny iný konfigurátor nemá dlaždicu s miestnosťami a voľbami – nie je z čoho navrhovať.' : 'Napríklad pokládka v Stavbe – práca: kde sa kladie laminát, tam sa navrhne laminát.'}
        checked={pr !== undefined}
        onZmen={(x) => {
          if (!x) return zmen(bezPoli(dl, 'prepojenie'))
          const nove = moznosti[0] ? novePrepojenie(dl, moznosti[0]) : null
          if (nove) zmen({ ...dl, prepojenie: nove })
        }}
        rz="prepojenie-zaskrtnutie"
      />
      {pr && (
        <div className="mt-1 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <VyberPola
              popis="Konfigurátor"
              value={pr.modul}
              onChange={(e) => {
                const x = moznosti.find((y) => y.kod === e.currentTarget.value)
                const nove = x ? novePrepojenie(dl, x) : null
                if (nove) nastav({ ...nove, veta: pr.veta, tlacidlo: pr.tlacidlo, ...(pr.frazy ? { frazy: pr.frazy } : {}) })
              }}
              data-rz="prepojenie-konfigurator"
            >
              {!ina && <option value={pr.modul}>konfigurátor, ktorý už nie je</option>}
              {moznosti.map((x) => (
                <option key={x.kod} value={x.kod}>
                  {x.nazov}
                </option>
              ))}
            </VyberPola>
            <VyberPola popis="Práca tam" value={pr.dlazdica} onChange={(e) => ina && nastav(zmenZdrojPrepojenia(pr, dl, ina.definicia, e.currentTarget.value))} data-rz="prepojenie-dlazdica">
              {!tam && <option value={pr.dlazdica}>dlaždica, ktorá už nie je</option>}
              {tamDlazdice.map((x) => (
                <option key={x.dlazdica.id} value={x.dlazdica.id}>
                  {x.dlazdica.nazov}
                </option>
              ))}
            </VyberPola>
            <VyberPola popis="Podľa voľby tam" value={pr.podla} onChange={(e) => ina && nastav(zmenZdrojPrepojenia(pr, dl, ina.definicia, pr.dlazdica, e.currentTarget.value))} napoveda="Napríklad typ podlahy – laminát, vinyl, drevená.">
              {!podla && <option value={pr.podla}>parameter, ktorý už nie je</option>}
              {(tam?.parametre ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nazov}
                </option>
              ))}
            </VyberPola>
            <VyberPola popis="Čo sa navrhne tu" value={pr.parameter} onChange={(e) => nastav({ ...pr, parameter: e.currentTarget.value, volby: {}, inak: null })} napoveda="Parameter s kartami (výrobok).">
              {!tu && <option value={pr.parameter}>parameter, ktorý už nie je</option>}
              {cenove.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nazov}
                </option>
              ))}
            </VyberPola>
          </div>
          <fieldset className="min-w-0" data-rz="mapovanie-prepojenia">
            <legend className="text-sm font-bold text-ink">Čo sa navrhne pri ktorej voľbe</legend>
            <p className="mt-0.5 text-[13px] font-medium text-ink-2">Vľavo voľba v {ina ? `konfigurátore ${ina.nazov}` : 'inom konfigurátore'}, vpravo karta, ktorá sa navrhne tu.</p>
            <ul className="mt-2 grid gap-2">
              {(podla?.volby ?? []).map((v) => (
                <li key={v.id} className="grid items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] sm:gap-3" data-tam={v.nazov}>
                  <span className="text-sm font-bold text-ink">{v.nazov}</span>
                  <span aria-hidden="true" className="hidden text-ink-2 sm:block">
                    →
                  </span>
                  <VyberPola popis={`Pri voľbe ${v.nazov} navrhnúť`} value={pr.volby[v.id] ?? ''} onChange={(e) => nastav(nastavMapovanie(pr, v.id, e.currentTarget.value || null))} className="[&>label]:sr-only">
                    <option value="">nenavrhovať</option>
                    {volbyTu.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nazov}
                      </option>
                    ))}
                  </VyberPola>
                </li>
              ))}
              <li className="grid items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] sm:gap-3" data-tam="ine">
                <span className="text-sm font-bold text-ink">Iné (vlastná voľba v zákazke)</span>
                <span aria-hidden="true" className="hidden text-ink-2 sm:block">
                  →
                </span>
                <VyberPola popis="Pri inej voľbe navrhnúť" value={pr.inak ?? ''} onChange={(e) => nastav({ ...pr, inak: e.currentTarget.value || null })} className="[&>label]:sr-only">
                  <option value="">nenavrhovať</option>
                  {volbyTu.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nazov}
                    </option>
                  ))}
                </VyberPola>
              </li>
            </ul>
          </fieldset>
          <Pole popis="Veta v páse návrhu" value={pr.veta} maxLength={200} onChange={(e) => nastav({ ...pr, veta: e.currentTarget.value })} napoveda="V zákazke: „<veta> v miestnostiach Obývačka, Spálňa … (53,24 m²).“" data-rz="veta-prepojenia" />
          <Pole
            popis="Text tlačidla"
            value={pr.tlacidlo}
            maxLength={80}
            onChange={(e) => nastav({ ...pr, tlacidlo: e.currentTarget.value })}
            napoveda="„{volby}“ nahradia krátke názvy navrhnutých kariet – „Laminát do tých istých miestností“."
            data-rz="tlacidlo-prepojenia"
          />
          <PoleFraz
            popis="Frázy pre agenta (nepovinné)"
            hodnota={pr.frazy ?? []}
            onZmen={(f) => nastav(sFrazami(pr, 'frazy', f))}
            napoveda="Napríklad „podlaha ako pokládka“ – agent vtedy spraví to isté ako tlačidlo. Oddeľte čiarkou."
          />
          <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="nahlad-prepojenia">
            {predpoklad ? textPredpokladu(predpoklad) : 'Náhľad sa ukáže, keď iný konfigurátor bude mať vybranú dlaždicu.'}
            {skupiny.length > 0 && (
              <>
                {' '}
                Navrhne sa:{' '}
                <strong className="font-bold text-ink">
                  {skupiny.map((g) => `${volbyTu.find((x) => x.id === g.volba)?.nazov ?? 'karta, ktorá už nie je'} – ${g.kody.map((k) => nazvy.get(k) ?? k).join(', ')}`).join('; ')}
                </strong>
                .
              </>
            )}
            {predpoklad && skupiny.length === 0 && ' Pri tejto voľbe sa nenavrhne nič – skontrolujte tabuľku vyššie.'}
          </p>
        </div>
      )}
    </Blok>
  )
}

function PoznamkyEditor({ dl, zmen, def }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora }) {
  const poznamky = dl.poznamky ?? []
  // značka voľby v podmienke ľudsky: „podlozka = karty so zaškrtnutím Ráta sa do Podložka pod podlahu“
  const pravidla = dl.parametre.filter((p) => p.typ === 'cena').flatMap((p) => znackyPravidiel(def, dl, p.id))
  const ine = vsetkyDlazdice(def).filter((m) => m.dlazdica.id !== dl.id)
  const zmenPoznamku = (i: number, p: PoznamkaVyskytu) => zmen(nastavPoznamky(dl, poznamky.map((x, j) => (j === i ? p : x))))
  const nova = novaPoznamka(dl)
  return (
    <Blok nadpis={`Vety v bloku (${poznamky.length})`} popis="Tichá veta v bloku podlahy podľa jej voľby – napríklad pri lamináte „Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.“" rz="vety-v-bloku">
      {poznamky.length === 0 && <p className="text-sm font-medium text-ink-2">Dlaždica nemá vety v bloku.</p>}
      <ol className="grid gap-2" aria-label="Vety v bloku">
        {poznamky.map((p, i) => {
          const kym = kymNiePridana(p)
          return (
            <li key={i} className={RIADOK_PANELA} data-rz="veta-v-bloku">
              <div className="flex items-end gap-1">
                <Pole popis={`${i + 1}. veta`} value={p.text} maxLength={200} onChange={(e) => zmenPoznamku(i, { ...p, text: e.currentTarget.value })} className="min-w-0 flex-1" />
                <TlacidlaRiadku
                  nazov={`vetu ${i + 1}`}
                  prvy={i === 0}
                  posledny={i === poznamky.length - 1}
                  onPosun={(smer) => {
                    const x = posunVZozname(poznamky, i, smer)
                    if (x) zmen(nastavPoznamky(dl, x))
                  }}
                  onOdober={() => zmen(nastavPoznamky(dl, poznamky.filter((_, j) => j !== i)))}
                />
              </div>
              <div className="mt-2 grid gap-2">
                <PodmienkaVyskytuEditor popis="Pri voľbe" hodnota={p.ak ?? null} onZmen={(ak) => ak && zmenPoznamku(i, { ...p, ak })} dlazdica={dl} povinna rz="podmienka-vety" />
                {pravidla.length > 0 && (
                  <p className="text-[13px] font-medium text-ink-2">{pravidla.map((r) => `Značka ${r.znacka} = karty so zaškrtnutím „Ráta sa do ${r.dlazdica}“.`).join(' ')}</p>
                )}
                {kym === null ? (
                  <div className="rounded-xl bg-card-2 p-3">
                    <p className="text-sm font-medium text-ink">Ukáže sa, kým {p.kym ? textPodmienkyStavu(def, p.kym) : ''}.</p>
                    <Button variant="quiet" size="sm" onClick={() => zmenPoznamku(i, nastavKym(p, null))}>
                      Ukazovať stále
                    </Button>
                  </div>
                ) : (
                  <VyberPola popis="Ukázať" value={kym ?? ''} onChange={(e) => zmenPoznamku(i, nastavKym(p, (e.currentTarget.value as Id) || null))} data-rz="kym-vety">
                    <option value="">stále</option>
                    {ine.map((m) => (
                      <option key={m.dlazdica.id} value={m.dlazdica.id}>
                        kým nie je pridaná {m.dlazdica.nazov}
                      </option>
                    ))}
                  </VyberPola>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {nova && poznamky.length < 10 && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => zmen(nastavPoznamky(dl, [...poznamky, nova]))} data-rz="pridat-vetu">
          + Pridať vetu
        </Button>
      )}
    </Blok>
  )
}
