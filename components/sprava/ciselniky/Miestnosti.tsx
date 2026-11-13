'use client'

import { useCallback, useId, useState } from 'react'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import type { DruhKonfliktu } from '@/lib/data/odpovede'
import { upravSablonuMiestnosti, zalozSablonuMiestnosti, zmazSablonuMiestnosti, zoradSablonyMiestnosti, zoznamSablonMiestnosti } from '@/lib/sprava/akcie'
import type { SablonaMiestnosti } from '@/lib/sprava/typy'
import { sablonaMiestnostiSchema } from '@/lib/sprava/vstupy'
import { EditorRiadku, PridanieDoCiselnika } from './EditorRiadku'
import { KartaCiselnika } from './KartaCiselnika'
import { OznamPoradia, usePoradie } from './Poradie'
import { chybyPoli, PoleSpravy } from './spolocne'
import { ZoznamCiselnika } from './ZoznamCiselnika'

const popisMiestnosti = (m: SablonaMiestnosti) => (m.nazov ? `${m.kod} ${m.nazov}` : m.kod)

/**
 * Číselník miestností: kód (1.01 …) a názov, poradie, aktívna – šablóna miestností pre zákazky. Admin pridáva,
 * upravuje kód aj názov, mení poradie a deaktivuje; Rozpočtár číta.
 */
export function Miestnosti({ miestnosti: pociatocne, upravy }: { miestnosti: SablonaMiestnosti[]; upravy: boolean }) {
  const id = useId()
  const [miestnosti, setMiestnosti] = useState(pociatocne)
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const zorad = useCallback(async (ids: string[]) => {
    const v = await zoradSablonyMiestnosti(ids)
    return v.ok ? { ok: true as const, zoznam: v.miestnosti } : { ok: false as const, sprava: v.sprava }
  }, [])
  const onChyba = useCallback((sprava: string) => setHlasenie({ druh: 'chyba', text: sprava }), [])
  const poradie = usePoradie({ polozky: miestnosti, nastav: setMiestnosti, kluc: (m: SablonaMiestnosti) => m.id, nazov: popisMiestnosti, uloz: zorad, onChyba })

  return (
    <KartaCiselnika
      nadpis="Miestnosti"
      popis="Šablóna miestností pre zákazky: kód a názov, napríklad 1.01 Chodba."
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
        stlpce={['Kód', 'Názov']}
        hlavny={(m) => <span className="num">{m.kod}</span>}
        vedlajsi={(m) => m.nazov || '—'}
        upravy={upravy}
        otvoreny={otvorena}
        onOtvor={setOtvorena}
        posun={poradie.posun}
        uklada={poradie.uklada}
        kontajner={poradie.kontajner}
        prazdny="Číselník je prázdny. Pridajte prvú miestnosť, napríklad „1.01 Chodba“."
        editor={(m) => (
          <UpravaMiestnosti
            key={m.id}
            m={m}
            onHotovo={(zoznam, text) => {
              setMiestnosti(zoznam)
              setHlasenie({ druh: 'ok', text })
            }}
            onZoznam={setMiestnosti}
            onZavri={() => setOtvorena(null)}
          />
        )}
      />
      <OznamPoradia text={poradie.oznam} />
      {upravy && (
        <NovaMiestnost
          miestnosti={miestnosti}
          onPridana={(zoznam, kod) => {
            setMiestnosti(zoznam)
            setHlasenie({ druh: 'ok', text: `Miestnosť „${kod}“ je pridaná na koniec.` })
          }}
        />
      )}
    </KartaCiselnika>
  )
}

