'use client'

import { useCallback, useId, useMemo, useState } from 'react'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, MODULY, modulPodlaKodu } from '@/lib/moduly'
import { upravSablonuSekcie, zalozSablonuSekcie, zoradSablonySekcii, zoznamSablonSekcii } from '@/lib/sprava/akcie'
import type { SablonaSekcie } from '@/lib/sprava/typy'
import { sablonaSekcieSchema } from '@/lib/sprava/vstupy'
import { EditorRiadku, PridanieDoCiselnika } from './EditorRiadku'
import { KartaCiselnika } from './KartaCiselnika'
import { OznamPoradia, usePoradie } from './Poradie'
import { chybyPoli, PoleSpravy, VYBER_V_KARTE } from './spolocne'
import { ZoznamCiselnika } from './ZoznamCiselnika'

/** Šablóny jedného modulu nahradia tie v celom zozname (ostatné moduly ostanú, poradie v module podľa `noveModulu`). */
function nahradModul(vsetky: readonly SablonaSekcie[], modulKod: string, noveModulu: readonly SablonaSekcie[]): SablonaSekcie[] {
  return [...vsetky.filter((s) => s.modulKod !== modulKod), ...noveModulu]
}

/**
 * Číselník sekcií konfigurátorov: výber konfigurátora (18) a jeho šablóna sekcií v poradí – sekcie sú kroky
 * konfigurátora v nových zákazkách. Admin pridáva, premenúva (premenuje aj sekciu položiek cenníka), mení poradie a
 * deaktivuje; Rozpočtár číta. Zvolený konfigurátor je v adrese (`onModul`).
 */
export function SekcieKonfiguratorov({
  sablony: pociatocne,
  modulKod,
  onModul,
  upravy,
}: {
  sablony: SablonaSekcie[]
  modulKod: string
  onModul: (kod: string) => void
  upravy: boolean
}) {
  const id = useId()
  const [sablony, setSablony] = useState(pociatocne)
  const pocty = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of sablony) if (s.aktivna) m.set(s.modulKod, (m.get(s.modulKod) ?? 0) + 1)
    return m
  }, [sablony])
  const modul = modulPodlaKodu(modulKod) ?? MODULY[0]!

  return (
    <KartaCiselnika
      nadpis="Sekcie konfigurátorov"
      popis="Sekcie sú kroky konfigurátora: nová zákazka ich dostane v tomto poradí. Existujúce zákazky sa nezmenia."
      idNadpisu={`${id}-nadpis`}
      ovladac={
        <span className="flex min-w-0 max-w-full flex-col gap-1">
          <label htmlFor={`${id}-modul`} className="text-xs text-ink-2">
            Konfigurátor
          </label>
          <select id={`${id}-modul`} value={modul.kod} onChange={(e) => onModul(e.currentTarget.value)} className={`${VYBER_V_KARTE} w-full md:w-80`}>
            {MODULY.map((m) => (
              <option key={m.kod} value={m.kod}>
                {cisloNaDveMiesta(m.cislo)} {m.nazov} ({plural(pocty.get(m.kod) ?? 0, 'sekcia', 'sekcie', 'sekcií')})
              </option>
            ))}
          </select>
        </span>
      }
    >
      <ZoznamSekcii
        key={modul.kod}
        modulKod={modul.kod}
        nazovModulu={modul.nazov}
        sablony={sablony}
        nastavModul={(noveModulu) => setSablony((vsetky) => nahradModul(vsetky, modul.kod, noveModulu))}
        upravy={upravy}
      />
    </KartaCiselnika>
  )
}

function ZoznamSekcii({
  modulKod,
  nazovModulu,
  sablony,
  nastavModul,
  upravy,
}: {
  modulKod: string
  nazovModulu: string
  sablony: readonly SablonaSekcie[]
  nastavModul: (noveModulu: SablonaSekcie[]) => void
  upravy: boolean
}) {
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
  onHotovo,
  onZoznam,
  onZavri,
}: {
  s: SablonaSekcie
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
  const chybaOdpovede = (v: { dovod: string; sprava: string }) =>
    setHlasenie({
      druh: 'chyba',
      text: v.sprava,
      akcia: v.dovod === 'konflikt' && /medzitým/.test(v.sprava) ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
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
          if (o.dovod === 'konflikt' && !/medzitým/.test(o.sprava)) {
            setHlasenie(null)
            return setChyba(o.sprava)
          }
          return chybaOdpovede(o)
        }
        const premenovane = o.premenovanePolozky > 0 ? ` V cenníku sa premenovala aj pri ${plural(o.premenovanePolozky, 'položke', 'položkách', 'položkách')}.` : ''
        onHotovo(o.sablony, `Sekcia je uložená ako „${v.data}“.${premenovane}`)
        onZavri()
      }}
      onPrepniAktivnu={async () => {
        setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
        const o = await upravSablonuSekcie(s.id, { aktivna: !s.aktivna }, s.verziaRiadku)
        if (!o.ok) return chybaOdpovede(o)
        setHlasenie(null)
        onHotovo(o.sablony, s.aktivna ? `Sekcia „${s.nazov}“ je deaktivovaná.` : `Sekcia „${s.nazov}“ je znova aktívna.`)
      }}
    >
      <PoleSpravy
        popis="Názov sekcie"
        naSivom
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
      <PoleSpravy
        popis="Názov sekcie"
        naSivom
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
