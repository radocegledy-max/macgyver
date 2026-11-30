'use client'

import { useCallback, useMemo, useState } from 'react'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { DruhKonfliktu } from '@/lib/data/odpovede'
import { plural } from '@/lib/kalkulacia/format'
import { upravSablonuSekcie, zalozSablonuSekcie, zmazSablonuSekcie, zoradSablonySekcii, zoznamSablonSekcii } from '@/lib/sprava/akcie'
import type { SablonaSekcie } from '@/lib/sprava/typy'
import { sablonaSekcieSchema } from '@/lib/sprava/vstupy'
import { EditorRiadku, PridanieDoCiselnika } from './EditorRiadku'
import { OznamPoradia, usePoradie } from './Poradie'
import { vetaPremenovaniaSekcie } from './sekcie'
import { chybyPoli } from './spolocne'
import { Pole } from '@/components/ui/Pole'
import { ZoznamCiselnika } from './ZoznamCiselnika'

export type SekcieModuluProps = {
  modulKod: string
  nazovModulu: string
  /** šablóny sekcií (môžu byť aj iných modulov – zoznam si vyberie svoje) */
  sablony: readonly SablonaSekcie[]
  /** nové šablóny tohto modulu po zmene (zoradené, premenované, pridané) */
  nastavModul: (noveModulu: SablonaSekcie[]) => void
  /** Admin: poradie, úprava a pridanie; Rozpočtár iba číta */
  upravy: boolean
}

/**
 * Šablóna sekcií jedného konfigurátora (= kroky konfigurátora a sekcie novej zákazky) – zdieľaná obrazovkami
 * Číselníky → Sekcie konfigurátorov a Nastavenia konfigurátora: zoznam v poradí, zmena poradia tlačidlami Hore / Dole
 * (s oznámením), premenovanie (premenuje aj sekciu položiek cenníka), deaktivácia a pridanie novej sekcie na koniec.
 */
export function SekcieModulu({ modulKod, nazovModulu, sablony, nastavModul, upravy }: SekcieModuluProps) {
  const sekcie = useMemo(() => sablony.filter((s) => s.modulKod === modulKod), [sablony, modulKod])
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const zorad = useCallback(
    async (ids: string[]) => {
      const v = await zoradSablonySekcii(modulKod, ids)
      return v.ok ? { ok: true as const, zoznam: v.sablony } : { ok: false as const, sprava: v.sprava }
    },
    [modulKod],
  )
  const onChyba = useCallback((sprava: string) => setHlasenie({ druh: 'chyba', text: sprava }), [])
  const poradie = usePoradie({
    polozky: sekcie,
    nastav: nastavModul,
    kluc: (s: SablonaSekcie) => s.id,
    nazov: (s: SablonaSekcie) => s.nazov,
    uloz: zorad,
    onChyba,
  })

  return (
    <>
      <RiadokStavu hlasenie={hlasenie} />
      <ZoznamCiselnika
        nazov={`Sekcie konfigurátora ${nazovModulu}`}
        atribut="sekcia"
        polozky={sekcie}
        kluc={(s) => s.id}
        popis={(s) => s.nazov}
        aktivna={(s) => s.aktivna}
        stlpce={['Sekcia', 'V cenníku']}
        hlavny={(s) => s.nazov}
        vedlajsi={(s) => plural(s.pocetPoloziek, 'položka', 'položky', 'položiek')}
        upravy={upravy}
        otvoreny={otvorena}
        onOtvor={setOtvorena}
        posun={poradie.posun}
        uklada={poradie.uklada}
        kontajner={poradie.kontajner}
        prazdny={
          upravy
            ? 'Konfigurátor zatiaľ nemá žiadnu sekciu – nová zákazka ho dostane bez krokov. Pridajte prvú sekciu nižšie.'
            : 'Konfigurátor zatiaľ nemá žiadnu sekciu.'
        }
        editor={(s) => (
          <UpravaSekcie
            key={s.id}
            s={s}
            nazovModulu={nazovModulu}
            onHotovo={(zoznam, text) => {
              nastavModul(zoznam)
              setHlasenie({ druh: 'ok', text })
            }}
            onZoznam={nastavModul}
            onZavri={() => setOtvorena(null)}
          />
        )}
      />
      <OznamPoradia text={poradie.oznam} />
      {upravy && (
        <NovaSekcia
          modulKod={modulKod}
          sekcie={sekcie}
          onPridana={(zoznam, nazov) => {
            nastavModul(zoznam)
            setHlasenie({ druh: 'ok', text: `Sekcia „${nazov}“ je pridaná na koniec.` })
          }}
        />
      )}
    </>
  )
}

