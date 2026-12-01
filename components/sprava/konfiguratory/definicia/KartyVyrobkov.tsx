'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { Pole } from '@/components/ui/Pole'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import { adresaObrazka } from '@/lib/cennik/obrazok'
import type { Dlazdica, Id } from '@/lib/kalkulacia/konfigurator/typy'
import { chybyDefinicie, textChyby, zdrojeOverenia } from '@/lib/sprava/definicia/chyby'
import { kartyNahladu, type KartaNahladu } from '@/lib/sprava/definicia/nahlad'
import { maBalenieVolieb, maPoliaK17 } from '@/lib/sprava/definicia/k17'
import { dlazdicaKariet, miestoDlazdice, nastavZnacku, nazovKartyZPolozky, odstranKartu, ulozKartu, znackyPravidiel } from '@/lib/sprava/definicia/upravy'
import { mjL } from '@/lib/kalkulacia/format'
import { useEditor } from './kontext'
import { PanelEditora } from './PanelEditora'
import { Blok, IkonaDlazdice, PoleCisla, Zaskrtni } from './prvky'
import { VyberPolozky } from './VyberPolozky'

/**
 * Karty výrobkov dlaždice s kartami (05 Podlaha, docs/KONFIGURATOR-PODLAHA.md §6.1 – §6.2 bod 1) pod jej kartou na
 * stránke Dlaždice a voľby: tak, ako ich uvidí rozpočtár (obrázok položky alebo pokojná plôška, názov, výrobca · dekor ·
 * rozmer, cena, štítok príklad, „ráta sa do Podložka …“). Klik otvorí kartu na úpravu, „+ Podlaha z cenníka“ jeden
 * krok – vybrať alebo založiť položku cenníka.
 */
