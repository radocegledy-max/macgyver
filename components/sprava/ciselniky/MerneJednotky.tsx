'use client'

import { useCallback, useId, useState } from 'react'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { upravMernuJednotku, zmazMernuJednotku, zalozMernuJednotku, zoradMerneJednotky, zoznamMernychJednotiek } from '@/lib/sprava/akcie'
import type { MernaJednotka } from '@/lib/sprava/typy'
import { mernaJednotkaSchema } from '@/lib/sprava/vstupy'
import { EditorRiadku, PridanieDoCiselnika } from './EditorRiadku'
import { OznamPoradia, usePoradie } from './Poradie'
import { chybyPoli, PoleSpravy } from './spolocne'
import { KartaCiselnika } from './KartaCiselnika'
import { ZoznamCiselnika } from './ZoznamCiselnika'

/**
 * Číselník merných jednotiek: značka (po založení sa nemení), názov, poradie (poradie vo výbere MJ), aktívna.
 * Admin pridáva na koniec, mení názov a poradie, deaktivuje; nepoužitú jednotku (žiadna položka cenníka ani zákazky)
 * môže zmazať. Rozpočtár číta.
 */
export function MerneJednotky({ jednotky: pociatocne, upravy }: { jednotky: MernaJednotka[]; upravy: boolean }) {
  const id = useId()
  const [jednotky, setJednotky] = useState(pociatocne)
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const zorad = useCallback(async (znacky: string[]) => {
    const v = await zoradMerneJednotky(znacky)
    return v.ok ? { ok: true as const, zoznam: v.jednotky } : { ok: false as const, sprava: v.sprava }
  }, [])
  const onChyba = useCallback((sprava: string) => setHlasenie({ druh: 'chyba', text: sprava }), [])
  const poradie = usePoradie({
    polozky: jednotky,
    nastav: setJednotky,
    kluc: (j: MernaJednotka) => j.znacka,
    nazov: (j: MernaJednotka) => j.znacka,
    uloz: zorad,
    onChyba,
  })

  return (
    <KartaCiselnika
      nadpis="Merné jednotky"
      popis="Jednotky na výber pri položkách cenníka a zákaziek, v tomto poradí. Značka sa po založení nemení – nepotrebnú jednotku deaktivujte."
      idNadpisu={`${id}-nadpis`}
    >
      <RiadokStavu hlasenie={hlasenie} />
      <ZoznamCiselnika
        nazov="Merné jednotky"
        atribut="mj"
        polozky={jednotky}
        kluc={(j) => j.znacka}
        popis={(j) => j.znacka}
        aktivna={(j) => j.aktivna}
        stlpce={['Značka', 'Názov']}
        hlavny={(j) => j.znacka}
        vedlajsi={(j) => j.nazov || '—'}
        upravy={upravy}
        otvoreny={otvorena}
        onOtvor={setOtvorena}
        posun={poradie.posun}
        uklada={poradie.uklada}
        kontajner={poradie.kontajner}
        prazdny="Číselník je prázdny. Pridajte prvú jednotku, napríklad „m²“."
        editor={(j) => (
          <UpravaJednotky
            key={j.znacka}
            j={j}
            onHotovo={(zoznam, text) => {
              setJednotky(zoznam)
              setHlasenie({ druh: 'ok', text })
            }}
            onZoznam={setJednotky}
            onZavri={() => setOtvorena(null)}
          />
        )}
      />
      <OznamPoradia text={poradie.oznam} />
      {upravy && (
        <NovaJednotka
          jednotky={jednotky}
          onPridana={(zoznam, znacka) => {
            setJednotky(zoznam)
            setHlasenie({ druh: 'ok', text: `Jednotka „${znacka}“ je pridaná na koniec.` })
          }}
        />
      )}
    </KartaCiselnika>
  )
}