function UpravaSekcie({
  s,
  nazovModulu,
  onHotovo,
  onZoznam,
  onZavri,
}: {
  s: SablonaSekcie
  nazovModulu: string
  onHotovo: (zoznam: SablonaSekcie[], text: string) => void
  onZoznam: (zoznam: SablonaSekcie[]) => void
  onZavri: () => void
}) {
  const [nazov, setNazov] = useState(s.nazov)
  const [chyba, setChyba] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const nacitajZnova = async () => {
    const v = await zoznamSablonSekcii(s.modulKod)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZoznam(v.sablony)
    setNazov(v.sablony.find((x) => x.id === s.id)?.nazov ?? nazov)
    setHlasenie({ druh: 'ok', text: 'Načítané znova. Ak treba, zmenu zopakujte.' })
  }
  const chybaOdpovede = (v: { dovod: string; sprava: string; konflikt?: DruhKonfliktu }) =>
    setHlasenie({
      druh: 'chyba',
      text: v.sprava,
      akcia: v.konflikt === 'subezna' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
    })

  return (
    <EditorRiadku
      nazov={`Úprava sekcie ${s.nazov}`}
      aktivna={s.aktivna}
      hlasenie={hlasenie}
      popisStavu={
        s.aktivna
          ? 'Neaktívna sekcia sa nedáva do nových zákaziek. Položky cenníka v nej ostanú.'
          : 'Sekcia sa znova bude dávať do nových zákaziek.'
      }
      onZrus={onZavri}
      onUloz={async () => {
        const v = sablonaSekcieSchema.shape.nazov.safeParse(nazov)
        if (!v.success) return setChyba(v.error.issues[0]?.message ?? 'Názov nie je platný.')
        setChyba(null)
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravSablonuSekcie(s.id, { nazov }, s.verziaRiadku)
        if (!o.ok) {
          if (o.konflikt === 'duplicita') {
            setHlasenie(null)
            return setChyba(o.sprava)
          }
          return chybaOdpovede(o)
        }
        // kde sa premenovala: cenník aj kroky konfigurátora (k23 b-A2)
        onHotovo(o.sablony, vetaPremenovaniaSekcie(v.data, o.premenovanePolozky, nazovModulu, o.kroky))
        onZavri()
      }}
      onPrepniAktivnu={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravSablonuSekcie(s.id, { aktivna: !s.aktivna }, s.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        setHlasenie(null)
        onHotovo(o.sablony, s.aktivna ? `Sekcia „${s.nazov}“ je deaktivovaná.` : `Sekcia „${s.nazov}“ je znova aktívna.`)
      }}
      // krok bez položiek cenníka sa dá zmazať (sekcie existujúcich zákaziek sú ich kópie a ostanú)
      {...(s.pocetPoloziek === 0
        ? {
            coZmazat: `sekciu „${s.nazov}“`,
            onZmaz: async () => {
              setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
              const o = await zmazSablonuSekcie(s.id, s.verziaRiadku)
              if (!o.ok) return chybaOdpovede(o)
              onHotovo(o.sablony, `Sekcia „${s.nazov}“ je zmazaná. Existujúce zákazky ju majú ďalej.`)
              onZavri()
            },
          }
        : {})}
    >
      <Pole
        popis="Názov sekcie"
        value={nazov}
        onChange={(e) => {
          setNazov(e.currentTarget.value)
          setChyba(null)
        }}
        chyba={chyba}
        maxLength={200}
        napoveda={s.pocetPoloziek > 0 ? `Nový názov dostane sekcia aj pri ${plural(s.pocetPoloziek, 'položke', 'položkách', 'položkách')} v cenníku.` : undefined}
        className="min-w-0 flex-1 basis-64"
      />
    </EditorRiadku>
  )
}

function NovaSekcia({
  modulKod,
  sekcie,
  onPridana,
}: {
  modulKod: string
  sekcie: readonly SablonaSekcie[]
  onPridana: (zoznam: SablonaSekcie[], nazov: string) => void
}) {
  const [nazov, setNazov] = useState('')
  const [chyba, setChyba] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  return (
    <PridanieDoCiselnika
      nazov="Nová sekcia"
      hlasenie={hlasenie}
      onPridaj={async () => {
        const v = sablonaSekcieSchema.safeParse({ modulKod, nazov })
        if (!v.success) return setChyba(chybyPoli(v.error).nazov ?? v.error.issues[0]?.message ?? 'Názov nie je platný.')
        const n = v.data.nazov.toLocaleLowerCase('sk')
        const ista = sekcie.find((x) => x.nazov.toLocaleLowerCase('sk') === n)
        if (ista) return setChyba(`Sekcia „${ista.nazov}“ už v konfigurátore je${ista.aktivna ? '' : ' (neaktívna – stačí ju znova aktivovať)'}.`)
        setChyba(null)
        setHlasenie({ druh: 'pracuje', text: 'Pridáva sa…' })
        const o = await zalozSablonuSekcie({ modulKod, nazov })
        if (!o.ok) {
          setHlasenie(null)
          return o.dovod === 'konflikt' ? setChyba(o.sprava) : setHlasenie({ druh: 'chyba', text: o.sprava })
        }
        setHlasenie(null)
        setNazov('')
        onPridana(o.sablony, v.data.nazov)
      }}
    >
      <Pole
        popis="Názov sekcie"
        value={nazov}
        onChange={(e) => {
          setNazov(e.currentTarget.value)
          setChyba(null)
        }}
        chyba={chyba}
        maxLength={200}
        placeholder="napr. Práce murárske"
        className="flex-1 basis-64"
      />
    </PridanieDoCiselnika>
  )
}
