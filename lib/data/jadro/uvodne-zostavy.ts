/**
 * Úvodné zostavy konfigurátorov – aby funkcia Zostavy nebola po nasadení prázdna. Skladajú sa iba z položiek cenníka,
 * ktoré vznikli zo vzorovej zákazky (párovanie podľa konfigurátora a názvu, bez ohľadu na veľkosť písmen a okrajové
 * medzery). Vkladá ich naplnenie Správy (`naplnUvodneZostavy`) **iba raz**: každá má pevné id a ak k nemu v AuditLogu
 * už je akýkoľvek záznam (založenie, úprava, zmazanie), zostava sa nevloží znova ani neprepíše. Chýbajúca položka
 * cenníka sa vynechá; zostava bez jedinej položky sa nevloží.
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { auditLog, katalogPolozka, zostava, zostavaPolozka } from '@/lib/db/schema'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import type { ZaznamAuditu } from './audit'

type PolozkaUvodnej = { nazov: string; pravidlo: PravidloMnozstva; predvolene?: boolean; skupina?: string }
export type UvodnaZostava = { id: string; modulKod: string; nazov: string; popis: string; polozky: PolozkaUvodnej[] }

const kus: PravidloMnozstva = { druh: 'pevne', mnozstvo: '1' }
const zVymery = (kod: string, koeficient = '1'): PravidloMnozstva => ({ druh: 'vymera', kod, koeficient })

/** Úvodné zostavy (pevné id – podľa nich naplnenie pozná, že zostava už raz vložená bola). */
export const UVODNE_ZOSTAVY: readonly UvodnaZostava[] = [
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000001',
    modulKod: 'stavba-praca',
    nazov: 'Maľovanie bytu',
    popis: 'Zakrytie, penetrácia a biela maľba stien a stropov, voliteľne farebná stena – množstvá z výmer zákazky.',
    polozky: [
      { nazov: 'Zakrývanie', pravidlo: kus },
      { nazov: 'Penetrovanie maliarske, steny', pravidlo: zVymery('steny') },
      { nazov: 'Penetrovanie maliarske, stropy', pravidlo: zVymery('stropy') },
      { nazov: 'Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela', pravidlo: zVymery('malba_biela') },
      { nazov: 'Maľovanie jednofarebne steny, DULUX K 5.07.77 zelená', pravidlo: zVymery('malba_zelena'), predvolene: false },
    ],
  },
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000002',
    modulKod: 'stavba-praca',
    nazov: 'Pokládka podláh',
    popis: 'Nivelizácia a pokládka plávajúcej podlahy, voliteľne dlažba 60 × 60 so špárovaním – z výmer podláh.',
    polozky: [
      { nazov: 'Nivelizácia do hr. 3 mm', pravidlo: zVymery('podlahy_spolu') },
      { nazov: 'Pokládka plávajúcej podlahy', pravidlo: zVymery('podlaha_laminat') },
      { nazov: 'Pokládka dlažby 60 x 60cm', pravidlo: zVymery('dlazba'), predvolene: false },
      { nazov: 'Špárovanie dlažby s rozmerom 60 x 60 cm', pravidlo: zVymery('dlazba'), predvolene: false },
    ],
  },
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000003',
    modulKod: 'podlaha',
    nazov: 'Laminátová podlaha – materiál',
    popis: 'Laminát s rezervou 10 % na prerez, podložka a soklové lišty, voliteľne prechodová lišta.',
    polozky: [
      { nazov: 'Podlaha laminátová HOME Classic, klik sys.', pravidlo: zVymery('podlaha_laminat', '1.1') },
      { nazov: 'Podložka Silenzio Duo', pravidlo: { druh: 'cennik' } },
      { nazov: 'Soklová lišta', pravidlo: { druh: 'cennik' } },
      { nazov: 'Lišta prechodová', pravidlo: { druh: 'cennik' }, predvolene: false },
    ],
  },
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000004',
    modulKod: 'baterie-sanita-obklad-dlazba-radiatory',
    nazov: 'WC závesné – komplet',
    popis: 'Podomietkový modul so zvukovou izoláciou, ovládacie tlačidlo, závesná misa a sedátko.',
    polozky: [
      { nazov: 'Modul podomietkový', pravidlo: kus },
      { nazov: 'Súprava zvukovej izolácie', pravidlo: kus },
      { nazov: 'Tlačítko ovládacie', pravidlo: kus },
      { nazov: 'Závesné WC', pravidlo: kus },
      { nazov: 'Sedátko pomalé sklápanie', pravidlo: kus },
    ],
  },
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000005',
    modulKod: 'baterie-sanita-obklad-dlazba-radiatory',
    nazov: 'Umývadlo s podomietkovou batériou',
    popis: 'Umývadlo na dosku s piletou a sifónom, podomietkový modul s kotvením a batéria.',
    polozky: [
      { nazov: 'Umývadlo na dosku', pravidlo: kus },
      { nazov: 'Pileta umývadlová', pravidlo: kus },
      { nazov: 'Polsifón nábytkový', pravidlo: kus },
      { nazov: 'Modul podom. pre umývadlo', pravidlo: kus },
      { nazov: 'Súprava kotviaca', pravidlo: kus },
      { nazov: 'Batéria umývadlová podom.', pravidlo: kus },
    ],
  },
  {
    id: '7c1e0a52-0b2d-4f5e-9a10-5a0e00000006',
    modulKod: 'elektroinstalacia',
    nazov: 'Vypínač – komplet',
    popis: 'Krabica s osadením, prístroj, kryt, rámček a montáž – vyberte typ vypínača.',
    polozky: [
      { nazov: 'krabičky univerzálne', pravidlo: kus },
      { nazov: 'osadenie krabičiek do muriva', pravidlo: kus },
      { nazov: 'Prístroj spínača', pravidlo: kus },
      { nazov: 'Kryt spínača', pravidlo: kus },
      { nazov: 'Rámček', pravidlo: kus },
      { nazov: 'montáž vypínačov 1 a 5', pravidlo: kus, skupina: 'Typ vypínača' },
      { nazov: 'montáž vypínačov 6', pravidlo: kus, skupina: 'Typ vypínača', predvolene: false },
      { nazov: 'montáž vypínačov 6+6', pravidlo: kus, skupina: 'Typ vypínača', predvolene: false },
    ],
  },
]