function UpravaJednotky({
  j,
  onHotovo,
  onZoznam,
  onZavri,
}: {
  j: MernaJednotka
  onHotovo: (zoznam: MernaJednotka[], text: string) => void
  onZoznam: (zoznam: MernaJednotka[]) => void
  onZavri: () => void
}) {
  const [nazov, setNazov] = useState(j.nazov)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const nacitajZnova = async () => {
    const v = await zoznamMernychJednotiek()
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZoznam(v.jednotky)
    setNazov(v.jednotky.find((x) => x.znacka === j.znacka)?.nazov ?? nazov)
    setHlasenie({ druh: 'ok', text: 'Načítané znova. Ak treba, zmenu zopakujte.' })
  }

  const odpoved = (v: Awaited<ReturnType<typeof upravMernuJednotku>>, text: string, zavriet: boolean) => {
    if (!v.ok) {
      return setHlasenie({
        druh: 'chyba',
        text: v.sprava,
        akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
      })
    }
    onHotovo(v.jednotky, text)
    if (zavriet) onZavri()
    else setHlasenie(null)
  }

  return (
    <EditorRiadku
      nazov={`Úprava jednotky ${j.znacka}`}
      aktivna={j.aktivna}
      hlasenie={hlasenie}
      popisStavu={
        j.aktivna
          ? 'Neaktívna jednotka sa už neponúka na výber; položky, ktoré ju majú, si ju nechajú.'
          : 'Jednotka sa znova bude ponúkať na výber.'
      }
      onZrus={onZavri}
      onUloz={async () => {
        const v = mernaJednotkaSchema.shape.nazov.safeParse(nazov)
        if (!v.success) return setHlasenie({ druh: 'chyba', text: v.error.issues[0]?.message ?? 'Názov nie je platný.' })
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        odpoved(await upravMernuJednotku(j.znacka, { nazov }, j.verziaRiadku), `Jednotka „${j.znacka}“ je uložená.`, true)
      }}
      onPrepniAktivnu={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        odpoved(
          await upravMernuJednotku(j.znacka, { aktivna: !j.aktivna }, j.verziaRiadku),
          j.aktivna ? `Jednotka „${j.znacka}“ je deaktivovaná.` : `Jednotka „${j.znacka}“ je znova aktívna.`,
          false,
        )
      }}
      coZmazat={`jednotku „${j.znacka}“`}
      onZmaz={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
        odpoved(await zmazMernuJednotku(j.znacka, j.verziaRiadku), `Jednotka „${j.znacka}“ je zmazaná.`, true)
      }}
    >
      <p className="w-full text-xs text-ink-2">
        Značka <span className="font-semibold text-ink">{j.znacka}</span> sa nemení.
      </p>
      <PoleSpravy popis="Názov" naSivom value={nazov} onChange={(e) => setNazov(e.currentTarget.value)} maxLength={100} className="min-w-0 flex-1 basis-56" />
    </EditorRiadku>
  )
}

function NovaJednotka({ jednotky, onPridana }: { jednotky: readonly MernaJednotka[]; onPridana: (zoznam: MernaJednotka[], znacka: string) => void }) {
  const [znacka, setZnacka] = useState('')
  const [nazov, setNazov] = useState('')
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  return (
    <PridanieDoCiselnika
      nazov="Nová merná jednotka"
      hlasenie={hlasenie}
      onPridaj={async () => {
        const v = mernaJednotkaSchema.safeParse({ znacka, nazov })
        const noveChyby = v.success ? {} : chybyPoli(v.error)
        const z = znacka.trim().toLocaleLowerCase('sk')
        if (!noveChyby.znacka && jednotky.some((j) => j.znacka.toLocaleLowerCase('sk') === z)) noveChyby.znacka = `Jednotka „${znacka.trim()}“ už v číselníku je.`
        setChyby(noveChyby)
        if (Object.keys(noveChyby).length > 0) return
        setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
        const o = await zalozMernuJednotku({ znacka, nazov })
        if (!o.ok) {
          setHlasenie(null)
          return o.dovod === 'konflikt' ? setChyby({ znacka: o.sprava }) : setHlasenie({ druh: 'chyba', text: o.sprava })
        }
        setHlasenie(null)
        setZnacka('')
        setNazov('')
        onPridana(o.jednotky, znacka.trim())
      }}
    >
      <PoleSpravy
        popis="Značka"
        naSivom
        value={znacka}
        onChange={(e) => {
          setZnacka(e.currentTarget.value)
          setChyby({})
        }}
        chyba={chyby.znacka}
        maxLength={20}
        placeholder="napr. m³"
        className="w-36"
      />
      <PoleSpravy popis="Názov (nepovinný)" naSivom value={nazov} onChange={(e) => setNazov(e.currentTarget.value)} chyba={chyby.nazov} maxLength={100} placeholder="napr. meter kubický" className="flex-1 basis-56" />
    </PridanieDoCiselnika>
  )
}
