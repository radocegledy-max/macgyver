'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { textPodmienkyStavu, ukazkaTlacidlaNavrhu, ZASTUPNY_VOLBY } from '@/lib/sprava/definicia/texty'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, NavrhMiestnosti, PoznamkaVyskytu, Prepojenie, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { BEZ_VOLBY, vyskytySPrepojenia } from '@/lib/kalkulacia/konfigurator/volby'
import { kymNiePridana, nastavKym, nastavMapovanie, nastavNavrhy, nastavOkrem, nastavPoznamky, novaPoznamka, novyNavrhMiestnosti, zmenZdrojPrepojenia } from '@/lib/sprava/definicia/formular'
import {
  dlazdiceTam,
  hodnotaMapovania,
  maPoliaK17,
  nastavKedyVety,
  nastavMapovanieVolby,
  nastavOdkazVety,
  nastavParameterTu,
  nastavPevnyParameter,
  nastavPodla,
  nastavPodlaMiestnosti,
  novaVetaVzdy,
  parametreTu,
  prazdnePrepojenie,
  prepojenieNaVec,
  vetaIdeZaVyberom,
  vetaPrepojenia,
  zmenDlazdicuTam,
  zmenKonfiguratorPrepojenia,
} from '@/lib/sprava/definicia/k17'
import { CHYBA_KONFIGURATORA_NAVRHU, CHYBA_VETY_NAVRHU, chybaVeciNavrhu } from '@/lib/sprava/definicia/chyby'
import { ineNahladu, miestnostiNahladu, nahladNavrhu, predpokladPrepojenia, textPredpokladu, uvodNahladu } from '@/lib/sprava/definicia/nahlad'
import { bezPoli, posunVZozname, sFrazami, vsetkyDlazdice, znackyPravidiel } from '@/lib/sprava/definicia/upravy'
import type { ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import { MODULY } from '@/lib/moduly'
import { useEditor, useMenoZnacky } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { Blok, PoleCisla, PoleFraz, PoleZnaciek, RadaOkrem, RadaZnaciek, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'
import { zname } from './ZakladDlazdice'

/**
 * Panel dlaždice → **Návrhy** (05 Podlaha, docs/KONFIGURATOR-PODLAHA.md §6.2 body 6 – 8; kolo k17 U4, U15, U22):
 * tiché čipy „Naraz:“ v bloku (iba dlaždica z miestností – text, výber miestností s „okrem“ alebo podľa prepojenia,
 * slová pre agenta) s náhľadom nad šablónou miestností, návrh z iného konfigurátora (konfigurátor, dlaždica a parameter
 * tam, tabuľka mapovania volieb s „nenavrhovať“, pri veciach aj vec bez voľby, voľba podľa značky miestnosti a pevné
 * voľby navrhnutých vecí, veta a tlačidlo pásu, frázy agenta) s predpokladom, z čoho náhľad vychádza, a vety v bloku
 * (podľa voľby alebo vždy, s odkazom na iný konfigurátor, „kým nie je pridaná …“). Všetko ľudskou rečou, ukladá sa
 * s dlaždicou.
 */
export function NavrhyDlazdice({ dl, zmen, def }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora }) {
  const { data } = useEditor()
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, def), [data.sablonaMiestnosti, def])
  const ine = useMemo(() => data.ine.filter((x) => x.kod !== def.modulKod), [data.ine, def.modulKod])
  const nahlad = useMemo(() => ineNahladu(def, ine, miestnosti, data.vypocet), [def, ine, miestnosti, data.vypocet])
  // k17: veci a plochy práce majú prepojenie s novými voľbami; „Naraz:“ ostáva pri dlaždici z miestností
  const k17 = maPoliaK17(def) || dl.mnozstvo.druh !== 'miestnosti'
  return (
    <div data-rz="navrhy-dlazdice">
      {(dl.mnozstvo.druh === 'miestnosti' || dl.navrhyMiestnosti !== undefined) && <NavrhyNaraz dl={dl} zmen={zmen} def={def} miestnosti={miestnosti} ine={nahlad.ine} />}
      <PrepojenieEditor dl={dl} zmen={zmen} def={def} ine={ine} predpoklad={predpokladPrepojenia(nahlad.predpoklady, dl.prepojenie)} miestnosti={miestnosti} stavIne={nahlad.ine} k17={k17} />
      <PoznamkyEditor dl={dl} zmen={zmen} def={def} k17={k17} />
    </div>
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
      popis="Tiché čipy v bloku výskytu („Izby · 3“) – ťuk dá výskyt do všetkých tých miestností naraz (aj ich presunie z iného výskytu tej istej dlaždice)."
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
        napoveda={<RadaZnaciek navrhy={navrhy} priklady={['izba', 'mokra', 'kuchyna']} />}
      />
      {vyber.druh === 'soZnackou' && (
        <PoleZnaciek
          popis="Okrem miestností so značkou"
          znacky={vyber.okrem ?? []}
          navrhy={navrhy}
          onZmen={(z) => onZmen(nastavOkrem(vyber, z))}
          napoveda={<RadaOkrem />}
          rz="okrem"
        />
      )}
    </>
  )
}