export type VysledokUvodnychZostav = {
  /** vložené zostavy */
  nove: number
  /** položky úvodných zostáv, ktoré cenník nemá (vynechané) */
  vynechanePolozky: number
}

const kluc = (modulKod: string, nazov: string) => `${modulKod}\u0000${nazov.trim().toLowerCase()}`

/**
 * Vloží úvodné zostavy, ktoré ešte nikdy vložené neboli (žiadny záznam v AuditLogu ani riadok s ich id) a ktorých
 * názov je v konfigurátore voľný. Zápisy AuditLogu pridá do `audit` (zdroj a operáciu doplní volajúci cez `zaznam`).
 */
export async function naplnUvodneZostavy(
  tx: DbAleboTransakcia,
  audit: ZaznamAuditu[],
  zaznam: (entita: string, entitaId: string, pole: string | null, stara: unknown, nova: unknown) => ZaznamAuditu,
  ktoId: string | null,
  definicie: readonly UvodnaZostava[] = UVODNE_ZOSTAVY,
): Promise<VysledokUvodnychZostav> {
  const vysledok: VysledokUvodnychZostav = { nove: 0, vynechanePolozky: 0 }
  if (definicie.length === 0) return vysledok
  const ids = definicie.map((z) => z.id)
  const uzBoli = new Set([
    ...(await tx.selectDistinct({ id: auditLog.entitaId }).from(auditLog).where(and(eq(auditLog.entita, 'zostava'), inArray(auditLog.entitaId, ids)))).map((r) => r.id),
    ...(await tx.select({ id: zostava.id }).from(zostava).where(inArray(zostava.id, ids))).map((r) => r.id),
  ])
  const nove = definicie.filter((z) => !uzBoli.has(z.id))
  if (nove.length === 0) return vysledok

  const moduly = [...new Set(nove.map((z) => z.modulKod))]
  const katalog = await tx
    .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, modulKod: katalogPolozka.modulKod })
    .from(katalogPolozka)
    .where(and(inArray(katalogPolozka.modulKod, moduly), eq(katalogPolozka.aktivna, true)))
    .orderBy(katalogPolozka.poradie, katalogPolozka.id)
  const podlaNazvu = new Map<string, { id: string; nazov: string }>()
  for (const k of katalog) if (!podlaNazvu.has(kluc(k.modulKod ?? '', k.nazov))) podlaNazvu.set(kluc(k.modulKod ?? '', k.nazov), k)

  for (const z of nove) {
    const polozky: { katalogPolozkaId: string; nazov: string; pravidlo: PravidloMnozstva; predvolene: boolean; skupina: string }[] = []
    for (const p of z.polozky) {
      const k = podlaNazvu.get(kluc(z.modulKod, p.nazov))
      if (!k || polozky.some((x) => x.katalogPolozkaId === k.id)) {
        vysledok.vynechanePolozky += 1
        continue
      }
      polozky.push({ katalogPolozkaId: k.id, nazov: k.nazov, pravidlo: p.pravidlo, predvolene: p.predvolene ?? true, skupina: p.skupina ?? '' })
    }
    if (polozky.length === 0) continue
    const [m] = await tx.select({ max: sql<number>`coalesce(max(${zostava.poradie}), 0)::int` }).from(zostava).where(eq(zostava.modulKod, z.modulKod))
    const poradie = (m?.max ?? 0) + 1
    // názov obsadený zostavou, ktorú admin založil sám – úvodná sa nevloží
    const vlozene = await tx
      .insert(zostava)
      .values({ id: z.id, modulKod: z.modulKod, nazov: z.nazov, popis: z.popis, poradie, zmenilId: ktoId })
      .onConflictDoNothing()
      .returning({ id: zostava.id })
    if (vlozene.length === 0) continue
    await tx.insert(zostavaPolozka).values(
      polozky.map((p, i) => ({
        zostavaId: z.id,
        katalogPolozkaId: p.katalogPolozkaId,
        poradie: i + 1,
        pravidlo: p.pravidlo.druh,
        mnozstvo: p.pravidlo.druh === 'pevne' ? p.pravidlo.mnozstvo : null,
        vymera: p.pravidlo.druh === 'vymera' ? p.pravidlo.kod : null,
        koeficient: p.pravidlo.druh === 'vymera' ? p.pravidlo.koeficient : null,
        predvolenaVybrana: p.predvolene,
        skupina: p.skupina,
      })),
    )
    vysledok.nove += 1
    audit.push(zaznam('zostava', z.id, null, null, { modulKod: z.modulKod, nazov: z.nazov, popis: z.popis, poradie, aktivna: true, polozky }))
  }
  return vysledok
}
