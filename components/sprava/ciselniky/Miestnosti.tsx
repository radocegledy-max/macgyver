'use client'

import { useCallback, useId, useState, type Dispatch, type SetStateAction } from 'react'
import { Zaskrtnutie } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Pole, TRIEDA_STITKU } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { DruhKonfliktu } from '@/lib/data/odpovede'
import { fcislo, NB, plural } from '@/lib/kalkulacia/format'
import { zmazSablonuMiestnosti, zoradSablonyMiestnosti } from '@/lib/sprava/akcie'
import { sablonaMiestnostiSpravy, upravMiestnostSablony, zalozMiestnostSablony } from '@/lib/sprava/akcie-miestnosti'
import type { SablonaMiestnosti } from '@/lib/sprava/typy'
import {
  NAJVIAC_ZNACIEK,
  novaSablonaMiestnostiSchema,
  poliaZoSablony,
  PRAZDNA_SABLONA,
  zmenySablonyMiestnostiFormularSchema,
  zmenyFormulara,
  znackaZTextu,
  type PoliaSablonyMiestnosti,
} from '@/lib/sprava/vstupy-miestnosti'
import { EditorRiadku, PridanieDoCiselnika } from './EditorRiadku'
import { KartaCiselnika } from './KartaCiselnika'
import { OznamPoradia, usePoradie } from './Poradie'
import { chybyPoli } from './spolocne'
import { ZoznamCiselnika } from './ZoznamCiselnika'

const popisMiestnosti = (m: SablonaMiestnosti) => (m.nazov ? `${m.kod} ${m.nazov}` : m.kod)

/** Rozmery a kusy šablóny v riadku zoznamu: „5,00 × 4,00 m · 2 dvere · 1 okno“. */
export function textUdajovSablony(m: Pick<SablonaMiestnosti, 'dlzka' | 'sirka' | 'dvere' | 'okna'>): string {
  const r = (x: string | null) => (x === null ? '–' : fcislo(x, 2, 3))
  const rozmer = m.dlzka === null && m.sirka === null ? 'bez rozmerov' : `${r(m.dlzka)} × ${r(m.sirka)}${NB}m`
  return `${rozmer} · ${plural(m.dvere, 'dvere', 'dvere', 'dverí')} · ${plural(m.okna, 'okno', 'okná', 'okien')}`
}

/** Odpoveď akcií šablóny (zoznam po zmene, alebo chyba s poľom / konfliktom). */
type ChybaSablony = { ok: false; dovod: string; sprava: string; konflikt?: DruhKonfliktu; pole?: string }
type ZoznamSablony = { miestnosti: SablonaMiestnosti[]; znacky?: string[] }

/**
 * Číselník miestností (Správa → Jednotky a miestnosti → Miestnosti, docs/KONFIGURATOR-DYNAMICKY.md §7.3) – šablóna
 * miestností pre zákazky: kód a názov, **predvolená dĺžka, šírka, dvere a okná, značky** (čipy: značky, podľa ktorých
 * konfigurátory vyberajú predvolené miestnosti, aj vlastná) a **„V novej zákazke“** (nová prázdna zákazka miestnosť
 * dostane; predvolene nie). Aktívne miestnosti s názvom sú čipy „Pridať miestnosť“ v kroku 2. Admin pridáva,
 * upravuje, mení poradie, deaktivuje a maže nepoužité; Rozpočtár číta.
 */
