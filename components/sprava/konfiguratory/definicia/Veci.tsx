'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import { d } from '@/lib/kalkulacia/desatinne'
import { miestoKusu } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, MiestoKusu, PravidloSucasti, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { dalsieMiesto, druhMiesta, duplicitneMiesta, miestoDruhu, nastavDelitel, nastavTvaryVeci, nastavZRiadkov, sucastiSoZnackouRiadku, znackyRiadkovDefinicie, type DruhMiesta } from '@/lib/sprava/definicia/formular'
import { MIESTA_KUSU, textMiestaKusu } from '@/lib/sprava/definicia/texty'
import { dlazdiceSoZnackou, posunVZozname, znackyDlazdic } from '@/lib/sprava/definicia/upravy'
import { PoleCisla, PoleZnaciek, RIADOK_PANELA, TlacidlaRiadku } from './prvky'

/**
 * Prvky editora pre veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6): „Kam ide prvý kus“ (zoradené kritériá s náhľadom
 * na šablóne miestností), značky dlaždice a pravidlo „Počet kusov dlaždíc so značkou“ s rozpisom, čo sa ráta.
 */

/** Značka miestnosti s miestnosťami šablóny, ktoré ju majú („wc · WC“, „mokra · Kúpeľňa, WC“). */
function popisZnacky(znacka: string, sablona: readonly Pick<SablonaMiestnosti, 'nazov' | 'znacky'>[]): string {
  const mena = sablona.filter((s) => s.znacky.includes(znacka)).map((s) => s.nazov)
  return mena.length > 0 ? `${znacka} · ${mena.slice(0, 3).join(', ')}${mena.length > 3 ? ' …' : ''}` : `${znacka} · v šablóne ju nemá žiadna miestnosť`
}

/**
 * Základ → „Kam ide prvý kus“ (zdroj Kusy po miestnostiach): zoradený zoznam kritérií – miestnosť so značkou, miestnosť
 * s oknom, ktorákoľvek miestnosť; prvé kritérium, ktoré spĺňa aspoň jedna miestnosť zákazky, vyhrá; žiadne = „Inde“.
 * Náhľad povie, kam by išiel prvý kus v miestnostiach šablóny (jadro `miestoKusu`).
 */