function UpravaMiestnosti({
  m,
  onHotovo,
  onZoznam,
  onZavri,
}: {
  m: SablonaMiestnosti
  onHotovo: (zoznam: SablonaMiestnosti[], text: string) => void
  onZoznam: (zoznam: SablonaMiestnosti[]) => void
  onZavri: () => void
}) {
  const [polia, setPolia] = useState({ kod: m.kod, nazov: m.nazov })
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const nacitajZnova = async () => {
    const v = await zoznamSablonMiestnosti()
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZoznam(v.miestnosti)
    const cerstva = v.miestnosti.find((x) => x.id === m.id)
    if (cerstva) setPolia({ kod: cerstva.kod, nazov: cerstva.nazov })
    setHlasenie({ druh: 'ok', text: 'Načítané znova. Ak treba, zmenu zopakujte.' })
  }
  const chybaOdpovede = (v: { dovod: string; sprava: string; konflikt?: DruhKonfliktu }) => {
    if (v.konflikt === 'duplicita') {
      setHlasenie(null)
      return setChyby({ kod: v.sprava })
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
        const v = sablonaMiestnostiSchema.safeParse(polia)
        if (!v.success) return setChyby(chybyPoli(v.error))
        setChyby({})
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravSablonuMiestnosti(m.id, polia, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        onHotovo(o.miestnosti, `Miestnosť „${v.data.kod}“ je uložená.`)
        onZavri()
      }}
      onPrepniAktivnu={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravSablonuMiestnosti(m.id, { aktivna: !m.aktivna }, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        setHlasenie(null)
        onHotovo(o.miestnosti, m.aktivna ? `Miestnosť „${m.kod}“ je deaktivovaná.` : `Miestnosť „${m.kod}“ je znova aktívna.`)
      }}
      coZmazat={`miestnosť „${m.kod}“`}
      onZmaz={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
        const o = await zmazSablonuMiestnosti(m.id, m.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        onHotovo(o.miestnosti, `Miestnosť „${m.kod}“ je zmazaná.`)
        onZavri()
      }}
    >
      <PoleSpravy
        popis="Kód"
        naSivom
        value={polia.kod}
        onChange={(e) => {
          const kod = e.currentTarget.value
          setPolia((p) => ({ ...p, kod }))
          setChyby({})
        }}
        chyba={chyby.kod}
        maxLength={20}
        className="w-32"
      />
      <PoleSpravy
        popis="Názov"
        naSivom
        value={polia.nazov}
        onChange={(e) => {
          const nazov = e.currentTarget.value
          setPolia((p) => ({ ...p, nazov }))
        }}
        chyba={chyby.nazov}
        maxLength={200}
        className="min-w-0 flex-1 basis-52"
      />
    </EditorRiadku>
  )
}

function NovaMiestnost({ miestnosti, onPridana }: { miestnosti: readonly SablonaMiestnosti[]; onPridana: (zoznam: SablonaMiestnosti[], kod: string) => void }) {
  const [polia, setPolia] = useState({ kod: '', nazov: '' })
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  return (
    <PridanieDoCiselnika
      nazov="Nová miestnosť"
      hlasenie={hlasenie}
      onPridaj={async () => {
        const v = sablonaMiestnostiSchema.safeParse(polia)
        const noveChyby = v.success ? {} : chybyPoli(v.error)
        const k = polia.kod.trim().toLocaleLowerCase('sk')
        if (!noveChyby.kod && miestnosti.some((x) => x.kod.toLocaleLowerCase('sk') === k)) noveChyby.kod = `Miestnosť s kódom „${polia.kod.trim()}“ už v číselníku je.`
        setChyby(noveChyby)
        if (Object.keys(noveChyby).length > 0) return
        setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
        const o = await zalozSablonuMiestnosti(polia)
        if (!o.ok) {
          setHlasenie(null)
          return o.dovod === 'konflikt' ? setChyby({ kod: o.sprava }) : setHlasenie({ druh: 'chyba', text: o.sprava })
        }
        setHlasenie(null)
        setPolia({ kod: '', nazov: '' })
        onPridana(o.miestnosti, polia.kod.trim())
      }}
    >
      <PoleSpravy
        popis="Kód"
        naSivom
        value={polia.kod}
        onChange={(e) => {
          const kod = e.currentTarget.value
          setPolia((p) => ({ ...p, kod }))
          setChyby({})
        }}
        chyba={chyby.kod}
        maxLength={20}
        placeholder="napr. 1.05"
        className="w-32"
      />
      <PoleSpravy
        popis="Názov (nepovinný)"
        naSivom
        value={polia.nazov}
        onChange={(e) => {
          const nazov = e.currentTarget.value
          setPolia((p) => ({ ...p, nazov }))
        }}
        chyba={chyby.nazov}
        maxLength={200}
        placeholder="napr. Kúpeľňa"
        className="flex-1 basis-52"
      />
    </PridanieDoCiselnika>
  )
}