export function Miestnosti({ miestnosti: pociatocne, znacky: pociatocneZnacky, upravy }: { miestnosti: SablonaMiestnosti[]; znacky: string[]; upravy: boolean }) {
  const id = useId()
  const [miestnosti, setMiestnosti] = useState(pociatocne)
  const [znacky, setZnacky] = useState(pociatocneZnacky)
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const prevezmi = useCallback((v: ZoznamSablony) => {
    setMiestnosti(v.miestnosti)
    if (v.znacky) setZnacky(v.znacky)
  }, [])

  const zorad = useCallback(async (ids: string[]) => {
    const v = await zoradSablonyMiestnosti(ids)
    return v.ok ? { ok: true as const, zoznam: v.miestnosti } : { ok: false as const, sprava: v.sprava }
  }, [])
  const onChyba = useCallback((sprava: string) => setHlasenie({ druh: 'chyba', text: sprava }), [])
  const poradie = usePoradie({ polozky: miestnosti, nastav: setMiestnosti, kluc: (m: SablonaMiestnosti) => m.id, nazov: popisMiestnosti, uloz: zorad, onChyba })

  return (
    <KartaCiselnika
      nadpis="Miestnosti"
      popis="Miestnosti, ktoré sa v kroku 2 zákazky pridajú jedným klikom – s predvolenými rozmermi, dverami, oknami a značkami. Kódy bez názvu (z Excelu) sa ako čip neponúkajú."
      idNadpisu={`${id}-nadpis`}
    >
      <RiadokStavu hlasenie={hlasenie} />
      <ZoznamCiselnika
        nazov="Miestnosti"
        atribut="miestnost"
        polozky={miestnosti}
        kluc={(m) => m.id}
        popis={popisMiestnosti}
        aktivna={(m) => m.aktivna}
        stlpce={['Miestnosť', 'Predvolené v zákazke']}
        hlavny={(m) => (
          <>
            {m.nazov || <span className="num">{m.kod}</span>}
            {m.nazov && <span className="ml-2 text-[13px] font-medium text-ink-2 num">{m.kod}</span>}
          </>
        )}
        vedlajsi={(m) => (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* kód bez názvu (z Excelu) slúži iba údaju „Miestnosť“ položiek – čip v kroku 2 nemá */}
            <span className={m.nazov ? 'num' : 'text-ink-2'}>{m.nazov ? textUdajovSablony(m) : 'bez názvu – v kroku 2 sa neponúka'}</span>
            {m.znacky.map((z) => (
              <Chip key={z}>{z}</Chip>
            ))}
            {m.vNovejZakazke && <Chip tone="accent">v novej zákazke</Chip>}
          </span>
        )}
        upravy={upravy}
        otvoreny={otvorena}
        onOtvor={setOtvorena}
        posun={poradie.posun}
        uklada={poradie.uklada}
        kontajner={poradie.kontajner}
        prazdny="Číselník je prázdny. Pridajte prvú miestnosť, napríklad „Kúpeľňa“."
        editor={(m) => (
          <UpravaMiestnosti
            key={m.id}
            m={m}
            znacky={znacky}
            onHotovo={(v, text) => {
              prevezmi(v)
              setHlasenie({ druh: 'ok', text })
            }}
            onZoznam={prevezmi}
            onZavri={() => setOtvorena(null)}
          />
        )}
      />
      <OznamPoradia text={poradie.oznam} />
      {upravy && (
        <NovaMiestnost
          miestnosti={miestnosti}
          znacky={znacky}
          onPridana={(v, kod) => {
            prevezmi(v)
            setHlasenie({ druh: 'ok', text: `Miestnosť „${kod}“ je pridaná na koniec.` })
          }}
        />
      )}
    </KartaCiselnika>
  )
}

/** Hláška akcie pri poli (prvá časť cesty poľa servera, napr. „znacky.0“ → „znacky“). */
const polePodlaServera = (pole: string) => pole.split('.')[0] ?? pole

/** Polia šablóny miestnosti (nová aj úprava): kód, názov, rozmery, dvere, okná, značky, „v novej zákazke“. */
function PoliaSablony({
  polia,
  setPolia,
  chyby,
  setChyby,
  znacky,
  novy = false,
}: {
  polia: PoliaSablonyMiestnosti
  setPolia: Dispatch<SetStateAction<PoliaSablonyMiestnosti>>
  chyby: Record<string, string>
  setChyby: Dispatch<SetStateAction<Record<string, string>>>
  znacky: readonly string[]
  novy?: boolean
}) {
  const zrusChybu = (pole: string) => setChyby((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== pole)))
  const zmen = (k: Exclude<keyof PoliaSablonyMiestnosti, 'znacky' | 'vNovejZakazke'>) => (e: { currentTarget: { value: string } }) => {
    const x = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: x }))
    zrusChybu(k)
  }
  return (
    <>
      <Pole popis="Kód" value={polia.kod} onChange={zmen('kod')} chyba={chyby.kod} maxLength={20} placeholder={novy ? 'napr. 1.05' : undefined} className="w-32" />
      <Pole
        popis={novy ? 'Názov (nepovinný)' : 'Názov'}
        value={polia.nazov}
        onChange={zmen('nazov')}
        chyba={chyby.nazov}
        maxLength={200}
        placeholder={novy ? 'napr. Kúpeľňa' : undefined}
        className="min-w-0 flex-1 basis-52"
      />
      <div className="flex basis-full flex-wrap items-start gap-4" data-rz="rozmery-sablony">
        <Pole popis="Dĺžka" jednotka="m" inputMode="decimal" value={polia.dlzka} onChange={zmen('dlzka')} chyba={chyby.dlzka} className="w-28" />
        <Pole popis="Šírka" jednotka="m" inputMode="decimal" value={polia.sirka} onChange={zmen('sirka')} chyba={chyby.sirka} className="w-28" />
        <Pole popis="Dvere" jednotka="ks" inputMode="numeric" value={polia.dvere} onChange={zmen('dvere')} chyba={chyby.dvere} className="w-24" />
        <Pole popis="Okná" jednotka="ks" inputMode="numeric" value={polia.okna} onChange={zmen('okna')} chyba={chyby.okna} className="w-24" />
      </div>
      <ZnackySablony
        vybrane={polia.znacky}
        ponuka={znacky}
        chyba={chyby.znacky}
        onZmena={(z) => {
          setPolia((p) => ({ ...p, znacky: z }))
          zrusChybu('znacky')
        }}
      />
      <Zaskrtnutie
        popis="V novej zákazke"
        napoveda="Nová prázdna zákazka túto miestnosť dostane hneď – netreba ju pridávať v kroku 2."
        checked={polia.vNovejZakazke}
        onChange={(v) => setPolia((p) => ({ ...p, vNovejZakazke: v }))}
        className="basis-full"
        rz="v-novej-zakazke"
      />
    </>
  )
}

