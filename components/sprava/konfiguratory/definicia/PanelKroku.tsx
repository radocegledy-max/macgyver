'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import type { Id, Krok, Odporucanie } from '@/lib/kalkulacia/konfigurator/typy'
import { chybyDefinicie, textChyby } from '@/lib/sprava/definicia/chyby'
import { nahradKrok, noveOdporucanie, novyKrok, odkazyNa, odstranKrok, posunVZozname, pridajKrok, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { useEditor } from './kontext'
import { PanelEditora } from './PanelEditora'
import { PodmienkaStavuEditor } from './Podmienka'
import { Blok, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'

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
  const [povodny, setPovodny] = useState<Krok>(() => existujuci ?? novyKrok(definicia, 'Nový krok', data.sekcie[0] ?? 'Ostatné práce'))
  const [krok, setKrok] = useState<Krok>(povodny)
  const [novy, setNovy] = useState(ciel.druh === 'novy')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const novaDef = useMemo(() => (novy ? pridajKrok(definicia, krok) : nahradKrok(definicia, krok)), [definicia, krok, novy])
  const chyby = useMemo(() => chybyDefinicie(novaDef, definicia, data.zdroje).map(textChyby), [novaDef, definicia, data.zdroje])
  const zmenene = novy || JSON.stringify(krok) !== JSON.stringify(povodny)
  const dlazdice = vsetkyDlazdice(novaDef).map((m) => m.dlazdica)
  const sekcie = data.sekcie.includes(krok.sekcia) ? data.sekcie : [krok.sekcia, ...data.sekcie]
  const zmenOdporucanie = (i: number, o: Odporucanie) => setKrok({ ...krok, odporucania: krok.odporucania.map((x, j) => (j === i ? o : x)) })
  const nacitat = (v: { konflikt: boolean }) => (v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined)

  const ulozit = async (zavriet: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(novaDef, { oznam: `Krok „${krok.nazov}“ je uložený.` })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: nacitat(v) })
    if (zavriet) return onZavri()
    setPovodny(krok)
    setNovy(false)
    setHlasenie({ druh: 'ok', text: v.novaRevizia ? 'Krok je uložený. Existujúce zákazky si nechali pôvodnú podobu.' : 'Krok je uložený.' })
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
          <Pole popis="Názov v páse krokov" value={krok.nazov} maxLength={120} onChange={(e) => setKrok({ ...krok, nazov: e.currentTarget.value })} data-autofocus="" />
          <Pole popis="Otázka (nadpis kroku)" value={krok.otazka} maxLength={200} onChange={(e) => setKrok({ ...krok, otazka: e.currentTarget.value })} napoveda="Napríklad „Aké podlahy sa budú klásť?“" />
          <VyberPola popis="Sekcia v rozpočte" value={krok.sekcia} onChange={(e) => setKrok({ ...krok, sekcia: e.currentTarget.value })} napoveda="Riadky dlaždíc kroku pôjdu do tejto sekcie (dlaždica môže mať vlastnú).">
            {sekcie.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </VyberPola>
          <Zaskrtni popis="Vlastná práca na konci kroku" napoveda="Rozpočtár si v kroku pridá prácu, ktorá v konfigurátore nie je." checked={krok.vlastnaPraca} onZmen={(vlastnaPraca) => setKrok({ ...krok, vlastnaPraca })} />
        </div>
      </Blok>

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
              <VyberPola popis="Ponúkne dlaždicu" value={o.dlazdica} onChange={(e) => zmenOdporucanie(i, { ...o, dlazdica: e.currentTarget.value })} className="mt-2">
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
