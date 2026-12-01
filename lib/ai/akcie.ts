'use server'

/**
 * Server actions AI vrstvy pre UI (panel asistenta, sprievodca). Každá overí prihlásenie a právo; výsledky sú
 * typy z `lib/ai/typy.ts`. Streamované varianty (príkaz poradcu, plán sprievodcu, import PDF) sú route handlery
 * v app/api/ai/** (lib/ai/stream-klient.ts ich číta).
 *
 * Žiadna funkcia nevyhodí výnimku kvôli AI: bez kľúča, pri vypnutí, limite alebo výpadku vráti stav
 * `nedostupne` | `vypnute` | `limit` s pokojnou vetou; deterministické časti fungujú ďalej.
 */
import { pouzivatelAleboNic, smieUpravovat } from '@/lib/auth/straz'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { nastavAktivnu, obnovStranky } from '@/lib/data/spolocne'
import { porovnajVerzie } from '@/lib/data/verzie'
import { db } from '@/lib/db/klient'

import { podkladyPracDb } from './data'
import { HLASKY } from './hlasky'
import { cakajuceNavrhyDb, zamietniNavrhDb } from './navrhy'
import { generuj as generujText } from './generovanie'
import { kontrolaModulu as kontrolaModuluAi, navrhyCien as navrhyCienAi, skontrolujSuvislosti as skontrolujSuvislostiAi, vykonajPrikaz } from './poradca'
import { stavAiPre } from './prevadzka'
import { kontextAktivnejZakazky } from './poziadavka'
import { pouziPlanDb } from './sprievodca'
import type {
  ChybaAi,
  NavrhAi,
  StavAi,
  VolbyPlanu,
  VstupGenerovania,
  VysledokGenerovania,
  VysledokKontrolyModulu,
  VysledokNavrhovCien,
  VysledokPouzitiaPlanu,
  VysledokPrikazu,
  VysledokSuvislosti,
} from './typy'

const RE_KOD = /^[a-z0-9-]{1,80}$/
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function chyba(sprava: string): ChybaAi {
  return { stav: 'chyba', sprava }
}

/** Stav AI bez prihlásenia (server action – fáza C k24): bez údajov, veta o prihlásení. */
const BEZ_PRIHLASENIA: StavAi = {
  stav: 'nedostupne',
  sprava: HLASKY.neprihlaseny,
  zapnuteVNastaveniach: false,
  povoleneVZakazke: null,
  kluc: false,
  model: '',
  limity: { tokeny: null, nakladUsd: null },
  dnes: { tokeny: 0, nakladUsd: '0', volania: 0 },
}

/** Stav AI pre aktívnu zákazku a prihláseného používateľa (zapnuté, limit, spotreba dnes). */
export async function stavAi(): Promise<StavAi> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const pouzivatel = await pouzivatelAleboNic()
  if (!pouzivatel) return BEZ_PRIHLASENIA
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  return stavAiPre(db(), pouzivatel.id, aktivny?.zakazka.id ?? null)
}

/** Príkaz poradcu bez streamu (stream: POST /api/ai/prikaz). */
export async function prikazPoradcu(modulKod: string, text: string): Promise<VysledokPrikazu> {
  if (!RE_KOD.test(modulKod)) return chyba(HLASKY.modulNeexistuje)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chyba(p.sprava)
  return vykonajPrikaz(p.k, modulKod, String(text ?? '').slice(0, 2000), await podkladyPracDb(p.k.db, p.aktivny, [modulKod]))
}

/** Návrhy cien pre položky modulu bez ceny (zdroj z katalógu alebo histórie; `sAi` = AI párovanie podobných). */
export async function navrhyCien(modulKod: string, moznosti: { sAi?: boolean } = {}): Promise<VysledokNavrhovCien | ChybaAi> {
  if (!RE_KOD.test(modulKod)) return chyba(HLASKY.modulNeexistuje)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chyba(p.sprava)
  return navrhyCienAi(p.k, modulKod, { sAi: moznosti.sAi === true })
}

/** Kontrola súvislostí s návrhmi „Pridať položku“ (`sAi` = AI doplní a vysvetlí). */
export async function skontrolujSuvislosti(modulKod: string, moznosti: { sAi?: boolean } = {}): Promise<VysledokSuvislosti | ChybaAi> {
  if (!RE_KOD.test(modulKod)) return chyba(HLASKY.modulNeexistuje)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chyba(p.sprava)
  return skontrolujSuvislostiAi(p.k, modulKod, { sAi: moznosti.sAi === true })
}