function PrepojenieEditor({
  dl,
  zmen,
  def,
  ine,
  predpoklad,
  miestnosti,
  stavIne,
  k17,
}: {
  dl: Dlazdica
  zmen: (dl: Dlazdica) => void
  def: DefiniciaKonfiguratora
  ine: readonly ZdrojDefinicieSpravy[]
  predpoklad: ReturnType<typeof ineNahladu>['predpoklady'][number] | null
  miestnosti: Parameters<typeof nahladNavrhu>[2]['miestnosti']
  stavIne: Parameters<typeof nahladNavrhu>[2]['ine']
  /** nové voľby kola k17 (vec bez voľby, „ako ostatné“, podľa značky, pevné voľby) – 05 ich nevidí */
  k17: boolean
}) {
  const { data } = useEditor()
  const pr = dl.prepojenie
  const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
  const moznosti = ine.filter((x) => dlazdiceTam(dl, x).length > 0)
  const ina = pr ? ine.find((x) => x.kod === pr.modul) : undefined
  const tamDlazdice = ina ? dlazdiceTam(dl, ina) : []
  const tam = pr ? tamDlazdice.find((x) => x.dlazdica.id === pr.dlazdica) : undefined
  const podla = tam?.parametre.find((p) => p.id === pr?.podla)
  const moznostiTu = parametreTu(dl)
  const tu = pr?.parameter !== undefined ? dl.parametre.find((p) => p.id === pr.parameter) : undefined
  const volbyTu = tu && 'volby' in tu ? tu.volby : []
  const nastav = (x: Prepojenie) => zmen({ ...dl, prepojenie: x })
  // k24 b-A1: konfigurátor a vec tam vyberá Admin (nič predoznačené), veta pásu ide za výberom, kým ju neprepíše
  const vybrane = pr !== undefined && pr.modul !== '' && pr.dlazdica !== ''
  const praca = dl.mnozstvo.druh === 'miestnosti'
  const skupiny = useMemo(() => (pr ? vyskytySPrepojenia(dl, stavIne, miestnosti) : []), [pr, dl, stavIne, miestnosti])
  const nazvy = new Map(miestnosti.map((m) => [m.kod, m.nazov || m.kod]))
  const sOstatnymi = pr !== undefined && (pr.inak !== null || pr.podlaMiestnosti !== undefined)
  const znacky = zname(def, data.sablonaMiestnosti)
  const nazovVolby = (id: Id) => (id === BEZ_VOLBY ? dl.nazov : (volbyTu.find((x) => x.id === id)?.nazov ?? 'voľba, ktorá už nie je'))
  return (
    <Blok
      nadpis="Návrh z iného konfigurátora"
      popis={
        vec
          ? 'Keď je vec už v inom konfigurátore (umývadlo v Zdravotechnike, svetlo v Elektroinštalácii), rozpočtár dostane pás s návrhom tých istých miestností jedným klikom. Riadky od neho nezávisia.'
          : 'Keď sa v inom konfigurátore robí podobná práca (pokládka plávajúcej podlahy), rozpočtár dostane pás s návrhom tých istých miestností jedným klikom. Riadky od neho nezávisia.'
      }
      rz="prepojenie"
    >
      <Zaskrtni
        popis="Navrhnúť podľa iného konfigurátora"
        napoveda={
          moznosti.length === 0 && !pr
            ? vec
              ? 'Žiadny iný konfigurátor nemá vec ani kusy – nie je z čoho navrhovať.'
              : dl.mnozstvo.druh === 'plochyPrace'
                ? 'Práca, z ktorej plôch sa ráta, v Správe nie je – nie je z čoho navrhovať.'
                : 'Žiadny iný konfigurátor nemá dlaždicu s miestnosťami a voľbami – nie je z čoho navrhovať.'
            : vec
              ? 'Napríklad umývadlá v Zdravotechnike: kde je umývadlo, tam sa navrhne aj tu – s voľbou podľa voľby tam.'
              : 'Napríklad pokládka v Stavbe – práca: kde sa kladie laminát, tam sa navrhne laminát.'
        }
        checked={pr !== undefined}
        onZmen={(x) => {
          if (!x) return zmen(bezPoli(dl, 'prepojenie'))
          if (moznosti.length > 0) zmen({ ...dl, prepojenie: prazdnePrepojenie(dl) })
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
                if (x && x.kod !== pr.modul) nastav(zmenKonfiguratorPrepojenia(pr, x.kod, ine))
              }}
              chyba={pr.modul === '' ? CHYBA_KONFIGURATORA_NAVRHU : undefined}
              data-rz="prepojenie-konfigurator"
            >
              {pr.modul === '' && <option value="">— vyberte konfigurátor —</option>}
              {!ina && pr.modul !== '' && <option value={pr.modul}>konfigurátor, ktorý už nie je</option>}
              {moznosti.map((x) => (
                <option key={x.kod} value={x.kod}>
                  {x.nazov}
                </option>
              ))}
            </VyberPola>
            {pr.modul !== '' && (
              <VyberPola
                popis={vec ? 'Vec tam' : 'Práca tam'}
                value={pr.dlazdica}
                onChange={(e) => {
                  if (!ina) return
                  const id = e.currentTarget.value
                  const t = tamDlazdice.find((x) => x.dlazdica.id === id)
                  if (!t) return
                  // prvý výber veci: návrh ako doteraz pri tejto veci; ďalší: parameter tu ostáva, mapovanie sa prepočíta
                  if (pr.dlazdica === '') {
                    const p = prepojenieNaVec(dl, pr, ina, id, ine)
                    if (p) nastav(p)
                    return
                  }
                  const x = dl.mnozstvo.druh === 'miestnosti' ? zmenZdrojPrepojenia(pr, dl, ina.definicia, id) : zmenDlazdicuTam(pr, dl, t)
                  nastav(vetaIdeZaVyberom(pr, ine) ? { ...x, veta: vetaPrepojenia(ina.nazov, t.dlazdica.nazov, praca) } : x)
                }}
                chyba={pr.dlazdica === '' ? chybaVeciNavrhu(vec) : undefined}
                data-rz="prepojenie-dlazdica"
              >
                {pr.dlazdica === '' && <option value="">{vec ? '— vyberte vec —' : '— vyberte prácu —'}</option>}
                {!tam && pr.dlazdica !== '' && <option value={pr.dlazdica}>dlaždica, ktorá už nie je</option>}
                {tamDlazdice.map((x) => (
                  <option key={x.dlazdica.id} value={x.dlazdica.id}>
                    {x.dlazdica.nazov}
                  </option>
                ))}
              </VyberPola>
            )}
            {vybrane && (pr.parameter !== undefined || !k17) && (
              <VyberPola
                popis="Podľa voľby tam"
                value={pr.podla ?? ''}
                onChange={(e) => {
                  const x = e.currentTarget.value
                  if (k17) nastav(nastavPodla(pr, dl, tam, x || null))
                  else if (ina) nastav(zmenZdrojPrepojenia(pr, dl, ina.definicia, pr.dlazdica, x))
                }}
                napoveda={vec ? 'Napríklad batéria umývadla – stojanková, podomietková. „–“ = voľba tam sa neberie (rozhodne miestnosť alebo „ostatné“).' : 'Napríklad typ podlahy – laminát, vinyl, drevená.'}
                data-rz="prepojenie-podla"
              >
                {pr.podla !== undefined && !podla && <option value={pr.podla}>parameter, ktorý už nie je</option>}
                {k17 && <option value="">– (voľba tam sa neberie)</option>}
                {(tam?.parametre ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nazov}
                  </option>
                ))}
              </VyberPola>
            )}
            {vybrane && (
              <VyberPola
                popis="Čo sa navrhne tu"
                value={pr.parameter ?? ''}
                onChange={(e) => {
                  const x = e.currentTarget.value
                  if (k17) nastav(nastavParameterTu(pr, dl, x || null))
                  else nastav({ ...pr, parameter: x, volby: {}, inak: null })
                }}
                napoveda={vec ? 'Parameter s voľbami veci (typ, výrobok) – alebo nič, keď vec voľbu nemá (vešiak).' : 'Parameter s kartami (výrobok).'}
                data-rz="prepojenie-parameter"
              >
                {pr.parameter !== undefined && !tu && <option value={pr.parameter}>parameter, ktorý už nie je</option>}
                {k17 && vec && <option value="">nič – vec bez voľby</option>}
                {(k17 ? moznostiTu : dl.parametre.filter((p) => p.typ === 'cena')).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nazov}
                  </option>
                ))}
              </VyberPola>
            )}
          </div>
          {!vybrane ? null : pr.parameter === undefined ? (
            <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="bez-parametra">
              Navrhne sa každá vec tam – do tej istej miestnosti, s voľbami ako pri pridaní.
            </p>
          ) : (
            <fieldset className="min-w-0" data-rz="mapovanie-prepojenia">
              <legend className="text-sm font-bold text-ink">Čo sa navrhne pri ktorej voľbe</legend>
              <p className="mt-0.5 text-[13px] font-medium text-ink-2">
                Vľavo voľba v {ina ? `konfigurátore ${ina.nazov}` : 'inom konfigurátore'}, vpravo {dl.kartyVolieb ? 'karta' : 'voľba'}, ktorá sa navrhne tu.
              </p>
              <ul className="mt-2 grid gap-2">
                {pr.podla !== undefined &&
                  (podla?.volby ?? []).map((v) => (
                    <li key={v.id} className="grid items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] sm:gap-3" data-tam={v.nazov}>
                      <span className="text-sm font-bold text-ink">{v.nazov}</span>
                      <span aria-hidden="true" className="hidden text-ink-2 sm:block">
                        →
                      </span>
                      <VyberPola
                        popis={`Pri voľbe ${v.nazov} navrhnúť`}
                        value={k17 ? hodnotaMapovania(pr, v.id) : (pr.volby[v.id] ?? '')}
                        onChange={(e) => nastav(k17 ? nastavMapovanieVolby(pr, v.id, e.currentTarget.value) : nastavMapovanie(pr, v.id, e.currentTarget.value || null))}
                        className="[&>label]:sr-only"
                      >
                        <option value="">nenavrhovať</option>
                        {k17 && sOstatnymi && <option value="-">{pr.podlaMiestnosti ? 'podľa miestnosti, inak ako ostatné' : 'ako ostatné'}</option>}
                        {volbyTu.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nazov}
                          </option>
                        ))}
                      </VyberPola>
                    </li>
                  ))}
                <li className="grid items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] sm:gap-3" data-tam="ine">
                  <span className="text-sm font-bold text-ink">{k17 ? (pr.podla === undefined ? 'Každá vec tam' : 'Ostatné (bez páru, vlastná voľba v zákazke)') : 'Iné (vlastná voľba v zákazke)'}</span>
                  <span aria-hidden="true" className="hidden text-ink-2 sm:block">
                    →
                  </span>
                  <VyberPola popis={pr.podla === undefined && k17 ? 'Každú vec tam navrhnúť ako' : 'Pri inej voľbe navrhnúť'} value={pr.inak ?? ''} onChange={(e) => nastav({ ...pr, inak: e.currentTarget.value || null })} className="[&>label]:sr-only" data-rz="inak-prepojenia">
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
          )}
          {vybrane && k17 && pr.parameter !== undefined && <PodlaMiestnosti pr={pr} nastav={nastav} volbyTu={volbyTu} znacky={znacky} />}
          {vybrane && k17 && (vec || pr.parametre !== undefined) && <PevneVolby dl={dl} pr={pr} nastav={nastav} />}
          {vybrane && (
            <>
              <Pole
                popis="Veta v páse návrhu"
                value={pr.veta}
                maxLength={200}
                onChange={(e) => nastav({ ...pr, veta: e.currentTarget.value })}
                napoveda={`V zákazke: „<veta> v miestnostiach Obývačka, Spálňa … (53,24 m²).“${vetaIdeZaVyberom(pr, ine) ? ' Kým ju neprepíšete, skladá sa z vybraného konfigurátora a veci.' : ''}`}
                chyba={pr.veta.trim() === '' ? CHYBA_VETY_NAVRHU : undefined}
                data-rz="veta-prepojenia"
              />
              {/* „{volby}“ ľudsky: čo z neho v zákazke vznikne; bez neho tlačidlo nemenuje, čo navrhne (k23 b-C5) */}
              <Pole
                popis="Text tlačidla"
                value={pr.tlacidlo}
                maxLength={80}
                onChange={(e) => nastav({ ...pr, tlacidlo: e.currentTarget.value })}
                napoveda={
                  pr.tlacidlo.includes(ZASTUPNY_VOLBY) ? (
                    <>
                      Na miesto „{ZASTUPNY_VOLBY}“ dá zákazka názvy navrhnutých volieb. Rozpočtár uvidí napríklad tlačidlo{' '}
                      <strong className="font-bold text-ink" data-rz="ukazka-tlacidla">
                        {ukazkaTlacidlaNavrhu(pr.tlacidlo, volbyTu.filter((v) => Object.values(pr.volby).includes(v.id)).slice(0, 1))}
                      </strong>
                      .
                    </>
                  ) : (
                    <>Rozpočtár uvidí tlačidlo „{pr.tlacidlo.trim() || '…'}“.</>
                  )
                }
                data-rz="tlacidlo-prepojenia"
              />
              {/* k24 b-C3: rada o „{volby}“ iba pri návrhu s parametrom s voľbami – vec bez voľby ich nemá čím nahradiť */}
              {!pr.tlacidlo.includes(ZASTUPNY_VOLBY) && pr.parameter !== undefined && volbyTu.length > 0 && (
                <div className="-mt-1 flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-warn-ink" data-rz="tlacidlo-bez-volieb">
                  <span>Tlačidlo nepovie, čo navrhne – chýba v ňom „{ZASTUPNY_VOLBY}“ (názvy navrhnutých volieb).</span>
                  <Button variant="link" size="tight" onClick={() => nastav({ ...pr, tlacidlo: `${ZASTUPNY_VOLBY} ${pr.tlacidlo.trim()}`.trim().slice(0, 80) })}>
                    Vrátiť názvy volieb
                  </Button>
                </div>
              )}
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
                      {skupiny.map((g) => `${nazovVolby(g.volba)} – ${g.kody.map((k) => nazvy.get(k) ?? k).join(', ') || 'inde'}`).join('; ')}
                    </strong>
                    .
                  </>
                )}
                {/* bez miestností tam sa nenavrhne nič už podľa prvej vety – tabuľka za to nemôže (k21 B6) */}
                {predpoklad && skupiny.length === 0 && (predpoklad.miestnosti.length > 0 || predpoklad.bezMiestnosti) && ' Pri tejto voľbe sa nenavrhne nič – skontrolujte tabuľku vyššie.'}
              </p>
            </>
          )}
        </div>
      )}
    </Blok>
  )
}