export function KartyVyrobkov({ dl, onKarta }: { dl: Dlazdica; onKarta: (volba: Id | null) => void }) {
  const { definicia, ceny, data, polozky } = useEditor()
  const m = dlazdicaKariet(definicia, dl.id)
  const karty = useMemo(
    () => kartyNahladu(dl, { ceny, prirazka: data.prirazka, predajZCennika: definicia.predajZCennika === true, polozky, pravidla: znackyPravidiel(definicia, dl, dl.kartyVolieb?.parameter ?? ''), texty: definicia.texty }),
    [dl, ceny, data.prirazka, definicia, polozky],
  )
  // „Ráta sa do …“ iba keď sa niektoré pravidlo pýta na značky kariet (05 podložka) – inak by veta mýlila
  const sPravidlami = znackyPravidiel(definicia, dl, dl.kartyVolieb?.parameter ?? '').length > 0
  if (!m) return null
  const p = m.parameter
  return (
    <section className="mt-4 rounded-card border border-line-2 bg-card-2 p-3 sm:p-4" aria-label={`Karty – ${dl.nazov}`} data-rz="karty-vyrobkov" data-dlazdica-kariet={dl.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-extrabold text-ink">
          {dl.nazov}: karty na výber <span className="font-bold text-ink-2 num">({karty.length})</span>
        </h3>
        <p className="text-[13px] font-medium text-ink-2">Rozpočtár ťukne na kartu a na miestnosti. Nová karta sa ukáže v nových zákazkách.</p>
      </div>
      <ul className="mt-3 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]" aria-label={`Karty ${p.nazov.toLowerCase()}`}>
        {karty.map((k) => (
          <li key={k.volba} data-karta={k.nazov}>
            <KartaVyrobku k={k} ikona={dl.ikona} sPravidlami={sPravidlami} onClick={() => onKarta(k.volba)} />
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onKarta(null)}
            className="flex min-h-[84px] w-full items-center gap-3 rounded-card border border-dashed border-ramik-2 bg-card px-3.5 py-3 text-left text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft"
            data-rz="nova-karta"
          >
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft">
              <Icon name="plus" size={20} />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-extrabold">+ {p.nazov} z cenníka</span>
              <span className="block text-[13px] font-medium text-ink-2">Vyberte položku cenníka alebo ju založte – vznikne nová karta.</span>
            </span>
          </button>
        </li>
        {p.vlastna && (
          <li>
            <div className="flex min-h-[84px] w-full items-center gap-3 rounded-card border border-dashed border-line bg-card px-3.5 py-3" data-rz="karta-vlastna">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-card-2 text-ink-2">
                <Icon name="plus" size={20} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold text-ink">+ {p.vlastna.text}</span>
                <span className="block text-[13px] font-medium text-ink-2">Názov a cena – doplní rozpočtár v zákazke (Parametre › {p.nazov} › vlastná voľba).</span>
              </span>
            </div>
          </li>
        )}
      </ul>
    </section>
  )
}

/** Vzorka karty: obrázok položky vpísaný na bielej ploche, inak pokojná plôška s ikonou dlaždice (§10.1 bod 4). */
function Vzorka({ obrazok, ikona }: { obrazok: string | null; ikona: string }) {
  if (obrazok) {
    return (
      <span className="block size-12 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-line" aria-hidden="true">
        {/* obrázok cenníka zo servera aplikácie – next/image by ho len znova zmenšoval */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={adresaObrazka(obrazok)} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-contain" />
      </span>
    )
  }
  return (
    <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-card-2 text-ink-2 ring-1 ring-line">
      <IkonaDlazdice ikona={ikona} size={22} />
    </span>
  )
}

function KartaVyrobku({ k, ikona, sPravidlami, onClick }: { k: KartaNahladu; ikona: string; sPravidlami: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onClick} className="flex min-h-[84px] w-full items-start gap-3 rounded-card border border-line bg-card px-3.5 py-3 text-left transition-colors duration-150 hover:border-accent">
      <Vzorka obrazok={k.obrazok} ikona={ikona} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-ink [overflow-wrap:anywhere]">
          <span className="sr-only">Upraviť kartu </span>
          {k.nazov}
        </span>
        {/* dlhý popis položky (svietidlá – 6 riadkov) iba na dva riadky; celý je v cenníku a v bublinke */}
        {k.udaje && (
          <span className="line-clamp-2 text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere]" title={k.udaje}>
            {k.udaje}
          </span>
        )}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-ink num" data-rz="cena-karty">
          {k.cena}
          {k.priklad && <Chip tone="estimate">príklad</Chip>}
        </span>
        {(sPravidlami || k.ratasaDo.length > 0) && <span className="block text-[13px] font-medium text-ink-2">{k.ratasaDo.length > 0 ? `Ráta sa do: ${k.ratasaDo.join(', ')}` : 'Neráta sa do podložky ani iného pravidla'}</span>}
      </span>
    </button>
  )
}

/**
 * Panel karty: **„+ Podlaha z cenníka“** (nová karta) alebo úprava karty. Jeden krok – položka cenníka (vybrať alebo
 * založiť s cenou), názov karty (z položky bez prípony, upraviteľný), krátky názov pre agenta, zaškrtnutia „Ráta sa do
 * Podložka pod podlahu“; náhľad karty ako v zákazke. Uloží celú definíciu (nová revízia, keď ju používa zákazka) –
 * platí pre nové zákazky, veta to hovorí. `polozka` = položka vybraná vopred (odkaz „Ponúknuť v konfigurátore“).
 */
export function PanelKarty({ dlazdica, volba, polozka = null, onZavri }: { dlazdica: Id; volba: Id | null; polozka?: string | null; onZavri: () => void }) {
  const router = useRouter()
  const { definicia, polozky, ceny, data, uloz } = useEditor()
  const m = useMemo(() => dlazdicaKariet(definicia, dlazdica), [definicia, dlazdica])
  const povodna = volba && m ? m.parameter.volby.find((v) => v.id === volba) : undefined
  const [katalog, setKatalog] = useState<string | null>(povodna?.katalog ?? polozka)
  const [vlastnyNazov, setVlastnyNazov] = useState<string | null>(povodna?.nazov ?? null)
  const [kratko, setKratko] = useState(povodna?.kratko ?? '')
  const [znacky, setZnacky] = useState<string[]>(povodna ? [...povodna.znacky] : [])
  // m² v balení (k17 U2) – karty z miestností alebo z plôch práce
  const [balenie, setBalenie] = useState<string | null>(povodna?.balenie ?? null)
  const sBalenim = m ? maBalenieVolieb(m.dlazdica) && (maPoliaK17(definicia) || povodna?.balenie !== undefined) : false
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  // „Vyberte položku cenníka …“ až po pokuse pridať kartu bez položky (nie hneď pri otvorení formulára)
  const [pokus, setPokus] = useState(false)
  const pravidla = useMemo(() => (m ? znackyPravidiel(definicia, m.dlazdica, m.parameter.id) : []), [definicia, m])
  const vybrana = katalog ? polozky[katalog] : undefined
  // názov karty z položky cenníka (bez prípony), kým ho Admin nezmenil – položka sa môže načítať až po výbere
  const nazov = vlastnyNazov ?? (vybrana ? nazovKartyZPolozky(vybrana.nazov) : '')

  const vysledok = useMemo(() => (m && katalog ? ulozKartu(definicia, dlazdica, { katalog, nazov, kratko, znacky, ...(sBalenim ? { balenie } : {}) }, volba) : null), [m, katalog, definicia, dlazdica, nazov, kratko, znacky, volba, sBalenim, balenie])
  const novaDef = vysledok && 'definicia' in vysledok ? vysledok.definicia : null
  const chyby = useMemo(() => {
    if (!m) return ['Dlaždica s kartami už v konfigurátore nie je – zavrite panel a načítajte stránku znova.']
    if (!katalog) return pokus ? ['Vyberte položku cenníka alebo založte novú.'] : []
    if (vysledok && 'chyba' in vysledok) return [vysledok.chyba]
    return novaDef ? chybyDefinicie(novaDef, definicia, zdrojeOverenia(data)).map(textChyby) : []
  }, [m, katalog, pokus, vysledok, novaDef, definicia, data])
  const nahlad = useMemo(() => {
    if (!novaDef || !vysledok || !('volba' in vysledok)) return null
    const d = dlazdicaKariet(novaDef, dlazdica)?.dlazdica
    return d ? (kartyNahladu(d, { ceny, prirazka: data.prirazka, predajZCennika: definicia.predajZCennika === true, polozky, pravidla, texty: definicia.texty }).find((k) => k.volba === vysledok.volba) ?? null) : null
  }, [novaDef, vysledok, dlazdica, ceny, data.prirazka, definicia.predajZCennika, definicia.texty, polozky, pravidla])
  // nová karta: „Neuložené zmeny“ až keď je vybraná položka (aj odkazom z cenníka) alebo niečo napísané – prázdny
  // formulár sa zavrie bez otázky; úprava karty: zmena oproti uloženej
  const zmenene =
    volba === null
      ? katalog !== null || vlastnyNazov !== null || kratko !== '' || znacky.length > 0 || balenie !== null
      : katalog !== (povodna?.katalog ?? null) ||
        nazov !== povodna?.nazov ||
        (kratko || null) !== (povodna?.kratko ?? null) ||
        JSON.stringify([...znacky].sort()) !== JSON.stringify([...(povodna?.znacky ?? [])].sort()) ||
        balenie !== (povodna?.balenie ?? null)
  if (!m) return null
  const p = m.parameter
  const novaKarta = volba === null

  const ulozit = async (zavriet: boolean) => {
    if (!katalog) return setPokus(true)
    if (!novaDef) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(novaDef, { oznam: novaKarta ? `Karta „${nazov.trim()}“ pribudla – ukáže sa v nových zákazkách.` : `Karta „${nazov.trim()}“ je uložená – platí pre nové zákazky.`, vratit: definicia })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    if (zavriet || novaKarta) return onZavri()
    setHlasenie({ druh: 'ok', text: 'Karta je uložená – platí pre nové zákazky.' })
  }

  const odstranit = async () => {
    if (!volba) return
    const po = odstranKartu(definicia, dlazdica, volba)
    const ch = chybyDefinicie(po, definicia, zdrojeOverenia(data))
    if (ch.length > 0) return setHlasenie({ druh: 'chyba', text: `Kartu zatiaľ nejde odstrániť – ${textChyby(ch[0]!)}` })
    setHlasenie({ druh: 'pracuje', text: 'Odstraňuje sa…' })
    const v = await uloz(po, { oznam: `Karta „${povodna?.nazov ?? ''}“ je odstránená – nové zákazky ju neponúknu, existujúce si ju nechajú.`, vratit: definicia })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZavri()
  }

  return (
    <PanelEditora
      nadpis={novaKarta ? `${p.nazov} z cenníka` : (povodna?.nazov ?? 'Karta')}
      podnadpis={novaKarta ? `Nová karta v dlaždici ${m.dlazdica.nazov} – ukáže sa v nových zákazkách, rozpracované ostávajú, ako sú.` : `Karta v dlaždici ${m.dlazdica.nazov} – zmena platí pre nové zákazky.`}
      tlacidlo={novaKarta ? 'Pridať kartu' : 'Uložiť kartu'}
      zmenene={zmenene}
      chyby={chyby}
      hlasenie={hlasenie}
      onUloz={(z) => void ulozit(z)}
      onZavri={onZavri}
      rz="panel-karty"
      dalsie={
        !novaKarta && (
          <Button variant="quiet" size="md" onClick={() => void odstranit()} data-rz="odstranit-kartu">
            Odstrániť<span className="sr-only"> kartu</span>
          </Button>
        )
      }
    >
      <Blok nadpis="Takto ju uvidí rozpočtár">
        {nahlad ? (
          <div className="pointer-events-none" data-rz="nahlad-karty">
            <KartaVyrobku k={nahlad} ikona={m.dlazdica.ikona} sPravidlami={pravidla.length > 0} onClick={() => undefined} />
          </div>
        ) : (
          <p className="rounded-xl bg-card-2 px-3 py-2.5 text-sm font-medium text-ink-2" data-rz="nahlad-karty">
            Náhľad sa ukáže, keď vyberiete položku cenníka.
          </p>
        )}
      </Blok>
      <Blok nadpis="Položka cenníka" popis="Z nej karta berie cenu, výrobcu, dekor, rozmer a obrázok – tie upravíte v cenníku pri položke.">
        <VyberPolozky
          popis="Položka cenníka"
          hodnota={katalog}
          onZmen={setKatalog}
          bezPolozky={false}
          otvorene={katalog === null}
          bezPolozkyText="Zatiaľ žiadna – vyberte položku cenníka alebo založte novú."

          nova={{ nazov: '', mj: m.parameter.volby.map((v) => (v.katalog ? polozky[v.katalog]?.mj : undefined)).find((x) => x !== undefined) ?? m.dlazdica.mj, sekcia: m.parameter.volby.map((v) => (v.katalog ? polozky[v.katalog]?.sekcia : undefined)).find((x) => x) ?? m.dlazdica.sekcia ?? miestoDlazdice(definicia, dlazdica)?.krok.sekcia ?? '' }}
          rz="polozka-karty"
        />
      </Blok>
      <Blok nadpis="Karta">
        <div className="grid gap-3">
          <Pole
            popis="Názov karty"
            value={nazov}
            maxLength={120}
            onChange={(e) => setVlastnyNazov(e.currentTarget.value)}
            napoveda="Krátko, ako ho povie rozpočtár – napríklad Laminát HOME Classic. V ponuke je názov položky cenníka."
            data-rz="nazov-karty"
          />
          <Pole
            popis="Krátky názov (nepovinné)"
            value={kratko}
            maxLength={60}
            placeholder="napr. laminát"
            onChange={(e) => setKratko(e.currentTarget.value)}
            napoveda={`Do popisu výskytu a pre agenta – „pridaj ${(kratko || 'laminát').toLowerCase()} do obývačky“.`}
            className="sm:max-w-sm"
          />
          {sBalenim && (
            <PoleCisla
              popis="V balení (nepovinné)"
              kladne
              hodnota={balenie}
              prazdne
              placeholder="bez balenia"
              jednotka={mjL(m.dlazdica.mj)}
              onZmen={setBalenie}
              napoveda="Množstvo sa zaokrúhli nahor na celé balenia – 6,24 m² pri 1,08 m² v balení = 6 balení (6,48 m²)."
              className="[&>.relative]:max-w-40"
              rz="balenie-karty"
            />
          )}
          {pravidla.map((r) => (
            <Zaskrtni
              key={r.znacka}
              popis={`Ráta sa do ${r.dlazdica}`}
              napoveda={`Zaškrtnite, keď sa karta má rátať do dlaždice „${r.dlazdica}“ – napríklad laminát a drevená áno, vinyl s podložkou v sebe nie.`}
              checked={znacky.includes(r.znacka)}
              onZmen={(x) => setZnacky(nastavZnacku(znacky, r.znacka, x))}
              rz="rata-sa-do"
            />
          ))}
        </div>
      </Blok>
    </PanelEditora>
  )
}