export function KamIdePrvyKus({
  predvolene,
  onZmen,
  znacky,
  sablona,
  inde,
}: {
  predvolene: readonly MiestoKusu[]
  onZmen: (p: MiestoKusu[]) => void
  /** známe značky miestností (šablóna a definícia) */
  znacky: readonly string[]
  sablona: readonly SablonaMiestnosti[]
  inde: string
}) {
  const dalsie = dalsieMiesto(predvolene, znacky)
  const dvakrat = duplicitneMiesta(predvolene)
  const kam = useMemo(() => {
    if (sablona.length === 0) return null
    const kod = miestoKusu(predvolene, sablona)
    return kod === null ? inde : (sablona.find((s) => s.kod === kod)?.nazov ?? inde)
  }, [predvolene, sablona, inde])
  const zmen = (i: number, k: MiestoKusu) => onZmen(predvolene.map((x, j) => (j === i ? k : x)))
  return (
    <fieldset className="min-w-0" data-rz="kam-ide-prvy-kus">
      <legend className="text-sm font-bold text-ink">Kam ide prvý kus</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">
        Keď rozpočtár vec pridá, prvý kus ide do prvej miestnosti zákazky, ktorá spĺňa prvé miesto zo zoznamu. Keď ho nespĺňa žiadna, skúsi sa ďalšie. Ďalší kus si rozpočtár ťukne sám.
      </p>
      <ol className="mt-2 grid gap-2" aria-label="Kam ide prvý kus – poradie">
        {predvolene.map((k, i) => {
          const druh = druhMiesta(k)
          const zoznam = 'znacka' in k && !znacky.includes(k.znacka) ? [k.znacka, ...znacky] : znacky
          return (
            <li key={i} className={RIADOK_PANELA} data-rz="miesto-kusu">
              <div className="flex flex-wrap items-end gap-2">
                <VyberPola
                  popis={i === 0 ? '1. Najprv' : `${i + 1}. Potom`}
                  value={druh}
                  onChange={(e) => zmen(i, miestoDruhu(e.currentTarget.value as DruhMiesta, k, znacky))}
                  className="min-w-0 flex-1 basis-44"
                  chyba={dvakrat.has(i) ? 'Toto miesto už v zozname je.' : undefined}
                >
                  {MIESTA_KUSU.map((x) => (
                    <option key={x.druh} value={x.druh}>
                      {x.nazov}
                    </option>
                  ))}
                </VyberPola>
                {'znacka' in k && (
                  <VyberPola popis="Značka miestnosti" value={k.znacka} onChange={(e) => zmen(i, { znacka: e.currentTarget.value })} className="min-w-0 flex-1 basis-44">
                    {zoznam.map((z) => (
                      <option key={z} value={z}>
                        {popisZnacky(z, sablona)}
                      </option>
                    ))}
                  </VyberPola>
                )}
                <TlacidlaRiadku
                  nazov={`${i + 1}. miesto`}
                  prvy={i === 0}
                  posledny={i === predvolene.length - 1}
                  onPosun={(smer) => {
                    const nove = posunVZozname(predvolene, i, smer)
                    if (nove) onZmen(nove)
                  }}
                  onOdober={() => onZmen(predvolene.filter((_, j) => j !== i))}
                />
              </div>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-[13px] font-medium text-ink-2" data-rz="inak-inde">
        {predvolene.length === 0 ? `Prvý kus pôjde vždy pod „${inde}“ (bez miestnosti).` : `Inak pôjde pod „${inde}“ (bez miestnosti).`}
      </p>
      {dalsie && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => onZmen([...predvolene, dalsie])} data-rz="pridat-miesto">
          + Ďalšie miesto
        </Button>
      )}
      {kam !== null && (
        <p className="mt-2 rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="nahlad-miesta">
          V miestnostiach zo šablóny pôjde prvý kus do: <strong className="font-bold text-ink">{kam}</strong>
          {predvolene.length > 0 && ` (${predvolene.map((x) => textMiestaKusu(x, sablona)).join(' → ')})`}
        </p>
      )}
    </fieldset>
  )
}

/** Základ → „Značky dlaždice“: podľa nich ráta iná dlaždica počet kusov (Rozvody „podľa počtu pripojení“). */
export function ZnackyDlazdice({ dl, def, onZmen }: { dl: Dlazdica; def: DefiniciaKonfiguratora; onZmen: (z: string[]) => void }) {
  return (
    <PoleZnaciek
      popis="Značky dlaždice"
      znacky={dl.znacky ?? []}
      navrhy={znackyDlazdic(def)}
      onZmen={onZmen}
      napoveda="Podľa značky sa dá rátať počet v inej dlaždici – napríklad pripojenie: Rozvody rátajú pripojenia z WC, umývadla a drezu."
      rz="znacky-dlazdice"
    />
  )
}

/**
 * Súčasť → pravidlo „Počet kusov dlaždíc so značkou“: čo sa ráta – kusy vecí so značkou (známe značky dlaždíc), alebo
 * riadky so značkou, ktoré naozaj vzniknú (krabice pre sadru, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 4) –,
 * „Jeden na každých [ ]“ (deliteľ, nahor; prázdne = rovnako), ako sa to volá pri 1 / 2 / 5 kusoch a rozpis, čo sa ráta
 * (bez vlastnej dlaždice – sama seba rátať nemôže).
 */
export function PravidloKusovDlazdic({
  p,
  dl,
  def,
  onZmen,
}: {
  p: Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>
  dl: Dlazdica
  def: DefiniciaKonfiguratora
  onZmen: (p: Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>) => void
}) {
  const riadky = p.zRiadkov === true
  const znacky = znackyDlazdic(def)
  const zoznam = znacky.includes(p.znacka) ? znacky : [p.znacka, ...znacky]
  const ratane = dlazdiceSoZnackou(def, p.znacka, dl.id)
  const ratanePriRiadkoch = sucastiSoZnackouRiadku(def, p.znacka)
  const tvar = (i: 0 | 1 | 2, x: string) => {
    const tvary: [string, string, string] = [...p.tvary]
    tvary[i] = x
    onZmen({ ...p, tvary })
  }
  const n = p.delitel === undefined ? null : d(p.delitel)
  const tvarDelitela = n === null ? p.tvary[2] : n.eq(1) ? p.tvary[0] : n.lt(5) ? p.tvary[1] : p.tvary[2]
  return (
    <div className="grid gap-3" data-rz="pravidlo-kusov-dlazdic">
      <Segmented
        label="Čo sa ráta"
        value={riadky ? 'riadky' : 'kusy'}
        onChange={(x) => onZmen(nastavZRiadkov(p, x === 'riadky'))}
        options={[
          { value: 'kusy', label: 'Rátať kusy vecí' },
          { value: 'riadky', label: 'Rátať riadky, ktoré vzniknú' },
        ]}
        className="max-w-md"
      />
      {riadky ? (
        <>
          <PoleZnaciek
            popis="Značka riadkov, ktoré sa rátajú"
            znacky={[p.znacka]}
            navrhy={znackyRiadkovDefinicie(def)}
            onZmen={(z) => onZmen({ ...p, znacka: z[z.length - 1] ?? p.znacka })}
            napoveda="Ráta sa iba riadok, ktorý v zákazke naozaj vznikne – pri výmene prístroja krabica nevznikne, sadra sa jej nepridá."
            rz="znacka-riadkov"
          />
          <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="ratane-dlazdice">
            {ratanePriRiadkoch.length > 0 ? (
              <>
                Rátajú sa riadky: <strong className="font-bold text-ink">{ratanePriRiadkoch.join(', ')}</strong>
              </>
            ) : (
              `Značku riadku „${p.znacka}“ zatiaľ nemá žiadna súčasť – pridajte ju pri súčasti v „Značky riadku“.`
            )}
          </p>
        </>
      ) : (
        <>
          <VyberPola popis="Značka dlaždíc, ktoré sa rátajú" value={p.znacka} onChange={(e) => onZmen({ ...p, znacka: e.currentTarget.value })} napoveda="Značku dostane dlaždica v Základe › Značky dlaždice.">
            {zoznam.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </VyberPola>
          <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="ratane-dlazdice">
            {ratane.length > 0 ? (
              <>
                Ráta sa každý kus: <strong className="font-bold text-ink">{ratane.map((x) => x.nazov).join(', ')}</strong>
              </>
            ) : (
              `Značku „${p.znacka}“ zatiaľ nemá žiadna iná dlaždica – nie je čo rátať.`
            )}
          </p>
        </>
      )}
      <PoleCisla
        popis="Jeden na každých"
        hodnota={p.delitel ?? null}
        prazdne
        miest={0}
        placeholder="každý"
        jednotka={tvarDelitela}
        onZmen={(x) => onZmen(nastavDelitel(p, x))}
        napoveda={
          n === null
            ? 'Prázdne = jeden na každý kus. S číslom sa počet zaokrúhli nahor – napríklad 1 istič na každé 4 zásuvky: 25 zásuviek = 7 ističov.'
            : `Počet sa zaokrúhli nahor – napríklad 25 ${p.tvary[2]} pri 1 na ${p.delitel} = ${Math.ceil(25 / Math.max(1, n.toNumber()))}.`
        }
        className="[&>.relative]:max-w-56"
        rz="delitel"
      />
      <fieldset className="min-w-0">
        <legend className="text-sm font-bold text-ink">Ako sa to volá</legend>
        <p className="mt-0.5 text-[13px] font-medium text-ink-2">V zákazke: „{`1 ${p.tvary[0]}, 2 ${p.tvary[1]}, 5 ${p.tvary[2]}`} – podľa toho, čo ste vybrali“.</p>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
          <Pole popis="Pri 1" value={p.tvary[0]} maxLength={40} onChange={(e) => tvar(0, e.currentTarget.value)} placeholder="pripojenie" />
          <Pole popis="Pri 2 – 4" value={p.tvary[1]} maxLength={40} onChange={(e) => tvar(1, e.currentTarget.value)} placeholder="pripojenia" />
          <Pole popis="Pri 5 a viac" value={p.tvary[2]} maxLength={40} onChange={(e) => tvar(2, e.currentTarget.value)} placeholder="pripojení" />
        </div>
      </fieldset>
    </div>
  )
}

/**
 * Vec v mriežke → „Ako sa to volá“ (`Dlazdica.tvary`, §6 bod 3): „1 zásuvka / 2 zásuvky / 5 zásuviek“ – pre vety
 * s počtom v zákazke („Zvyčajne býva 25 zásuviek …“, karta miestnosti na mobile). Prázdne = „kus / kusy / kusov“.
 */
export function TvaryVeci({ dl, onZmen }: { dl: Dlazdica; onZmen: (dl: Dlazdica) => void }) {
  const t: [string, string, string] = dl.tvary ?? ['', '', '']
  const zmen = (i: 0 | 1 | 2, x: string) => {
    const tvary: [string, string, string] = [...t]
    tvary[i] = x
    onZmen(nastavTvaryVeci(dl, tvary))
  }
  return (
    <fieldset className="min-w-0" data-rz="tvary-veci">
      <legend className="text-sm font-bold text-ink">Ako sa to volá</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">
        V zákazke vety s počtom – „Zvyčajne býva 25 {t[2] || 'kusov'}“. {dl.tvary ? `Teraz: 1 ${t[0]}, 2 ${t[1]}, 5 ${t[2]}.` : 'Prázdne = kus, kusy, kusov.'}
      </p>
      <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
        <Pole popis="Pri 1" value={t[0]} maxLength={40} onChange={(e) => zmen(0, e.currentTarget.value)} placeholder="zásuvka" />
        <Pole popis="Pri 2 – 4" value={t[1]} maxLength={40} onChange={(e) => zmen(1, e.currentTarget.value)} placeholder="zásuvky" />
        <Pole popis="Pri 5 a viac" value={t[2]} maxLength={40} onChange={(e) => zmen(2, e.currentTarget.value)} placeholder="zásuviek" />
      </div>
    </fieldset>
  )
}