/**
 * Prepojenie → **„Keď voľba tam nemá pár – podľa miestnosti“** (J-N4-2): riadky „Miestnosť so značkou [mokra] →
 * [Nástenné]“ v poradí (prvá zhoda vyhráva), pridať, posunúť, odobrať; ostatné miestnosti idú podľa riadku „Ostatné“.
 */
function PodlaMiestnosti({ pr, nastav, volbyTu, znacky }: { pr: Prepojenie; nastav: (p: Prepojenie) => void; volbyTu: readonly { id: Id; nazov: string }[]; znacky: readonly string[] }) {
  const meno = useMenoZnacky()
  const pravidla = pr.podlaMiestnosti ?? []
  const zmenPravidlo = (i: number, x: { znacka: string; volba: Id }) => nastav(nastavPodlaMiestnosti(pr, pravidla.map((y, j) => (j === i ? x : y))))
  const volna = znacky.find((z) => !pravidla.some((x) => x.znacka === z)) ?? 'mokra'
  return (
    <fieldset className="min-w-0" data-rz="podla-miestnosti">
      <legend className="text-sm font-bold text-ink">Keď voľba tam nemá pár – podľa miestnosti</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">Napríklad svetlo bez typu: v kúpeľni nástenné, v kuchyni bodové. Platí prvý riadok, ktorý miestnosť spĺňa; ostatné miestnosti podľa riadku „Ostatné“.</p>
      {pravidla.length > 0 && (
        <ol className="mt-2 grid gap-2">
          {pravidla.map((x, i) => (
            <li key={`${x.znacka}:${i}`} className="flex flex-wrap items-end gap-2" data-rz="pravidlo-miestnosti">
              <VyberPola popis={`${i + 1}. miestnosť so značkou`} value={x.znacka} onChange={(e) => zmenPravidlo(i, { ...x, znacka: e.currentTarget.value })} className="min-w-0 flex-1 basis-40">
                {[...new Set([x.znacka, ...znacky])].map((z) => (
                  <option key={z} value={z}>
                    {meno(z)}
                  </option>
                ))}
              </VyberPola>
              <VyberPola popis="navrhnúť" value={x.volba} onChange={(e) => zmenPravidlo(i, { ...x, volba: e.currentTarget.value })} className="min-w-0 flex-1 basis-40">
                {!volbyTu.some((v) => v.id === x.volba) && <option value={x.volba}>voľba, ktorá už nie je</option>}
                {volbyTu.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nazov}
                  </option>
                ))}
              </VyberPola>
              <TlacidlaRiadku
                nazov={`pravidlo ${x.znacka}`}
                prvy={i === 0}
                posledny={i === pravidla.length - 1}
                onPosun={(smer) => {
                  const n = posunVZozname(pravidla, i, smer)
                  if (n) nastav(nastavPodlaMiestnosti(pr, n))
                }}
                onOdober={() => nastav(nastavPodlaMiestnosti(pr, pravidla.filter((_, j) => j !== i)))}
              />
            </li>
          ))}
        </ol>
      )}
      {volbyTu.length > 0 && pravidla.length < 20 && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => nastav(nastavPodlaMiestnosti(pr, [...pravidla, { znacka: volna, volba: volbyTu[0]!.id }]))} data-rz="pridat-pravidlo-miestnosti">
          + Pravidlo podľa miestnosti
        </Button>
      )}
    </fieldset>
  )
}