/** Čip značky: zaškrtnutie v pilulke (vybraná = akcentová plocha). */
const CIP_ZNACKY =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-card py-1 pl-2.5 pr-3.5 text-[13px] font-bold text-ink ramik-pola transition-colors duration-150 hover:bg-card-2 has-[:checked]:bg-accent-soft has-[:checked]:text-accent-ink'

/**
 * Značky miestnosti ako čipy so zaškrtnutím (`fieldset` / `legend`): značky z definícií konfigurátorov a zo šablón,
 * vybrané navyše; „Pridať značku“ pridá vlastnú (malé písmená bez diakritiky; Enter v poli ju pridá – formulár sa
 * neodošle).
 */
function ZnackySablony({ vybrane, ponuka, chyba, onZmena }: { vybrane: string[]; ponuka: readonly string[]; chyba?: string; onZmena: (z: string[]) => void }) {
  const id = useId()
  const [vlastna, setVlastna] = useState('')
  const [chybaVlastnej, setChybaVlastnej] = useState<string | null>(null)
  const vsetky = [...new Set([...ponuka, ...vybrane])].sort((a, b) => a.localeCompare(b, 'sk'))
  const prepni = (z: string, zapnut: boolean) => onZmena(zapnut ? [...vybrane, z] : vybrane.filter((x) => x !== z))
  const pridaj = () => {
    const z = znackaZTextu(vlastna)
    if (!z) return setChybaVlastnej('Značka musí obsahovať aspoň jedno písmeno alebo číslicu, napríklad „satnik“.')
    if (!vybrane.includes(z) && vybrane.length >= NAJVIAC_ZNACIEK) return setChybaVlastnej(`Miestnosť smie mať najviac ${NAJVIAC_ZNACIEK} značiek.`)
    setChybaVlastnej(null)
    setVlastna('')
    if (!vybrane.includes(z)) onZmena([...vybrane, z])
  }
  const chybaPola = chybaVlastnej ?? chyba
  return (
    <fieldset className="min-w-0 basis-full" aria-describedby={`${id}-p`} data-rz="znacky-sablony">
      <legend className={TRIEDA_STITKU}>Značky</legend>
      <p id={`${id}-p`} className="mt-0.5 text-[13px] font-medium text-ink-2">
        Podľa značiek konfigurátory vyberajú predvolené miestnosti – napríklad dlažbu do miestností so značkou „mokra“.
      </p>
      {vsetky.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {vsetky.map((z) => (
            <label key={z} className={CIP_ZNACKY} data-znacka={z}>
              <input type="checkbox" checked={vybrane.includes(z)} onChange={(e) => prepni(z, e.currentTarget.checked)} />
              {z}
            </label>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <Pole
          popis="Vlastná značka"
          value={vlastna}
          onChange={(e) => {
            setVlastna(e.currentTarget.value)
            setChybaVlastnej(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              pridaj()
            }
          }}
          chyba={chybaPola}
          maxLength={40}
          placeholder="napr. satnik"
          className="w-full sm:w-52"
        />
        {/* vedľa poľa zarovnané s ním (pod štítkom); na úzkej obrazovke pod poľom */}
        <Button variant="secondary" onClick={pridaj} className="sm:mt-[26px]">
          Pridať značku
        </Button>
      </div>
    </fieldset>
  )
}

function UpravaMiestnosti({
  m,
  znacky,
  onHotovo,
  onZoznam,
  onZavri,
}: {
  m: SablonaMiestnosti
  znacky: readonly string[]
  onHotovo: (v: ZoznamSablony, text: string) => void
  onZoznam: (v: ZoznamSablony) => void
  onZavri: () => void
}) {
  const [polia, setPolia] = useState<PoliaSablonyMiestnosti>(() => poliaZoSablony(m))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const nacitajZnova = async () => {
    const v = await sablonaMiestnostiSpravy()
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZoznam(v)
    const cerstva = v.miestnosti.find((x) => x.id === m.id)
    if (cerstva) setPolia(poliaZoSablony(cerstva))
    setHlasenie({ druh: 'ok', text: 'Načítané znova. Ak treba, zmenu zopakujte.' })
  }
  const chybaOdpovede = (v: ChybaSablony) => {
    if (v.konflikt === 'duplicita') {
      setHlasenie(null)
      return setChyby({ kod: v.sprava })
    }
    if (v.pole) {
      setHlasenie(null)
      return setChyby({ [polePodlaServera(v.pole)]: v.sprava })
    }
    setHlasenie({
      druh: 'chyba',
      text: v.sprava,
      akcia: v.konflikt === 'subezna' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
    })
  }

  return (
    <EditorRiadku
      nazov={`Úprava miestnosti ${popisMiestnosti(m)}`}
      aktivna={m.aktivna}
      hlasenie={hlasenie}
      popisStavu={m.aktivna ? 'Neaktívna miestnosť sa v nových zákazkách nebude ponúkať. Existujúce zákazky sa nezmenia.' : 'Miestnosť sa znova bude ponúkať v nových zákazkách.'}
      onZrus={onZavri}
      onUloz={async () => {
        const zmeny = zmenyFormulara(polia, m)
        if (Object.keys(zmeny).length === 0) return onZavri()
        const v = zmenySablonyMiestnostiFormularSchema.safeParse(zmeny)
        if (!v.success) return setChyby(chybyPoli(v.error))
        setChyby({})
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravMiestnostSablony(m.id, zmeny, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        onHotovo(o, `Miestnosť „${v.data.kod ?? m.kod}“ je uložená.`)
        onZavri()
      }}
      onPrepniAktivnu={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravMiestnostSablony(m.id, { aktivna: !m.aktivna }, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        setHlasenie(null)
        onHotovo(o, m.aktivna ? `Miestnosť „${m.kod}“ je deaktivovaná.` : `Miestnosť „${m.kod}“ je znova aktívna.`)
      }}
      coZmazat={`miestnosť „${m.kod}“`}
      onZmaz={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
        const o = await zmazSablonuMiestnosti(m.id, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        onHotovo(o, `Miestnosť „${m.kod}“ je zmazaná.`)
        onZavri()
      }}
    >
      <PoliaSablony polia={polia} setPolia={setPolia} chyby={chyby} setChyby={setChyby} znacky={znacky} />
    </EditorRiadku>
  )
}

function NovaMiestnost({ miestnosti, znacky, onPridana }: { miestnosti: readonly SablonaMiestnosti[]; znacky: readonly string[]; onPridana: (v: ZoznamSablony, kod: string) => void }) {
  const [polia, setPolia] = useState<PoliaSablonyMiestnosti>(PRAZDNA_SABLONA)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  return (
    <PridanieDoCiselnika
      nazov="Nová miestnosť"
      hlasenie={hlasenie}
      onPridaj={async () => {
        const v = novaSablonaMiestnostiSchema.safeParse(polia)
        const noveChyby = v.success ? {} : chybyPoli(v.error)
        const k = polia.kod.trim().toLocaleLowerCase('sk')
        if (!noveChyby.kod && miestnosti.some((x) => x.kod.toLocaleLowerCase('sk') === k)) noveChyby.kod = `Miestnosť s kódom „${polia.kod.trim()}“ už v číselníku je.`
        setChyby(noveChyby)
        if (Object.keys(noveChyby).length > 0) return
        setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
        const o = await zalozMiestnostSablony(polia)
        if (!o.ok) {
          setHlasenie(null)
          if (o.dovod === 'konflikt') return setChyby({ kod: o.sprava })
          if (o.pole) return setChyby({ [polePodlaServera(o.pole)]: o.sprava })
          return setHlasenie({ druh: 'chyba', text: o.sprava })
        }
        setHlasenie(null)
        setPolia(PRAZDNA_SABLONA)
        onPridana(o, polia.kod.trim())
      }}
    >
      <PoliaSablony polia={polia} setPolia={setPolia} chyby={chyby} setChyby={setChyby} znacky={znacky} novy />
    </PridanieDoCiselnika>
  )
}