/** Automatická kontrola modulu po zmene (UI volá s debounce) – bez AI a bez zápisu; smie každý prihlásený. */
export async function kontrolaModulu(modulKod: string): Promise<VysledokKontrolyModulu | ChybaAi> {
  if (!RE_KOD.test(modulKod)) return chyba(HLASKY.modulNeexistuje)
  const p = await kontextAktivnejZakazky({ zapis: false })
  if (!p.ok) return chyba(p.sprava)
  return kontrolaModuluAi(p.k, modulKod)
}

/** Čakajúce návrhy aktívnej verzie (po obnovení stránky), voliteľne iba modulu. */
export async function cakajuceNavrhy(modulKod?: string): Promise<NavrhAi[]> {
  const p = await kontextAktivnejZakazky({ zapis: false })
  if (!p.ok || !p.k.verziaId || !p.k.rozpocet) return []
  return cakajuceNavrhyDb(db(), p.k.verziaId, p.k.rozpocet, modulKod && RE_KOD.test(modulKod) ? modulKod : undefined)
}

/** Zamietnutie návrhu (UI zároveň volá `obchod.zamietniNavrh(id)`). */
export async function zamietniNavrh(navrhId: string): Promise<{ ok: true } | ChybaAi> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const pouzivatel = await pouzivatelAleboNic()
  if (!pouzivatel) return chyba(HLASKY.neprihlaseny)
  if (!(await smieUpravovat(pouzivatel))) return chyba(HLASKY.pristup)
  if (!RE_UUID.test(navrhId)) return chyba('Návrh neexistuje.')
  return (await zamietniNavrhDb(db(), navrhId.toLowerCase(), pouzivatel.id)) ? { ok: true } : chyba('Návrh neexistuje alebo už bol vybavený.')
}

/** Použitie plánu sprievodcu: založí zákazku a jednou dávkou použije plán; zákazku aktivuje. */
export async function pouziPlan(planId: string, volby: VolbyPlanu = {}): Promise<VysledokPouzitiaPlanu> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const pouzivatel = await pouzivatelAleboNic()
  if (!pouzivatel) return { ok: false, dovod: 'chyba', sprava: HLASKY.neprihlaseny }
  if (!(await smieUpravovat(pouzivatel))) return { ok: false, dovod: 'pristup', sprava: HLASKY.pristup }
  if (!RE_UUID.test(planId)) return { ok: false, dovod: 'neexistuje', sprava: 'Plán neexistuje.' }
  const bezpecne: VolbyPlanu = {
    nazov: typeof volby.nazov === 'string' ? volby.nazov.slice(0, 200) : undefined,
    zapnuteModuly: Array.isArray(volby.zapnuteModuly) ? volby.zapnuteModuly.filter((k) => typeof k === 'string' && RE_KOD.test(k)) : undefined,
  }
  try {
    const v = await pouziPlanDb(db(), pouzivatel.id, planId.toLowerCase(), bezpecne)
    if (v.ok) {
      await nastavAktivnu(v.zakazkaId, null)
      obnovStranky()
    }
    return v
  } catch (e) {
    console.error(`Použitie plánu zlyhalo: ${e instanceof Error ? e.name : 'chyba'}.`)
    return { ok: false, dovod: 'chyba', sprava: 'Plán sa nepodarilo použiť. Skúste to znova.' }
  }
}

/** Generovanie textu (ponuka, poznámky modulu, e-mail, zhrnutie zmien medzi verziami). */
export async function generuj(vstup: VstupGenerovania): Promise<VysledokGenerovania> {
  const typy = ['text_ponuky', 'poznamky', 'email', 'zhrnutie_zmien']
  if (!vstup || !typy.includes(vstup.typ)) return chyba('Neznámy typ textu.')
  const p = await kontextAktivnejZakazky({ zapis: false })
  if (!p.ok) return chyba(p.sprava)
  if (!(await smieUpravovat(p.pouzivatel))) return chyba(HLASKY.pristup)
  if (vstup.typ === 'zhrnutie_zmien') {
    const porovnanie = await porovnajVerzie(String(vstup.staraVerziaId), String(vstup.novaVerziaId))
    if (!porovnanie.ok) return chyba(porovnanie.sprava)
    return generujText(p.k, vstup, porovnanie.porovnanie)
  }
  return generujText(p.k, vstup)
}