/**
 * Prepojenie → **„Navrhnuté veci dostanú“** (J-N1-4): pevné voľby navrhnutého výskytu („Typ – Závesné“, „S elektrickou
 * tyčou – áno“); „ako predvolené“ = pole preč. Parameter, ktorý určuje mapovanie, tu nie je.
 */
function PevneVolby({ dl, pr, nastav }: { dl: Dlazdica; pr: Prepojenie; nastav: (p: Prepojenie) => void }) {
  const parametre = dl.parametre.filter((p) => p.id !== pr.parameter && ('volby' in p ? p.typ !== 'rezerva' : p.typ === 'prepinac' || p.typ === 'cislo'))
  if (parametre.length === 0) return null
  const h = (id: Id): HodnotaParametra | undefined => pr.parametre?.[id]
  return (
    <fieldset className="min-w-0" data-rz="pevne-volby">
      <legend className="text-sm font-bold text-ink">Navrhnuté veci dostanú</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">Napríklad umývadlá zo Zdravotechniky sú tu vždy závesné. „Ako pri pridaní“ = predvolená voľba veci.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {parametre.map((p) => {
          const x = h(p.id)
          if ('volby' in p) {
            return (
              <VyberPola key={p.id} popis={p.nazov} value={typeof x === 'string' ? x : ''} onChange={(e) => nastav(nastavPevnyParameter(pr, p.id, e.currentTarget.value || undefined))}>
                <option value="">ako pri pridaní</option>
                {p.volby.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nazov}
                  </option>
                ))}
              </VyberPola>
            )
          }
          if (p.typ === 'prepinac') {
            return (
              <VyberPola key={p.id} popis={p.nazov} value={x === true ? 'ano' : x === false ? 'nie' : ''} onChange={(e) => nastav(nastavPevnyParameter(pr, p.id, e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'ano'))}>
                <option value="">ako pri pridaní</option>
                <option value="ano">áno</option>
                <option value="nie">nie</option>
              </VyberPola>
            )
          }
          return <PoleCisla key={p.id} popis={p.nazov} hodnota={typeof x === 'string' ? x : null} prazdne placeholder="ako pri pridaní" jednotka={p.typ === 'cislo' ? p.jednotka : undefined} onZmen={(c) => nastav(nastavPevnyParameter(pr, p.id, c ?? undefined))} />
        })}
      </div>
    </fieldset>
  )
}

