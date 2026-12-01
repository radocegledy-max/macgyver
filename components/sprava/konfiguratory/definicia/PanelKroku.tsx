'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import type { DefiniciaKonfiguratora, Id, Krok, Odporucanie } from '@/lib/kalkulacia/konfigurator/typy'
import { CHYBA_NAZVU_KROKU, CHYBA_OTAZKY_KROKU, CHYBA_SEKCIE_KROKU, chybyDefinicie, textChyby, upozorneniaDefinicie, zdrojeOverenia } from '@/lib/sprava/definicia/chyby'
import {
  nastavSuhrnRiadkov,
  nastavTlacidlo,
  nastavVyskytOdporucania,
  nastavZKonfiguratora,
  nastavZobrazenie,
  pridajAj,
  veciMriezky,
  zmenAj,
  zmenDlazdicuOdporucania,
  znackyRiadkovDefinicie,
} from '@/lib/sprava/definicia/formular'
import { miestnostiNahladu } from '@/lib/sprava/definicia/nahlad'
import { maPoliaK17 } from '@/lib/sprava/definicia/k17'
import { frazyZTextu, maKarty, maVeci, miestoDlazdice, nahradKrok, noveOdporucanie, novyKrok, odkazyNa, odstranKrok, posunVZozname, premenujKrok, pridajKrok, sFrazami, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import type { ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import { useEditor } from './kontext'
import { PanelEditora } from './PanelEditora'
import { PodmienkaStavuEditor } from './Podmienka'
import { Blok, PoleZnaciek, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'
import { TeloVyskytuStartu } from './RychleStarty'
import { ZvycajnePocty } from './ZvycajnePocty'

export type CielKroku = { druh: 'existujuci'; id: Id } | { druh: 'novy' }

/**
 * Panel kroku: názov (pás krokov), otázka (nadpis kroku v zákazke), predvolená sekcia riadkov, „Vlastná práca“, detaily
 * kroku (dlaždice, ktoré sa ukážu pri podmienke) a odporúčania („K búraniu sa hodí kontajner“ + dlaždica + podmienka).
 * Odstrániť sa dá iba prázdny krok.
 */
export function PanelKroku({ ciel, onZavri }: { ciel: CielKroku; onZavri: () => void }) {
  const router = useRouter()
  const { definicia, data, uloz } = useEditor()
  const existujuci = ciel.druh === 'existujuci' ? definicia.kroky.find((k) => k.id === ciel.id) : undefined
  // k22 C5: nový krok bez predvolenej sekcie – Admin ju vyberie sám (bez nej sa neuloží); k24 b-C1 aj bez názvu
  const [povodny, setPovodny] = useState<Krok>(() => existujuci ?? novyKrok(definicia, '', ''))
  const [krok, setKrok] = useState<Krok>(povodny)
  const [novy, setNovy] = useState(ciel.druh === 'novy')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const novaDef = useMemo(() => (novy ? pridajKrok(definicia, krok) : nahradKrok(definicia, krok)), [definicia, krok, novy])
  const ine = useMemo(() => zdrojeOverenia(data), [data])
  // chyby tohto kroku prvé
  const chyby = useMemo(
    () =>
      chybyDefinicie(novaDef, definicia, ine)
        .sort((a, b) => Number(b.krok === krok.id) - Number(a.krok === krok.id))
        .map(textChyby),
    [novaDef, definicia, ine, krok.id],
  )
  const upozornenia = useMemo(() => upozorneniaDefinicie(novaDef, definicia, ine).map(textChyby), [novaDef, definicia, ine])
  // „Ako sa ukážu veci“ – krok s vecou po miestnostiach (alebo už s mriežkou); súhrn riadkov – definícia so značkami
  // riadkov, ktoré niečo ráta (alebo krok už súhrn má) – podľa tvaru, 01 – 03 ich nevidia
  const sVecami = veciMriezky(krok).length > 0 || krok.zobrazenie !== undefined
  const znackyRiadkov = znackyRiadkovDefinicie(novaDef)
  const sSuhrnom = krok.suhrnRiadkov !== undefined || znackyRiadkov.length > 0
  // odporúčanie z iného konfigurátora, „Čo pridá“ a text tlačidla – pri definícii tvaru vecí (01 a 02 ich nevidia,
  // kým ich odporúčanie nemá)
  const veci = maVeci(definicia)
  const zmenene = novy || JSON.stringify(krok) !== JSON.stringify(povodny)
  const dlazdice = vsetkyDlazdice(novaDef).map((m) => m.dlazdica)
  const sekcie = krok.sekcia === '' || data.sekcie.includes(krok.sekcia) ? data.sekcie : [krok.sekcia, ...data.sekcie]
  const zmenOdporucanie = (i: number, o: Odporucanie) => setKrok({ ...krok, odporucania: krok.odporucania.map((x, j) => (j === i ? o : x)) })
  const nacitat = (v: { konflikt: boolean }) => (v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined)

  const ulozit = async (zavriet: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(novaDef, { oznam: `Krok „${krok.nazov}“ je uložený.` })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: nacitat(v) })
    if (zavriet) return onZavri()
    setPovodny(krok)
    setNovy(false)
    setHlasenie({ druh: 'ok', text: ['Krok je uložený.', v.podoba].filter(Boolean).join(' ') })
  }

  const odstranit = async () => {
    if (krok.dlazdice.length > 0 || (krok.detaily?.dlazdice.length ?? 0) > 0) {
      return setHlasenie({ druh: 'chyba', text: 'Krok má dlaždice – presuňte ich do iného kroku (Základ › Krok) alebo ich odstráňte.' })
    }
    const odkazy = odkazyNa(definicia, krok.id)
    if (odkazy.length > 0) return setHlasenie({ druh: 'chyba', text: `Krok ešte používa ${odkazy.join(', ')} – najprv to upravte.` })
    if (definicia.kroky.length <= 1) return setHlasenie({ druh: 'chyba', text: 'Konfigurátor musí mať aspoň jeden krok.' })
    setHlasenie({ druh: 'pracuje', text: 'Odstraňuje sa…' })
    const v = await uloz(odstranKrok(definicia, krok.id), { oznam: `Krok „${povodny.nazov}“ je odstránený.`, vratit: definicia })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: nacitat(v) })
    onZavri()
  }

  return (
    <PanelEditora
      nadpis={novy ? 'Nový krok' : povodny.nazov}
      podnadpis={novy ? 'Dlaždice doň pridáte po uložení.' : `Krok ${definicia.kroky.findIndex((k) => k.id === krok.id) + 1} z ${definicia.kroky.length}`}
      tlacidlo={novy ? 'Pridať krok' : 'Uložiť krok'}
      zmenene={zmenene}
      chyby={chyby}
      upozornenia={upozornenia}
      hlasenie={hlasenie}
      onUloz={(z) => void ulozit(z)}
      onZavri={onZavri}
      rz="panel-kroku"
      dalsie={
        !novy && (
          <Button variant="quiet" size="md" onClick={() => void odstranit()} data-rz="odstranit-krok">
            Odstrániť<span className="sr-only"> krok</span>
          </Button>
        )
      }
    >
      <Blok nadpis="Krok">
        <div className="grid gap-3">
          {/* k22: otázka ide za názvom, kým ju Admin sám neprepísal; k24 b-C1: nový krok bez názvu – povinný */}
          <Pole
            popis="Názov v páse krokov"
            value={krok.nazov}
            maxLength={120}
            onChange={(e) => setKrok(premenujKrok(krok, e.currentTarget.value))}
            chyba={krok.nazov.trim() === '' ? CHYBA_NAZVU_KROKU : undefined}
            data-autofocus=""
            data-rz="nazov-kroku"
          />
          <Pole
            popis="Otázka (nadpis kroku)"
            value={krok.otazka}
            maxLength={200}
            onChange={(e) => setKrok({ ...krok, otazka: e.currentTarget.value })}
            napoveda={krok.nazov.trim() === '' ? 'Zloží sa z názvu („Bidet?“), keď ho napíšete – potom ju môžete prepísať, napríklad „Aké podlahy sa budú klásť?“' : 'Napríklad „Aké podlahy sa budú klásť?“'}
            chyba={krok.nazov.trim() !== '' && krok.otazka.trim() === '' ? CHYBA_OTAZKY_KROKU : undefined}
            data-rz="otazka-kroku"
          />
          <VyberPola
            popis="Sekcia v rozpočte"
            value={krok.sekcia}
            onChange={(e) => setKrok({ ...krok, sekcia: e.currentTarget.value })}
            napoveda="Riadky dlaždíc kroku pôjdu do tejto sekcie (dlaždica môže mať vlastnú)."
            chyba={krok.sekcia === '' ? CHYBA_SEKCIE_KROKU : undefined}
            data-rz="sekcia-kroku"
          >
            {krok.sekcia === '' && <option value="">— vyberte sekciu —</option>}
            {sekcie.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </VyberPola>
          <Zaskrtni popis="Vlastná práca na konci kroku" napoveda="Rozpočtár si v kroku pridá prácu, ktorá v konfigurátore nie je." checked={krok.vlastnaPraca} onZmen={(vlastnaPraca) => setKrok({ ...krok, vlastnaPraca })} />
        </div>
      </Blok>

      {(sVecami || sSuhrnom) && (
        <Blok nadpis="Ako sa ukážu veci" popis="Ako rozpočtár v zákazke zadá veci po miestnostiach – zásuvky, vypínače, svetlá." rz="zobrazenie-kroku">
          <div className="grid gap-3">
            {sVecami && (
              <div>
                <Segmented
                  label="Ako sa ukážu veci"
                  value={krok.zobrazenie === 'mriezka' ? 'mriezka' : 'dlazdice'}
                  onChange={(x) => setKrok(nastavZobrazenie(krok, x === 'mriezka'))}
                  options={[
                    { value: 'dlazdice', label: 'Dlaždice' },
                    { value: 'mriezka', label: 'Mriežka miestností' },
                  ]}
                  className="max-w-sm"
                />
                <p className="mt-1.5 text-[13px] font-medium text-ink-2">
                  {krok.zobrazenie === 'mriezka'
                    ? 'Mriežka: riadky sú miestnosti zákazky, stĺpce veci kroku – rozpočtár píše počty do tabuľky alebo ich vyplní zvyčajnými počtami.'
                    : 'Dlaždice: každá vec je karta, kusy sa ťukajú po miestnostiach.'}
                </p>
              </div>
            )}
            {sSuhrnom && <SuhrnRiadkovKroku krok={krok} znacky={znackyRiadkov} onZmen={setKrok} />}
          </div>
        </Blok>
      )}

      {krok.zobrazenie === 'mriezka' && <ZvycajnePocty krok={krok} onZmen={setKrok} />}

      <Blok nadpis="Detaily kroku" popis="Dlaždice, ktoré sa ukážu, až keď je niečo vybrané – napríklad Detaily k obkladu." rz="detaily-kroku">
        <Zaskrtni
          popis="Krok má detaily"
          checked={krok.detaily !== null}
          onZmen={(x) => {
            if (!x && (krok.detaily?.dlazdice.length ?? 0) > 0) return setHlasenie({ druh: 'chyba', text: 'Detaily majú dlaždice – najprv ich presuňte alebo odstráňte.' })
            const prva = krok.dlazdice[0]
            setKrok({ ...krok, detaily: x ? { nazov: `Detaily k ${krok.nazov.toLowerCase()}`, podmienka: prva ? { dlazdica: prva.id } : { krok: krok.id }, dlazdice: [] } : null })
          }}
        />
        {krok.detaily && (
          <div className="mt-1 grid gap-3">
            <Pole popis="Nadpis detailov" value={krok.detaily.nazov} maxLength={120} onChange={(e) => krok.detaily && setKrok({ ...krok, detaily: { ...krok.detaily, nazov: e.currentTarget.value } })} />
            <PodmienkaStavuEditor
              hodnota={krok.detaily.podmienka}
              onZmen={(podmienka) => krok.detaily && setKrok({ ...krok, detaily: { ...krok.detaily, podmienka } })}
              def={novaDef}
              predvolene={krok.dlazdice[0] ? { druh: 'dlazdica', id: krok.dlazdice[0].id } : { druh: 'krok', id: krok.id }}
            />
          </div>
        )}
      </Blok>

      <Blok nadpis={`Odporúčania (${krok.odporucania.length})`} popis="Tichý riadok pod krokom s odhadom ceny a „Pridať“ – napríklad „K búraniu sa hodí kontajner“." rz="odporucania-kroku">
        <ol className="grid gap-2" aria-label="Odporúčania">
          {krok.odporucania.map((o, i) => (
            <li key={i} className={RIADOK_PANELA} data-rz="odporucanie">
              <div className="flex items-end gap-1">
                <Pole popis={`${i + 1}. text`} value={o.text} maxLength={200} onChange={(e) => zmenOdporucanie(i, { ...o, text: e.currentTarget.value })} className="min-w-0 flex-1" />
                <TlacidlaRiadku
                  nazov={`odporúčanie ${i + 1}`}
                  prvy={i === 0}
                  posledny={i === krok.odporucania.length - 1}
                  onPosun={(smer) => {
                    const odporucania = posunVZozname(krok.odporucania, i, smer)
                    if (odporucania) setKrok({ ...krok, odporucania })
                  }}
                  onOdober={() => setKrok({ ...krok, odporucania: krok.odporucania.filter((_, j) => j !== i) })}
                />
              </div>
              <VyberPola popis="Ponúkne dlaždicu" value={o.dlazdica} onChange={(e) => zmenOdporucanie(i, zmenDlazdicuOdporucania(o, e.currentTarget.value))} className="mt-2">
                {novaDef.kroky.map((k) => (
                  <optgroup key={k.id} label={k.nazov}>
                    {[...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nazov}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </VyberPola>
              <div className="mt-2">
                <PodmienkaStavuEditor hodnota={o.podmienka} onZmen={(podmienka) => zmenOdporucanie(i, { ...o, podmienka })} def={novaDef} predvolene={{ druh: 'krok', id: krok.id }} />
              </div>
              {(veci || o.zKonfiguratora || o.vyskyt || o.tlacidlo !== undefined || o.aj !== undefined) && <DalsieOdporucania o={o} def={novaDef} ine={ine} onZmen={(x) => zmenOdporucanie(i, x)} />}
            </li>
          ))}
        </ol>
        {dlazdice.length > 0 && (
          <Button variant="pridat" size="sm" className="mt-3" onClick={() => setKrok({ ...krok, odporucania: [...krok.odporucania, noveOdporucanie(krok, (dlazdice.find((d) => !krok.dlazdice.some((x) => x.id === d.id)) ?? dlazdice[0])!.id)] })}>
            + Pridať odporúčanie
          </Button>
        )}
      </Blok>
    </PanelEditora>
  )
}

/**
 * Odporúčanie pri veciach (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6 bod 6): „Iba keď v inom konfigurátore“ (konfigurátor
 * a podmienka nad jeho dlaždicami – napríklad v Stavbe – práca je stierkovanie a maľba), „Čo pridá“ (iba zapne
 * dlaždicu, alebo výskyt s voľbami a miestom – Radiátor zložiť a vrátiť do každej miestnosti s oknom) a text tlačidla.
 */
function DalsieOdporucania({ o, def, ine, onZmen }: { o: Odporucanie; def: DefiniciaKonfiguratora; ine: readonly ZdrojDefinicieSpravy[]; onZmen: (o: Odporucanie) => void }) {
  const { data } = useEditor()
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, def), [data.sablonaMiestnosti, def])
  const ina = o.zKonfiguratora ? ine.find((x) => x.kod === o.zKonfiguratora?.modul) : undefined
  const dl = miestoDlazdice(def, o.dlazdica)?.dlazdica
  const vybrane = ine.filter((x) => x.kod !== def.modulKod)
  return (
    <div className="mt-3 grid gap-3 border-t border-line-2 pt-3" data-rz="dalsie-odporucania">
      <div data-rz="z-konfiguratora">
        <Zaskrtni
          popis="Iba keď v inom konfigurátore"
          napoveda="Odporúčanie sa ukáže, iba keď je v zákazke zapnutý iný konfigurátor s vybranými dlaždicami – napríklad v Stavbe – práca stierkovanie a maľba."
          checked={o.zKonfiguratora !== undefined}
          onZmen={(x) => onZmen(nastavZKonfiguratora(o, x ? (vybrane[0] ?? null) : null))}
          rz="iba-ked-iny"
        />
        {o.zKonfiguratora && (
          <div className="mt-1 grid gap-2">
            <VyberPola
              popis="Konfigurátor"
              value={o.zKonfiguratora.modul}
              onChange={(e) => {
                const x = vybrane.find((y) => y.kod === e.currentTarget.value)
                if (x) onZmen(nastavZKonfiguratora(o, x))
              }}
              data-rz="iny-konfigurator"
            >
              {!ina && <option value={o.zKonfiguratora.modul}>konfigurátor, ktorý dlaždice nemá</option>}
              {vybrane.map((x) => (
                <option key={x.kod} value={x.kod}>
                  {x.nazov}
                </option>
              ))}
            </VyberPola>
            {ina ? (
              <PodmienkaStavuEditor
                hodnota={o.zKonfiguratora.podmienka}
                onZmen={(podmienka) => o.zKonfiguratora && onZmen({ ...o, zKonfiguratora: { ...o.zKonfiguratora, podmienka } })}
                def={ina.definicia}
                sVsetkymi
                predvolene={vsetkyDlazdice(ina.definicia)[0] ? { druh: 'dlazdica', id: vsetkyDlazdice(ina.definicia)[0]!.dlazdica.id } : { druh: 'krok', id: ina.definicia.kroky[0]?.id ?? '' }}
              />
            ) : (
              <p className="text-[13px] font-medium text-ink-2">Tento konfigurátor nemá dlaždice – vyberte iný.</p>
            )}
            <p className="text-[13px] font-medium text-ink-2">Riadky tohto konfigurátora od neho nezávisia – iba sa podľa neho ukáže rada.</p>
          </div>
        )}
      </div>
      <div data-rz="co-prida">
        <Zaskrtni
          popis="Čo pridá: výskyt s voľbami"
          napoveda={dl ? `Bez zaškrtnutia klik iba zapne dlaždicu ${dl.nazov} (ako v zákazke). So zaškrtnutím ju pridá s voľbami a miestom nižšie.` : 'Klik pridá odporúčanú dlaždicu s voľbami a miestom.'}
          checked={o.vyskyt !== undefined}
          onZmen={(x) => onZmen(nastavVyskytOdporucania(o, x))}
          rz="s-vyskytom"
        />
        {o.vyskyt && dl && <TeloVyskytuStartu v={o.vyskyt} dl={dl} def={def} onZmen={(vyskyt) => onZmen({ ...o, vyskyt })} miestnosti={miestnosti} vypocet={data.vypocet} />}
      </div>
      <PridaAj o={o} def={def} onZmen={onZmen} />
      <Pole
        popis="Text tlačidla"
        value={o.tlacidlo ?? ''}
        maxLength={40}
        placeholder="Pridať"
        onChange={(e) => onZmen(nastavTlacidlo(o, e.currentTarget.value))}
        napoveda="Napríklad „Zložiť a vrátiť“. Prázdne = „Pridať“."
        className="max-w-sm"
        data-rz="text-tlacidla"
      />
      {/* k16 (karty) a k17 (frázy odporúčaní „montaz okien“ – N3) podľa tvaru definície */}
      {(maKarty(def) || maPoliaK17(def) || o.frazy !== undefined) && <FrazyOdporucania o={o} onZmen={onZmen} />}
    </div>
  )
}

/**
 * Odporúčanie → **frázy pre agenta** (05, docs/KONFIGURATOR-PODLAHA.md §6.2 bod 10): „pridaj podložku a lišty“ = klik na
 * odporúčanie (jedno Vrátiť). Text sa uloží po opustení poľa – normalizovaný (agent porovnáva bez diakritiky).
 */
function FrazyOdporucania({ o, onZmen }: { o: Odporucanie; onZmen: (o: Odporucanie) => void }) {
  const [text, setText] = useState((o.frazy ?? []).join(', '))
  return (
    <Pole
      popis="Frázy pre agenta (nepovinné)"
      value={text}
      maxLength={600}
      placeholder="napr. podložku a lišty"
      onChange={(e) => setText(e.currentTarget.value)}
      onBlur={() => {
        const f = frazyZTextu(text)
        setText(f.join(', '))
        onZmen(sFrazami(o, 'frazy', f))
      }}
      napoveda="Keď rozpočtár agentovi napíše „pridaj podložku a lišty“, spraví sa to isté ako klik na tlačidlo. Oddeľte čiarkou; agent porovnáva bez diakritiky."
      data-rz="frazy-odporucania"
    />
  )
}

/**
 * Odporúčanie → **„Pridá aj“** (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 5): ďalšie dlaždice, ktoré jeden klik
 * pridá spolu s odporúčanou (drážkovanie aj pokládka kabeláže) – jedno Vrátiť. Odhad na tlačidle v zákazke je ich súčet.
 */
function PridaAj({ o, def, onZmen }: { o: Odporucanie; def: DefiniciaKonfiguratora; onZmen: (o: Odporucanie) => void }) {
  const dlazdice = vsetkyDlazdice(def).map((m) => m.dlazdica)
  const aj = o.aj ?? []
  const volne = dlazdice.filter((d) => d.id !== o.dlazdica && !aj.some((x) => x.dlazdica === d.id))
  return (
    <div data-rz="prida-aj">
      <p className="text-sm font-bold text-ink">Pridá aj</p>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">Ďalšie dlaždice, ktoré pridá ten istý klik – napríklad drážkovanie aj pokládku kabeláže („Pridať oboje“).</p>
      {aj.length > 0 && (
        <ol className="mt-2 grid gap-2" aria-label="Pridá aj">
          {aj.map((x, i) => (
            <li key={i} className="flex items-end gap-1">
              <VyberPola popis={`${i + 1}. dlaždica`} value={x.dlazdica} onChange={(e) => onZmen(zmenAj(o, i, e.currentTarget.value))} className="min-w-0 flex-1" data-rz="prida-aj-dlazdica">
                {!dlazdice.some((d) => d.id === x.dlazdica) && <option value={x.dlazdica}>dlaždica, ktorá už nie je</option>}
                {def.kroky.map((k) => (
                  <optgroup key={k.id} label={k.nazov}>
                    {[...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]
                      .filter((d) => d.id === x.dlazdica || (d.id !== o.dlazdica && !aj.some((y) => y.dlazdica === d.id)))
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nazov}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </VyberPola>
              <TlacidlaRiadku nazov={`dlaždicu ${dlazdice.find((d) => d.id === x.dlazdica)?.nazov ?? i + 1} z „Pridá aj“`} prvy posledny onOdober={() => onZmen(zmenAj(o, i, null))} />
            </li>
          ))}
        </ol>
      )}
      {volne.length > 0 && aj.length < 5 && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => onZmen(pridajAj(o, volne))} data-rz="pridat-aj">
          + Pridať ďalšiu dlaždicu
        </Button>
      )}
    </div>
  )
}

/**
 * Krok → **súhrn riadkov pod krokom** (box „Káble sa rátajú samy“, §6 bod 1): riadky so značkou (káble zo zásuviek,
 * vypínačov a svetiel) sa ukážu pod krokom spolu – značka, nadpis a veta pod ním.
 */
function SuhrnRiadkovKroku({ krok, znacky, onZmen }: { krok: Krok; znacky: readonly string[]; onZmen: (k: Krok) => void }) {
  const s = krok.suhrnRiadkov
  return (
    <div data-rz="suhrn-riadkov">
      <Zaskrtni
        popis="Súhrn riadkov pod krokom"
        napoveda="Box pod krokom so všetkými riadkami jednej značky – napríklad „Káble sa rátajú samy“ s metrami káblov zo zásuviek, vypínačov a svetiel."
        checked={s !== undefined}
        onZmen={(x) => onZmen(nastavSuhrnRiadkov(krok, x, znacky[0]))}
        rz="suhrn-zaskrtnutie"
      />
      {s && (
        <div className="mt-1 grid gap-3">
          <PoleZnaciek
            popis="Riadky so značkou"
            znacky={[s.znacka]}
            navrhy={znacky}
            onZmen={(z) => onZmen({ ...krok, suhrnRiadkov: { ...s, znacka: z[z.length - 1] ?? s.znacka } })}
            napoveda="Značku dostane riadok pri súčasti (Z čoho sa skladá › Značky riadku) – napríklad kabel."
            rz="suhrn-znacka"
          />
          <Pole popis="Nadpis boxu" value={s.nadpis} maxLength={80} onChange={(e) => onZmen({ ...krok, suhrnRiadkov: { ...s, nadpis: e.currentTarget.value } })} napoveda="Napríklad „Káble sa rátajú samy“." />
          <Pole popis="Veta pod nadpisom (nepovinné)" value={s.veta} maxLength={200} onChange={(e) => onZmen({ ...krok, suhrnRiadkov: { ...s, veta: e.currentTarget.value } })} napoveda="Napríklad kde sa metre upravia." />
        </div>
      )}
    </div>
  )
}