/** Prvé písmeno veľké (meno značky na začiatku – „Podložka“). */
const velkym = (t: string) => t.charAt(0).toLocaleUpperCase('sk') + t.slice(1)

function PoznamkyEditor({ dl, zmen, def, k17 }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora; k17: boolean }) {
  const meno = useMenoZnacky()
  const poznamky = dl.poznamky ?? []
  // značka voľby v podmienke ľudsky: „Značku Podložka majú karty so zaškrtnutím Ráta sa do Podložka pod podlahu“
  const pravidla = dl.parametre.filter((p) => p.typ === 'cena').flatMap((p) => znackyPravidiel(def, dl, p.id))
  const ine = vsetkyDlazdice(def).filter((m) => m.dlazdica.id !== dl.id)
  const zmenPoznamku = (i: number, p: PoznamkaVyskytu) => zmen(nastavPoznamky(dl, poznamky.map((x, j) => (j === i ? p : x))))
  // k17 (J-N5-5): veta platí aj vždy – nová veta pri dlaždici bez volieb tiež
  const nova = novaPoznamka(dl) ?? (k17 ? novaVetaVzdy() : null)
  const moduly = MODULY.filter((m) => m.kod !== def.modulKod)
  return (
    <Blok
      nadpis={`Vety v bloku (${poznamky.length})`}
      popis={k17 ? 'Tichá veta pri výskyte – vždy alebo pri voľbe, voliteľne s odkazom na iný konfigurátor („Drez pridáte v Drez, batéria a vybavenie kuchyne – Otvoriť“).' : 'Tichá veta v bloku podlahy podľa jej voľby – napríklad pri lamináte „Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.“'}
      rz="vety-v-bloku"
    >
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
                {k17 ? (
                  <PodmienkaVyskytuEditor popis="Kedy" vzdy="Vždy" hodnota={p.ak ?? null} onZmen={(ak) => zmenPoznamku(i, nastavKedyVety(p, ak))} dlazdica={dl} rz="podmienka-vety" />
                ) : (
                  <PodmienkaVyskytuEditor popis="Pri voľbe" hodnota={p.ak ?? null} onZmen={(ak) => ak && zmenPoznamku(i, { ...p, ak })} dlazdica={dl} povinna rz="podmienka-vety" />
                )}
                {/* značka ľudsky (k22 C8, k23 b-C5) */}
                {pravidla.length > 0 && (
                  <p className="text-[13px] font-medium text-ink-2">{pravidla.map((r) => `Značku ${velkym(meno(r.znacka))} majú karty so zaškrtnutím „Ráta sa do ${r.dlazdica}“.`).join(' ')}</p>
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
                        kým nie je pridaná dlaždica {m.dlazdica.nazov}
                      </option>
                    ))}
                  </VyberPola>
                )}
                {(k17 || p.odkaz !== undefined) && (
                  <div className="grid gap-2 sm:grid-cols-2" data-rz="odkaz-vety">
                    <VyberPola
                      popis="Odkaz na konfigurátor"
                      value={p.odkaz?.modul ?? ''}
                      onChange={(e) => {
                        const m = moduly.find((x) => x.kod === e.currentTarget.value)
                        zmenPoznamku(i, nastavOdkazVety(p, m ? { modul: m.kod, text: p.odkaz?.text ?? m.nazov } : null))
                      }}
                      napoveda="Za vetou tiché „Otvoriť“ – rozpočtár prejde rovno do toho konfigurátora."
                    >
                      <option value="">bez odkazu</option>
                      {moduly.map((m) => (
                        <option key={m.kod} value={m.kod}>
                          {m.nazov}
                        </option>
                      ))}
                    </VyberPola>
                    {p.odkaz && <Pole popis="Text odkazu" value={p.odkaz.text} maxLength={80} onChange={(e) => p.odkaz && zmenPoznamku(i, nastavOdkazVety(p, { modul: p.odkaz.modul, text: e.currentTarget.value }))} />}
                  </div>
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
