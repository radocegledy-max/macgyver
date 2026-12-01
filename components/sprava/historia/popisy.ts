/**
 * História zmien (Správa): záznam AuditLogu → čitateľný riadok (kedy, kto, zákazka, čo sa stalo, pole, stará →
 * nová hodnota) a druhy zmien pre filter. Čisté funkcie bez Reactu a servera – testuje ich popisy.test.ts.
 */
import { citajKroky } from '@/lib/agent/kroky'
import { vetaKroku } from '@/lib/agent/texty'
import type { StavZakazky } from '@/lib/db/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, fd, fpr, mjL, pct, plural } from '@/lib/kalkulacia/format'
import { modulPodlaKodu } from '@/lib/moduly'
import { nazovStavu, STAVY_ZAKAZKY } from '@/lib/pohlady/evidencia'
import { hodnotaPola, nazovPola } from '@/lib/pohlady/zakazky'
import type { ZaznamHistorie } from '@/lib/sprava/typy'
import { ENTITY_ZAKAZIEK } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { kodZNazvu, nazovZnacky } from '@/components/sprava/ciselniky/znacky'

/** Entity miestností (šablóna v Správe, miestnosť zákazky) – značky ľudsky. */
const MIESTNOSTI = new Set(['sablona_miestnosti', 'miestnost'])

// ---------------------------------------------------------------------------------------------------------------
// Druhy zmien (filter) – skupiny operácií podľa predpony
// ---------------------------------------------------------------------------------------------------------------

/**
 * Druh zmeny vo filtri: `operacia` = jedna operácia (presne alebo predponou „cennik.“); `operacie` = viac naraz (stačí
 * jedna zhoda, napr. celý rozpočet zákazky) – server dostane `historiaZmien({ operacie })`.
 */
export type DruhZmeny = { kluc: string; nazov: string; skupina: string; operacia: string; operacie?: readonly string[] }

/** Operácie rozpočtu zákazky (položky, sekcie, výmery, konfigurátory zákazky, DPH). */
const OPERACIE_ROZPOCTU = ['polozka.', 'sekcia.', 'vymera.', 'modul.', 'rozpocet.', 'konfig.', 'miestnost.'] as const

/**
 * Druhy zmien vo filtri: celý rozpočet zákazky jedným druhom aj po častiach (položky, sekcie, výmery …), zákazky,
 * Správa, používatelia a systém.
 */
export const DRUHY_ZMIEN: readonly DruhZmeny[] = [
  { kluc: 'rozpocet', nazov: 'Celý rozpočet', skupina: 'Rozpočet zákazky', operacia: 'polozka.', operacie: OPERACIE_ROZPOCTU },
  { kluc: 'polozky', nazov: 'Položky', skupina: 'Rozpočet zákazky', operacia: 'polozka.' },
  { kluc: 'sekcie-rozpoctu', nazov: 'Sekcie', skupina: 'Rozpočet zákazky', operacia: 'sekcia.' },
  { kluc: 'vymery', nazov: 'Výmery', skupina: 'Rozpočet zákazky', operacia: 'vymera.' },
  { kluc: 'moduly', nazov: 'Konfigurátory zákazky', skupina: 'Rozpočet zákazky', operacia: 'modul.' },
  { kluc: 'volby', nazov: 'Voľby v konfigurátoroch', skupina: 'Rozpočet zákazky', operacia: 'konfig.' },
  { kluc: 'miestnosti-zakazky', nazov: 'Miestnosti zákazky', skupina: 'Rozpočet zákazky', operacia: 'miestnost.' },
  { kluc: 'dph', nazov: 'DPH zákazky', skupina: 'Rozpočet zákazky', operacia: 'rozpocet.' },
  { kluc: 'zakazky', nazov: 'Zákazky a ich údaje', skupina: 'Zákazky', operacia: 'zakazka.' },
  { kluc: 'verzie', nazov: 'Verzie a odoslanie', skupina: 'Zákazky', operacia: 'verzia.' },
  { kluc: 'cennik', nazov: 'Cenník', skupina: 'Správa', operacia: 'cennik.' },
  { kluc: 'dodavatelia', nazov: 'Dodávatelia', skupina: 'Správa', operacia: 'dodavatel.' },
  { kluc: 'jednotky', nazov: 'Merné jednotky', skupina: 'Správa', operacia: 'mj.' },
  { kluc: 'sekcie', nazov: 'Sekcie konfigurátorov', skupina: 'Správa', operacia: 'sablonaSekcie.' },
  { kluc: 'miestnosti', nazov: 'Miestnosti', skupina: 'Správa', operacia: 'sablonaMiestnosti.' },
  { kluc: 'konfiguratory', nazov: 'Nastavenia konfigurátorov', skupina: 'Správa', operacia: 'konfigurator.' },
  { kluc: 'zostavy', nazov: 'Zostavy konfigurátorov', skupina: 'Správa', operacia: 'zostava.' },
  { kluc: 'definicie', nazov: 'Dlaždice a voľby konfigurátorov', skupina: 'Správa', operacia: 'definicia.' },
  { kluc: 'firmy', nazov: 'Firmy a ponuka', skupina: 'Správa', operacia: 'firma.' },
  { kluc: 'nastavenia', nazov: 'Nastavenia a AI', skupina: 'Správa', operacia: 'nastavenia.' },
  { kluc: 'agent', nazov: 'Agent – skripty a zvyklosti', skupina: 'Správa', operacia: 'agent_skript.', operacie: ['agent_skript.', 'agent_pravidlo.', 'konfigurator.zvyklost'] },
  { kluc: 'pouzivatelia', nazov: 'Používatelia', skupina: 'Používatelia', operacia: 'pouzivatel.' },
  { kluc: 'naplnenie', nazov: 'Naplnenie Správy zo vzoru', skupina: 'Systém', operacia: 'sprava.' },
  { kluc: 'seed', nazov: 'Vzorová zákazka z Excelu', skupina: 'Systém', operacia: 'seed' },
]

const zhodaOperacie = (vzor: string, operacia: string) => (vzor.endsWith('.') ? operacia.startsWith(vzor) : operacia === vzor)
const zhodaDruhu = (druh: DruhZmeny, operacia: string) => (druh.operacie ?? [druh.operacia]).some((vzor) => zhodaOperacie(vzor, operacia))

/** Druhy, ktoré v AuditLogu naozaj sú (podľa `filtreHistorie().operacie`), zoskupené na `optgroup`. */
export function dostupneDruhy(operacie: readonly string[]): { skupina: string; druhy: DruhZmeny[] }[] {
  const druhy = DRUHY_ZMIEN.filter((d) => operacie.some((o) => zhodaDruhu(d, o)))
  const skupiny = [...new Set(druhy.map((d) => d.skupina))]
  return skupiny.map((skupina) => ({ skupina, druhy: druhy.filter((d) => d.skupina === skupina) }))
}

export function druhZmeny(kluc: string | undefined): DruhZmeny | null {
  return DRUHY_ZMIEN.find((d) => d.kluc === kluc) ?? null
}

// ---------------------------------------------------------------------------------------------------------------
// Popis operácie
// ---------------------------------------------------------------------------------------------------------------

const OPERACIE: Record<string, string> = {
  'zakazka.zaloz': 'Založená zákazka',
  'zakazka.zoVzoru': 'Založená zákazka zo vzoru',
  'zakazka.import': 'Zákazka z Excelu',
  'zakazka.uprav': 'Upravená zákazka',
  'zakazka.archivuj': 'Archivovaná zákazka',
  'zakazka.obnov': 'Obnovená zákazka z archívu',
  'verzia.nova': 'Nová verzia rozpočtu',
  'verzia.odosli': 'Odoslaná verzia (ponuka vydaná)',
  'polozka.pridaj': 'Pridaná položka',
  'polozka.uprav': 'Upravená položka',
  'polozka.odstran': 'Odstránená položka',
  'polozka.presun': 'Presunutá položka',
  'sekcia.pridaj': 'Pridaná sekcia',
  'sekcia.uprav': 'Upravená sekcia',
  'sekcia.odstran': 'Odstránená sekcia',
  'vymera.pridaj': 'Pridaná výmera',
  'vymera.uprav': 'Upravená výmera',
  'vymera.odstran': 'Odstránená výmera',
  'modul.uprav': 'Upravený konfigurátor zákazky',
  'konfig.nastav': 'Voľby v konfigurátore',
  'miestnost.pridaj': 'Pridaná miestnosť',
  'miestnost.uprav': 'Upravená miestnosť',
  'miestnost.odstran': 'Odstránená miestnosť',
  'rozpocet.uprav': 'Zmenená DPH zákazky',
  'cennik.zaloz': 'Nová položka cenníka',
  'cennik.uprav': 'Upravená položka cenníka',
  'cennik.archivuj': 'Archivovaná položka cenníka',
  'cennik.obnov': 'Obnovená položka cenníka',
  // aj položka založená v Dlaždiciach a voľbách, ktorú „Zahodiť zmeny“ zmazalo (k21 B1)
  'cennik.zmaz': 'Zmazaná položka cenníka',
  'cennik.duplikuj': 'Kópia položky cenníka',
  'cennik.cena': 'Nová cena v cenníku',
  'cennik.zmenaCien': 'Hromadná zmena cien',
  'cennik.presun': 'Presun v cenníku',
  'cennik.import': 'Import cenníka',
  // „Vrátiť“ pri uložení ceny, prirážke a importe (kolo k23 b-B4 – fáza C)
  'cennik.vratit': 'Vrátená zmena cenníka',
  'cennik.zZakazky': 'Uložené do cenníka zo zákazky',
  'cennik.obrazok': 'Obrázok položky cenníka',
  'dodavatel.zaloz': 'Nový dodávateľ',
  'dodavatel.uprav': 'Upravený dodávateľ',
  'dodavatel.deaktivuj': 'Deaktivovaný dodávateľ',
  'dodavatel.aktivuj': 'Aktivovaný dodávateľ',
  'dodavatel.zmaz': 'Zmazaný dodávateľ',
  'mj.zaloz': 'Nová merná jednotka',
  'mj.uprav': 'Upravená merná jednotka',
  'mj.zorad': 'Poradie merných jednotiek',
  'sablonaSekcie.zaloz': 'Nová sekcia konfigurátora',
  'sablonaSekcie.uprav': 'Upravená sekcia konfigurátora',
  'sablonaSekcie.zorad': 'Poradie sekcií konfigurátora',
  'sablonaMiestnosti.zaloz': 'Nová miestnosť',
  'sablonaMiestnosti.uprav': 'Upravená miestnosť',
  'sablonaMiestnosti.zorad': 'Poradie miestností',
  'konfigurator.uprav': 'Nastavenie konfigurátora',
  'konfigurator.zorad': 'Poradie dlaždíc v kroku 1',
  'zostava.zaloz': 'Nová zostava',
  'zostava.zKonfiguratora': 'Výber uložený ako zostava',
  'zostava.uprav': 'Upravená zostava',
  'zostava.duplikuj': 'Kópia zostavy',
  'zostava.zorad': 'Poradie zostáv',
  'zostava.zmaz': 'Zmazaná zostava',
  'definicia.uloz': 'Upravené dlaždice a voľby',
  'definicia.zoZakazky': 'Uložené do Správy zo zákazky',
  'firma.zaloz': 'Nová firma',
  'firma.udaje': 'Údaje firmy',
  'firma.ponuka': 'Texty ponuky firmy',
  'firma.logo': 'Logo firmy',
  'firma.kopia': 'Kópia firmy',
  'firma.predvolena': 'Predvolená firma',
  'firma.deaktivuj': 'Deaktivovaná firma',
  'firma.aktivuj': 'Aktivovaná firma',
  'firma.zmaz': 'Zmazaná firma',
  'firma.migracia': 'Firma z doterajších Nastavení',
  'nastavenia.firma': 'Údaje firmy',
  'nastavenia.logo': 'Logo firmy',
  'nastavenia.rozpocty': 'Nastavenia rozpočtov',
  'nastavenia.ai': 'Nastavenia AI',
  'nastavenia.ponuka': 'Texty ponuky',
  'pouzivatel.zaloz': 'Nový používateľ',
  'pouzivatel.rola': 'Zmenená rola používateľa',
  'pouzivatel.reset_hesla': 'Reset hesla',
  'pouzivatel.deaktivuj': 'Deaktivovaný používateľ',
  'pouzivatel.aktivuj': 'Aktivovaný používateľ',
  'sprava.naplnenie': 'Naplnenie Správy zo vzoru',
  'agent_skript.rucne': 'Nový skript',
  'agent_skript.zakazka': 'Skript zo zákazky',
  'agent_skript.ai': 'Skript z návrhu AI',
  'agent_skript.zvyklost': 'Skript zo zvyklostí',
  'agent_skript.uprav': 'Upravený skript',
  'agent_skript.kopia': 'Kópia skriptu',
  'agent_skript.zmaz': 'Zmazaný skript',
  'agent_pravidlo.zaloz': 'Prijaté pravidlo „zvyčajne aj“',
  'agent_pravidlo.uprav': 'Zapnuté alebo vypnuté pravidlo „zvyčajne aj“',
  'agent_pravidlo.zmaz': 'Zrušené pravidlo „zvyčajne aj“',
  'konfigurator.zvyklost': 'Predvolená hodnota zo zvyklostí',
  seed: 'Vzorová zákazka z Excelu',
}

const ENTITY: Record<string, string> = {
  zakazka: 'zákazka',
  zakazka_klient: 'údaje klienta',
  verzia: 'verzia',
  modul: 'konfigurátor zákazky',
  sekcia: 'sekcia',
  polozka: 'položka',
  vymera: 'výmera',
  katalog_polozka: 'položka cenníka',
  katalog_cena: 'cena v cenníku',
  dodavatel: 'dodávateľ',
  firma: 'firma',
  merna_jednotka: 'merná jednotka',
  sablona_sekcie: 'sekcia konfigurátora',
  sablona_miestnosti: 'miestnosť',
  nastavenie_modulu: 'nastavenie konfigurátora',
  zostava: 'zostava',
  konfigurator_definicia: 'dlaždice a voľby',
  konfig: 'voľby v konfigurátore',
  miestnost: 'miestnosť zákazky',
  nastavenia: 'nastavenia',
  pouzivatel: 'používateľ',
  agent_skript: 'skript agenta',
  agent_pravidlo: 'pravidlo „zvyčajne aj“',
}

/** Čo sa stalo – ľudský popis operácie (nie technický kľúč); neznámu operáciu opíše podľa entity. */
export function popisOperacie(z: Pick<ZaznamHistorie, 'operacia' | 'entita' | 'pole' | 'stara' | 'nova'>): string {
  // snímka ceny z cenníka, ktorú si zákazka zapamätá sama pri voľbe (nie ručná zmena ceny – kolo k21 B10)
  if (z.entita === 'konfig' && z.pole === 'cena') return 'Cena z cenníka zapamätaná automaticky'
  if (z.operacia === 'zakazka.uprav') {
    if (z.entita === 'zakazka_klient') return 'Upravené údaje klienta'
    if (z.pole === 'firmaId') return 'Zmenená firma, ktorá vystavuje ponuku'
    // číslo zákazky z radu novej firmy (kolo k10)
    if (z.pole === 'cislo') return 'Nové číslo zákazky z radu firmy'
    if (z.pole === 'stav') return 'Zmenený stav zákazky'
    if (z.pole === 'nazov') return 'Premenovaná zákazka'
  }
  if (z.operacia === 'seed' || z.operacia === 'sprava.naplnenie') return OPERACIE[z.operacia] as string
  // doplnenie obsahu z pripomienok zadávateľa pri naplnení Správy (kolo k25, lib/data/jadro/doplnenie) – čo pribudlo
  if (z.operacia === 'sprava.doplnenie') return `Doplnenie podľa pripomienok (k25) – ${coDoplnilo(z)}`
  const znama = z.operacia ? OPERACIE[z.operacia] : undefined
  if (znama) return znama
  const entita = ENTITY[z.entita] ?? z.entita
  if (z.pole === null && z.stara === null) return `Založené – ${entita}`
  if (z.pole === null && z.nova === null) return `Zmazané – ${entita}`
  return `Zmena – ${entita}`
}

/** Čo doplnenie k25 zapísalo: dlaždice a voľby, novú položku cenníka, jej cenu alebo MJ. */
function coDoplnilo(z: Pick<ZaznamHistorie, 'entita' | 'pole'>): string {
  // nová revízia definície a ukazovateľ aktívnej revízie konfigurátora
  if (z.entita === 'konfigurator_definicia' || z.entita === 'nastavenie_modulu') return 'dlaždice a voľby'
  if (z.entita === 'katalog_polozka' && z.pole === null) return 'nová položka cenníka'
  if (z.entita === 'katalog_polozka' && z.pole === 'cena') return 'cena v cenníku'
  if (z.entita === 'katalog_polozka' && z.pole === 'mj') return 'MJ položky cenníka'
  return ENTITY[z.entita] ?? z.entita
}

// ---------------------------------------------------------------------------------------------------------------
// Polia a hodnoty
// ---------------------------------------------------------------------------------------------------------------

/** Entity rozpočtu zákazky – ich polia pomenuje lib/pohlady/zakazky (`nazovPola`). */
const ENTITY_ROZPOCTU = new Set(['polozka', 'sekcia', 'modul', 'vymera', 'verzia', 'zakazka'])

const POLIA_SPRAVY: Record<string, string> = {
  nazov: 'Názov',
  mj: 'MJ',
  sekcia: 'Sekcia',
  kod: 'Kód',
  popis: 'Popis',
  udaje: 'Údaje',
  poradie: 'Poradie',
  predvoleneMnozstvo: 'Predvolené množstvo',
  predvolenaVazba: 'Väzba na výmeru',
  poznamka: 'Poznámka',
  dodavatelId: 'Dodávateľ',
  obrazok: 'Obrázok',
  aktivna: 'Aktívna',
  modulKod: 'Konfigurátor',
  cena: 'Cena',
  ico: 'IČO',
  dic: 'DIČ',
  icDph: 'IČ DPH',
  adresa: 'Adresa',
  vies: 'Overenie vo VIES',
  logo: 'Logo',
  predvolena: 'Predvolená',
  firmaId: 'Firma',
  cislo: 'Číslo zákazky',
  platitelDph: 'Platiteľ DPH',
  predponaCisla: 'Predpona čísla ponuky',
  kontakt: 'Kontakt',
  email: 'E-mail',
  telefon: 'Telefón',
  web: 'Web',
  aktivny: 'Aktívny',
  znacka: 'Značka',
  skryty: 'Skrytá dlaždica',
  predvoleneZapnuty: 'Predvybraný v novej zákazke',
  predvolenaPrirazka: 'Predvolená prirážka',
  firmaNazov: 'Názov firmy',
  firmaAdresa: 'Adresa firmy',
  firmaIco: 'IČO firmy',
  firmaDic: 'DIČ firmy',
  firmaIcDph: 'IČ DPH firmy',
  firmaLogo: 'Logo',
  predvolenaSadzbaDph: 'Predvolená sadzba DPH',
  minimalnaPrirazka: 'Minimálna prirážka',
  aiZapnute: 'AI zapnutá',
  aiDennyLimitTokenov: 'Denný limit tokenov',
  aiDennyLimitNakladovUsd: 'Denný limit nákladov (USD)',
  ponukaUvod: 'Úvod ponuky',
  ponukaZaver: 'Záver ponuky',
  ponukaPlatnostDni: 'Platnosť ponuky',
  rola: 'Rola',
  deaktivovany: 'Deaktivovaný',
  heslo: 'Heslo',
  stav: 'Stav',
  aiPovolene: 'AI pre zákazku',
  cisloPonuky: 'Číslo ponuky',
  odoslana: 'Odoslaná',
  predvolenePoznamky: 'Predvolené poznámky',
  predvolenyTermin: 'Predvolený termín',
  predvolenePlatby: 'Predvolené splátky',
  staraCenaMesiacov: 'Upozornenie na starú cenu',
  zadanieCienSDph: 'Cenníkové ceny dodávateľov zadávam',
  predvolenyRabat: 'Predvolený rabat',
  polozky: 'Položky zostavy',
  // šablóna miestností a miestnosti zákazky (docs/KONFIGURATOR-DYNAMICKY.md §2.2)
  dlzka: 'Dĺžka',
  sirka: 'Šírka',
  vyska: 'Výška',
  dvere: 'Dvere',
  okna: 'Okná',
  znacky: 'Značky',
  vNovejZakazke: 'V novej zákazke',
  vypocetMiestnosti: 'Výpočet plôch',
  // voľby konfigurátora v zákazke (audit po častiach)
  dlazdica: 'Dlaždica',
  vlastneVolby: 'Vlastné voľby',
  vlastnaDlazdica: 'Vlastná práca',
  prepisCeny: 'Cena upravená v zákazke',
  definiciaId: 'Podoba dlaždíc a volieb',
  // skripty a pravidlá agenta (Správa → Agent)
  frazy: 'Spúšťacie frázy',
  kroky: 'Kroky',
  povod: 'Odkiaľ vznikol',
  aktivne: 'Aktívne',
  pravidlo: 'Množstvo',
}

/** Časti definície konfigurátora v histórii (`pole` = `dlazdica:<id>`, `krok:<id>` …). */
const CASTI_DEFINICIE: Record<string, string> = {
  dlazdica: 'Dlaždica',
  krok: 'Krok',
  rychlyStart: 'Rýchly štart',
  texty: 'Texty v názvoch riadkov',
  poradie: 'Poradie krokov a rýchlych štartov',
  // box „Ceny a riadky v zákazke“ (prepis podľa položky, zlučovanie riadkov, predaj podľa cenníka)
  volby: 'Ceny a riadky v zákazke',
  // kolo k25 (R7)
  vykonNaM3: 'Potrebný výkon na m³',
}

/** Voľby definície v boxe „Ceny a riadky v zákazke“ – ľudský názov zapnutej voľby (ako v Správe). */
const VOLBY_DEFINICIE: Record<string, string> = {
  prepisPodlaPolozky: 'prepísaná cena pre položku v celom konfigurátore',
  zlucitRiadky: 'rovnaké položky v jednom riadku',
  predajZCennika: 'predaj podľa cenníka',
  // 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 11)
  rozpocetPoSekciach: 'rozpočet naživo po sekciách cenníka',
  udajeDoRiadku: 'údaje výrobku do ponuky',
  // kolo k25 (R3) – box „Cena z cenníka dodávateľa“
  cennikAkoNakup: 'cenník − rabat je nákup a pridám prirážku',
}

/** Názov poľa: rozpočet zákazky podľa porovnania verzií, Správa podľa obrazoviek Správy. */
export function popisPola(entita: string, pole: string): string {
  if (entita === 'konfigurator_definicia') return CASTI_DEFINICIE[pole.split(':')[0] as string] ?? 'Časť definície'
  // automatická snímka ceny v zákazke (kolo k21 B10) – „Cena“ by vyzerala ako ručná zmena
  if (entita === 'konfig' && pole === 'cena') return 'Cena v zákazke'
  if (ENTITY_ROZPOCTU.has(entita) && pole !== 'stav' && pole !== 'nazov' && pole !== 'firmaId' && pole !== 'cislo') return nazovPola(pole)
  return POLIA_SPRAVY[pole] ?? nazovPola(pole)
}

const ROLY: Record<string, string> = { admin: 'Správca', rozpoctar: 'Rozpočtár', citatel: 'Len na čítanie' }
const PODIELY = new Set(['predvolenaPrirazka', 'prirazka', 'vlastnaPrirazka', 'rabat', 'sadzbaDph', 'predvolenaSadzbaDph', 'minimalnaPrirazka', 'predvolenyRabat'])
const CENY = new Set(['nakupMj', 'cennikovaCena', 'pevnaCena', 'predajMj'])
const POLIA_UDAJOV: Record<string, string> = {
  vyrobca: 'výrobca',
  popis: 'materiál',
  typ: 'typ',
  orientacia: 'orientácia',
  rozmer: 'rozmer',
  kodProduktu: 'kód produktu',
  profesia: 'profesia',
  miestnost: 'miestnosť',
}
const NAJVIAC_ZNAKOV = 140

const skrat = (t: string) => (t.length > NAJVIAC_ZNAKOV ? `${t.slice(0, NAJVIAC_ZNAKOV - 1).trimEnd()}…` : t)
const jeCislo = (x: unknown): x is string => typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x)
const cena = (x: unknown) => (jeCislo(x) ? `${fpr(x)} €` : null)

/**
 * Cena položky cenníka v histórii: „cenník 20,00 €, rabat 10,0 % · od 1. 12. 2026“; cena zadaná s DPH (kolo k25 R1)
 * aj s tým, čo admin napísal: „cenník 3,3333 € · zadané 4,10 € s DPH · od …“.
 */
function textCeny(c: Record<string, unknown>): string {
  const casti: string[] = []
  const cennik = cena(c.cennikovaCena)
  if (cennik) casti.push(`cenník ${cennik}${jeCislo(c.rabat) && !d(c.rabat).isZero() ? `, rabat ${pct(c.rabat)}` : ''}`)
  const nakup = cena(c.nakupMj)
  if (nakup && !cennik) casti.push(`nákup ${nakup}`)
  if (casti.length === 0) casti.push('bez ceny')
  const sDph = c.sDph && typeof c.sDph === 'object' ? (c.sDph as Record<string, unknown>) : null
  const zadana = sDph ? cena(cennik ? sDph.cennikovaCena : sDph.nakupMj) : null
  const od = typeof c.platnostOd === 'string' ? fd(c.platnostOd) : ''
  return [casti.join(', '), zadana ? `zadané ${zadana} s DPH` : null, od ? `od ${od}` : null].filter(Boolean).join(' · ')
}

/** Obrázok položky cenníka v histórii (AuditLog má iba súhrn bez dát): „obrázok WebP 1 200 × 800 px, 184 kB“. */
function textObrazka(o: Record<string, unknown>): string {
  const typ = typeof o.typ === 'string' ? ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' } as Record<string, string>)[o.typ] : undefined
  const rozmer = typeof o.sirka === 'number' && typeof o.vyska === 'number' ? ` ${fcislo(String(o.sirka), 0, 0)} × ${fcislo(String(o.vyska), 0, 0)} px` : ''
  const kb = typeof o.velkost === 'number' ? `, ${fcislo(String(Math.max(1, Math.round(o.velkost / 1024))), 0, 0)} kB` : ''
  return `obrázok${typ ? ` ${typ}` : ''}${rozmer}${kb}`
}

/** Hodnota v histórii na zobrazenie („—“ = prázdna). Mena (dodávateľ) dopĺňa `mena`. */
export function hodnotaHistorie(entita: string, pole: string | null, x: unknown, mena: Readonly<Record<string, string>> = {}): string {
  if (pole === 'predponaCisla' && x === '') return 'bez predpony'
  if (x === null || x === undefined || x === '') return '—'
  if (pole === null) return typeof x === 'object' ? (predmetZObjektu(x) ?? 'záznam') : skrat(String(x))
  if (pole === 'zadanieCienSDph' && typeof x === 'boolean') return x ? 's DPH' : 'bez DPH'
  if (typeof x === 'boolean') return x ? 'áno' : 'nie'
  if (pole === 'cena' && typeof x === 'object' && !Array.isArray(x)) return textCeny(x as Record<string, unknown>)
  if (pole === 'udaje' && typeof x === 'object' && !Array.isArray(x)) {
    const u = Object.entries(x as Record<string, unknown>).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    return u.length ? skrat(u.map(([k, v]) => `${POLIA_UDAJOV[k] ?? k}: ${String(v)}`).join(', ')) : '—'
  }
  if (pole === 'vies' && typeof x === 'object' && !Array.isArray(x)) {
    const v = x as { stav?: unknown; kedy?: unknown; nazov?: unknown }
    const kedy = typeof v.kedy === 'string' ? formatujCas(v.kedy) : ''
    const stav = v.stav === 'platne' ? 'platné' : v.stav === 'neplatne' ? 'neplatné' : 'overené'
    return skrat([stav, typeof v.nazov === 'string' && v.nazov ? v.nazov : null, kedy || null].filter(Boolean).join(' · '))
  }
  if (pole === 'firmaId' && typeof x === 'object' && !Array.isArray(x)) {
    const n = (x as { nazov?: unknown }).nazov
    return typeof n === 'string' && n.trim() ? skrat(n) : 'firma bez názvu'
  }
  if ((pole === 'firmaLogo' || (pole === 'logo' && entita === 'firma')) && typeof x === 'object') {
    const typ = (x as { typ?: unknown }).typ
    return typeof typ === 'string' ? `logo (${typ.replace(/^image\//, '').toUpperCase()})` : 'logo'
  }
  if (pole === 'obrazok' && typeof x === 'object' && !Array.isArray(x)) return textObrazka(x as Record<string, unknown>)
  if (pole === 'dodavatelId' && typeof x === 'string') return mena[`dodavatel:${x}`] ?? 'iný dodávateľ'
  if (pole === 'rola' && typeof x === 'string') return ROLY[x] ?? x
  if (pole === 'stav' && typeof x === 'string' && entita === 'zakazka' && STAVY_ZAKAZKY.some((s) => s.kluc === x)) return nazovStavu(x as StavZakazky)
  if (pole === 'ponukaPlatnostDni' && typeof x === 'number') return plural(x, 'deň', 'dni', 'dní')
  if (pole === 'staraCenaMesiacov' && typeof x === 'number') return `po ${plural(x, 'mesiaci', 'mesiacoch', 'mesiacoch')}`
  // predvolené texty konfigurátora: zoznam poznámok, termín a splátky čitateľne (nie „2 záznamy“)
  if (pole === 'predvolenePoznamky' && Array.isArray(x)) return x.length ? skrat(x.filter((t) => typeof t === 'string').join(' · ')) : '—'
  if (pole === 'predvolenyTermin' && x && typeof x === 'object' && !Array.isArray(x)) {
    const text = (x as { text?: unknown }).text
    return typeof text === 'string' && text.trim() ? skrat(text) : 'dohodou'
  }
  if (pole === 'predvolenePlatby' && Array.isArray(x)) {
    if (x.length === 0) return 'bez splátok'
    return skrat(
      x
        .map((p) => {
          const o = (p ?? {}) as { podiel?: unknown; udalost?: unknown }
          return `${jeCislo(o.podiel) ? pct(o.podiel) : '?'}${typeof o.udalost === 'string' && o.udalost ? ` ${o.udalost}` : ''}`
        })
        .join(', '),
    )
  }
  // položky zostavy: názvy v poradí s počtom (pravidlá sú v Správe pri zostave)
  if (pole === 'polozky' && entita === 'zostava' && Array.isArray(x)) {
    if (x.length === 0) return 'bez položiek'
    const nazvy = x.map((p) => (p && typeof p === 'object' && typeof (p as { nazov?: unknown }).nazov === 'string' ? (p as { nazov: string }).nazov : '?'))
    return skrat(`${plural(x.length, 'položka', 'položky', 'položiek')}: ${nazvy.join(', ')}`)
  }
  if (entita === 'agent_skript') {
    const t = textSkriptu(pole, x, mena)
    if (t !== null) return t
  }
  if (entita === 'konfigurator_definicia') return textCastiDefinicie(pole, x)
  if (entita === 'konfig') return textVolieb(pole, x)
  if (pole === 'definiciaId' && typeof x === 'string') return 'iná podoba'
  if ((pole === 'dlzka' || pole === 'sirka' || pole === 'vyska') && jeCislo(x)) return `${fcislo(x, 0, 3)} m`
  // značky miestností ľudsky („izba, spálňa“, „mokrá miestnosť“ – ako Správa C7); iné značky (dlaždice) ako sú
  if (pole === 'znacky' && Array.isArray(x)) return x.length ? skrat((MIESTNOSTI.has(entita) ? x.map((z) => nazovZnacky(String(z))) : x).join(', ')) : 'bez značiek'
  if (pole === 'vypocetMiestnosti' && x && typeof x === 'object' && !Array.isArray(x)) return textVypoctu(x as Record<string, unknown>)
  if (pole === 'modulKod' && typeof x === 'string') return modulPodlaKodu(x)?.nazov ?? x
  if (pole === 'mj' && typeof x === 'string') return mjL(x)
  if (jeCislo(x)) {
    if (PODIELY.has(pole)) return pct(x)
    if (CENY.has(pole)) return `${fpr(x)} €`
    if (pole === 'predvoleneMnozstvo' || pole === 'mnozstvo' || pole === 'hodnota') return fcislo(x, 0, 3)
  }
  if (typeof x === 'number') return fcislo(String(x), 0, 4)
  if (ENTITY_ROZPOCTU.has(entita)) return skrat(hodnotaPola(pole, x))
  if (typeof x === 'object') return Array.isArray(x) ? plural(x.length, 'záznam', 'záznamy', 'záznamov') : 'zmenené'
  return skrat(String(x))
}

const POVOD_SKRIPTU: Record<string, string> = { rucne: 'v Správe', zakazka: 'zo zákazky', ai: 'z návrhu AI', zvyklost: 'zo zvyklostí' }

/**
 * Skript agenta v histórii: kroky ako vety („2 kroky: Zapnúť konfigurátor: Okná · …“), frázy a pôvod slovami. Veci
 * a položky konfigurátorov dodá stránka v `mena` (`veci:<kód>`, `polozky:<kód>` → id dlaždíc oddelené medzerou) –
 * „1 prácu a 3 veci“ (fáza C k20), „3 položky v Stavbe – materiál“ ako panel Agent a editor skriptu (fáza C k21).
 */
function textSkriptu(pole: string, x: unknown, mena: Readonly<Record<string, string>>): string | null {
  if (pole === 'kroky' && Array.isArray(x)) {
    const kroky = citajKroky(x)
    if (!kroky) return plural(x.length, 'krok', 'kroky', 'krokov')
    const nazov = (kod: string) => modulPodlaKodu(kod)?.nazov ?? kod
    const jeVec = (modul: string, dlazdica: string) => (mena[`veci:${modul}`] ?? '').split(' ').includes(dlazdica)
    const jePolozka = (modul: string, dlazdica: string) => (mena[`polozky:${modul}`] ?? '').split(' ').includes(dlazdica)
    return skrat(`${plural(kroky.length, 'krok', 'kroky', 'krokov')}: ${kroky.map((k) => vetaKroku(k, nazov, jeVec, jePolozka)).join(' · ')}`)
  }
  if (pole === 'frazy' && Array.isArray(x)) return x.length ? skrat(x.filter((f) => typeof f === 'string').map((f) => `„${f}“`).join(', ')) : 'bez fráz'
  if (pole === 'povod' && typeof x === 'string') return POVOD_SKRIPTU[x] ?? x
  return null
}

/** Časť definície konfigurátora v histórii: názov dlaždice, kroku či štartu s krátkym súhrnom (nie celé dáta). */
function textCastiDefinicie(pole: string, x: unknown): string {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return skrat(String(x))
  const o = x as Record<string, unknown>
  const pocet = (k: string, a: string, b: string, c: string) => (Array.isArray(o[k]) ? plural((o[k] as unknown[]).length, a, b, c) : null)
  if (pole.startsWith('dlazdica:')) return skrat([o.nazov, pocet('parametre', 'parameter', 'parametre', 'parametrov'), pocet('sucasti', 'súčasť', 'súčasti', 'súčastí')].filter(Boolean).join(' · '))
  if (pole.startsWith('krok:')) return skrat([o.nazov, pocet('dlazdice', 'dlaždica', 'dlaždice', 'dlaždíc'), pocet('odporucania', 'odporúčanie', 'odporúčania', 'odporúčaní')].filter(Boolean).join(' · '))
  if (pole.startsWith('rychlyStart:')) return skrat([o.nazov, pocet('vyskyty', 'výskyt', 'výskyty', 'výskytov')].filter(Boolean).join(' · '))
  if (pole === 'poradie') return [pocet('kroky', 'krok', 'kroky', 'krokov'), pocet('rychleStarty', 'rýchly štart', 'rýchle štarty', 'rýchlych štartov')].filter(Boolean).join(', ')
  if (pole === 'texty') return skrat([o.vsetkyMiestnosti, o.vlastneMnozstvo, o.bezMiestnosti].filter((t) => typeof t === 'string').join(' · '))
  if (pole === 'volby') {
    const zapnute = Object.keys(VOLBY_DEFINICIE).filter((k) => o[k] === true)
    return zapnute.length ? zapnute.map((k) => VOLBY_DEFINICIE[k]).join(' · ') : 'nič zapnuté'
  }
  // kolo k25 (R7): „40 W na m³ · novostavba 25 · zateplený 35“
  if (pole === 'vykonNaM3' && typeof o.predvolene === 'string') {
    const navrhy = Array.isArray(o.navrhy) ? (o.navrhy as { hodnota?: unknown; popis?: unknown }[]).map((n) => `${String(n.popis)} ${String(n.hodnota).replace('.', ',')}`) : []
    return skrat([`${o.predvolene.replace('.', ',')} W na m³`, ...navrhy].join(' · '))
  }
  return 'zmenené'
}

/** Polia časti definície – čo sa v nej zmenilo („Dlaždica – parametre a voľby“). */
const POLIA_DEFINICIE: Record<string, string> = {
  nazov: 'názov',
  ikona: 'ikona',
  mj: 'jednotka',
  sekcia: 'sekcia',
  nazovHlavnej: 'hlavný riadok',
  mnozstvo: 'množstvo',
  cena: 'cena',
  parametre: 'parametre a voľby',
  sucasti: 'súčasti',
  nazovRiadku: 'názov riadku',
  opakovanie: 'viac výskytov',
  skupinaMiestnosti: 'skupina miestností',
  odpocty: 'odpočty',
  navrhMnozstva: 'návrh množstva',
  novyVyskyt: 'ďalší výskyt',
  otazka: 'otázka',
  dlazdice: 'dlaždice',
  detaily: 'detaily',
  odporucania: 'odporúčania',
  vlastnaPraca: 'vlastná práca',
  vyskyty: 'výskyty',
  kroky: 'poradie krokov',
  rychleStarty: 'poradie rýchlych štartov',
  vsetkyMiestnosti: 'všetky miestnosti',
  vlastneMnozstvo: 'vlastné množstvo',
  bezMiestnosti: 'bez miestnosti',
  // veci a mriežka (03, 04) – aby neboli „iné“
  skryta: 'skrytie v nových zákazkách',
  bezHlavnehoRiadku: 'bez hlavného riadku',
  znacky: 'značky dlaždice',
  zvycajne: 'zvyčajné počty',
  tvary: 'ako sa to volá',
  zobrazenie: 'ako sa ukážu veci',
  suhrnRiadkov: 'súhrn riadkov pod krokom',
  // 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §6.2)
  kartyVolieb: 'karty výrobkov',
  navrhyMiestnosti: 'návrhy „Naraz:“',
  prepojenie: 'návrh z iného konfigurátora',
  poznamky: 'vety v bloku',
  // kolo k25 (R7) – potrebný výkon na m³
  predvolene: 'predvolený výkon',
  navrhy: 'návrhy pri poli',
  ...VOLBY_DEFINICIE,
}

/** Zmenené polia časti definície (obe hodnoty objekty), ľudsky; inak prázdne. */
export function zmeneneVCasti(stara: unknown, nova: unknown): string[] {
  if (!stara || !nova || typeof stara !== 'object' || typeof nova !== 'object' || Array.isArray(stara) || Array.isArray(nova)) return []
  const a = stara as Record<string, unknown>
  const b = nova as Record<string, unknown>
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => k !== 'id' && !NAZVY_V_AUDITE.has(k) && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null))
    .map((k) => POLIA_DEFINICIE[k] ?? 'iné')
}

/** Názvy, ktoré zápis histórie pridá k poradiu a kroku (`castDoAuditu`) – nie sú časťou definície. */
const NAZVY_V_AUDITE = new Set(['nazvyKrokov', 'nazvyStartov', 'nazvyDlazdic'])

// ---------------------------------------------------------------------------------------------------------------
// Rozdiel časti definície (kolo k21 B10)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Riadok zmeny časti definície: `pole` = časť s názvom a čo sa stalo („Dlaždica Plávajúca podlaha – odobratá voľba
 * Laminát“), `stara` → `nova` = konkrétne hodnoty prvej zmeny („Laminát, Vinyl → Vinyl“, „6. z 7 → 5. z 7“). Nie súhrn
 * „Plávajúca podlaha · 1 parameter → to isté“.
 */
/** `stara` null = predtým nebolo nič (pridaná časť, prvá podoba) – História ukáže iba novú hodnotu bez šípky. */
export type RozdielCasti = { pole: string; stara: string | null; nova: string }

type Zmena = { veta: string; stara: string; nova: string }
type Obj = Record<string, unknown>
/** Slovo prvku zoznamu: „voľba“, ženský rod, tvary počtu, „poradie volieb“. */
type Slovo = { slovo: string; zensky: boolean; tvary: [string, string, string]; poradie: string }

const VOLBA: Slovo = { slovo: 'voľba', zensky: true, tvary: ['voľba', 'voľby', 'volieb'], poradie: 'volieb' }
const PARAMETER: Slovo = { slovo: 'parameter', zensky: false, tvary: ['parameter', 'parametre', 'parametrov'], poradie: 'parametrov' }
const SUCAST: Slovo = { slovo: 'súčasť', zensky: true, tvary: ['súčasť', 'súčasti', 'súčastí'], poradie: 'súčastí' }
const DLAZDICA: Slovo = { slovo: 'dlaždica', zensky: true, tvary: ['dlaždica', 'dlaždice', 'dlaždíc'], poradie: 'dlaždíc' }
const KROK: Slovo = { slovo: 'krok', zensky: false, tvary: ['krok', 'kroky', 'krokov'], poradie: 'krokov' }
const START: Slovo = { slovo: 'rýchly štart', zensky: false, tvary: ['rýchly štart', 'rýchle štarty', 'rýchlych štartov'], poradie: 'rýchlych štartov' }

const objekt = (x: unknown): Obj | null => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null)
const objekty = (x: unknown): Obj[] => (Array.isArray(x) ? x.map(objekt).filter((o): o is Obj => o !== null) : [])
const textZ = (x: unknown): string => (typeof x === 'string' ? x.trim() : '')
const menoZ = (o: Obj | null | undefined): string => textZ(o?.nazov)
const idZ = (o: Obj): string => (typeof o.id === 'string' ? o.id : '')
const rovnakeJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const tvar = (s: Slovo, zensky: string, muzsky: string) => (s.zensky ? zensky : muzsky)
const veta = (...casti: string[]) => casti.filter(Boolean).join(' ')

/** Zoznam menami („Laminát, Vinyl“); bez mien (staršie záznamy) počtom („3 dlaždice“). */
function vymenuj(x: readonly Obj[], s: Slovo): string {
  if (x.length === 0) return 'žiadne'
  const mena = x.map(menoZ)
  return mena.every(Boolean) ? skrat(mena.join(', ')) : plural(x.length, ...s.tvary)
}

/** Jeden posunutý prvok (ostatné v rovnakom poradí) – pri výmene susedov ten, ktorý ide vyššie; viac posunov = „viac“. */
function posunutyPrvok(stare: readonly string[], nove: readonly string[]): { id: string; z: number; na: number } | 'viac' | null {
  if (rovnakeJson(stare, nove)) return null
  const bez = (x: readonly string[], id: string) => x.filter((y) => y !== id)
  const kandidati = nove.filter((id) => rovnakeJson(bez(stare, id), bez(nove, id)))
  const id = kandidati.find((x) => nove.indexOf(x) < stare.indexOf(x)) ?? kandidati[0]
  return id === undefined ? 'viac' : { id, z: stare.indexOf(id), na: nove.indexOf(id) }
}

/**
 * Pridané, odobraté, premenované a posunuté prvky zoznamu s id (voľby, parametre, súčasti, dlaždice v kroku …).
 * `premenovanie: false` – zoznam id s menami zo zápisu (krok, poradie): premenovanie má vlastný záznam časti.
 */
function zmenyZoznamu(vsetkyStare: readonly Obj[], vsetkyNove: readonly Obj[], s: Slovo, premenovanie = true): Zmena[] {
  const out: Zmena[] = []
  // prvok bez id sa nedá spárovať (definícia ich nemá – iba neúplné staré záznamy)
  const stare = vsetkyStare.filter(idZ)
  const nove = vsetkyNove.filter(idZ)
  const a = new Map(stare.map((o) => [idZ(o), o]))
  const b = new Map(nove.map((o) => [idZ(o), o]))
  // „odstránená voľba“ – tým istým slovom ako veta editora („Voľba „Laminát“ je odstránená“, fáza C k21)
  for (const o of stare) if (!b.has(idZ(o))) out.push({ veta: veta(tvar(s, 'odstránená', 'odstránený'), s.slovo, menoZ(o)), stara: vymenuj(stare, s), nova: vymenuj(nove, s) })
  for (const o of nove) if (!a.has(idZ(o))) out.push({ veta: veta(tvar(s, 'pridaná', 'pridaný'), s.slovo, menoZ(o)), stara: vymenuj(stare, s), nova: vymenuj(nove, s) })
  for (const o of premenovanie ? nove : []) {
    const p = a.get(idZ(o))
    if (p && menoZ(p) && menoZ(o) && menoZ(p) !== menoZ(o)) out.push({ veta: veta(tvar(s, 'premenovaná', 'premenovaný'), s.slovo, menoZ(p)), stara: menoZ(p), nova: menoZ(o) })
  }
  const spolocne = (x: readonly Obj[], y: Map<string, Obj>) => x.map(idZ).filter((id) => y.has(id))
  const posun = posunutyPrvok(spolocne(stare, b), spolocne(nove, a))
  if (posun === 'viac') out.push({ veta: `zmenené poradie ${s.poradie}`, stara: vymenuj(stare, s), nova: vymenuj(nove, s) })
  else if (posun) {
    const n = spolocne(nove, a).length
    out.push({ veta: veta(tvar(s, 'posunutá', 'posunutý'), s.slovo, menoZ(b.get(posun.id))), stara: `${posun.z + 1}. z ${n}`, nova: `${posun.na + 1}. z ${n}` })
  }
  return out
}

/** Ostatné zmenené polia časti ľudsky („množstvo, názov riadku“); jedna textová zmena aj s hodnotami. */
function ineZmeny(a: Obj, b: Obj, spracovane: readonly string[]): Zmena[] {
  const kluce = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'id' && !NAZVY_V_AUDITE.has(k) && !spracovane.includes(k) && !rovnakeJson(a[k], b[k]))
  if (kluce.length === 0) return []
  const nazvy = [...new Set(kluce.map((k) => POLIA_DEFINICIE[k] ?? 'iné'))]
  const [k] = kluce
  if (kluce.length === 1 && k !== undefined && typeof a[k] === 'string' && typeof b[k] === 'string') return [{ veta: `zmenené: ${nazvy.join(', ')}`, stara: skrat(a[k] || '—'), nova: skrat(b[k] || '—') }]
  return [{ veta: `zmenené: ${nazvy.join(', ')}`, stara: 'pôvodné', nova: 'upravené' }]
}

/** Názov voľby parametra podľa id („žiadna“ bez voľby). */
const menoVolby = (p: Obj, id: unknown) => (typeof id === 'string' ? menoZ(objekty(p.volby).find((v) => idZ(v) === id)) || 'iná' : 'žiadna')

/** Zmeny parametrov dlaždice: parametre, ich voľby (aj položka cenníka voľby) a predvolená voľba. */
function zmenyParametrov(stare: readonly Obj[], nove: readonly Obj[]): Zmena[] {
  const out = zmenyZoznamu(stare, nove, PARAMETER)
  const a = new Map(stare.map((o) => [idZ(o), o]))
  for (const p of nove) {
    const q = a.get(idZ(p))
    if (!q || rovnakeJson(q, p)) continue
    const volbyA = objekty(q.volby)
    const volbyB = objekty(p.volby)
    out.push(...zmenyZoznamu(volbyA, volbyB, VOLBA))
    const povodne = new Map(volbyA.map((v) => [idZ(v), v]))
    for (const v of volbyB) {
      const w = povodne.get(idZ(v))
      if (!w || rovnakeJson({ ...w, nazov: null }, { ...v, nazov: null })) continue
      if (!rovnakeJson(w.katalog, v.katalog)) out.push({ veta: veta('iná položka cenníka pri voľbe', menoZ(v)), stara: 'pôvodná položka', nova: 'iná položka' })
      else out.push({ veta: veta('upravená voľba', menoZ(v)), stara: 'pôvodná', nova: 'upravená' })
    }
    if (!rovnakeJson(q.predvolena, p.predvolena)) {
      const nova = menoVolby(p, p.predvolena)
      out.push({ veta: typeof p.predvolena === 'string' ? veta('predvolená voľba', nova) : 'bez predvolenej voľby', stara: menoVolby(q, q.predvolena), nova })
    }
    const ine = ineZmeny(q, p, ['nazov', 'volby', 'predvolena'])
    if (ine.length) out.push({ veta: veta('upravený parameter', menoZ(p)), stara: 'pôvodný', nova: 'upravený' })
  }
  return out
}

/** Zmeny dlaždice: názov, skrytie, parametre a voľby, súčasti, ostatné polia. */
function zmenyDlazdice(a: Obj, b: Obj): Zmena[] {
  const out: Zmena[] = []
  if (menoZ(a) !== menoZ(b)) out.push({ veta: veta('premenovaná na', menoZ(b)), stara: menoZ(a) || '—', nova: menoZ(b) || '—' })
  if (Boolean(a.skryta) !== Boolean(b.skryta)) {
    out.push(b.skryta ? { veta: 'skrytá v nových zákazkách', stara: 'ponúka sa', nova: 'skrytá' } : { veta: 'znova sa ponúka v nových zákazkách', stara: 'skrytá', nova: 'ponúka sa' })
  }
  out.push(...zmenyParametrov(objekty(a.parametre), objekty(b.parametre)))
  const sucastiA = objekty(a.sucasti)
  const sucastiB = objekty(b.sucasti)
  out.push(...zmenyZoznamu(sucastiA, sucastiB, SUCAST))
  const povodne = new Map(sucastiA.map((x) => [idZ(x), x]))
  for (const x of sucastiB) {
    const y = povodne.get(idZ(x))
    if (y && !rovnakeJson({ ...y, nazov: null }, { ...x, nazov: null })) out.push({ veta: veta('upravená súčasť', menoZ(x)), stara: 'pôvodná', nova: 'upravená' })
  }
  out.push(...ineZmeny(a, b, ['nazov', 'skryta', 'parametre', 'sucasti']))
  return out
}

/** Prvky zoznamu id s menami zo zápisu histórie (`nazvy…` – od kola k21; staršie záznamy bez mien). */
const sMenami = (ids: unknown, mena: unknown): Obj[] =>
  (Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []).map((id) => ({ id, nazov: textZ(objekt(mena)?.[id]) }))

/** Zmeny kroku: názov, otázka, sekcia, dlaždice v kroku (pridané, odobraté, posunuté), ostatné. */
function zmenyKroku(a: Obj, b: Obj): Zmena[] {
  const out: Zmena[] = []
  if (menoZ(a) !== menoZ(b)) out.push({ veta: veta('premenovaný na', menoZ(b)), stara: menoZ(a) || '—', nova: menoZ(b) || '—' })
  out.push(...zmenyZoznamu(sMenami(a.dlazdice, a.nazvyDlazdic), sMenami(b.dlazdice, b.nazvyDlazdic), DLAZDICA, false))
  out.push(...ineZmeny(a, b, ['nazov', 'dlazdice']))
  return out
}

/** Zmeny rýchleho štartu: názov, ostatné (výskyty, frázy …). */
function zmenyStartu(a: Obj, b: Obj): Zmena[] {
  const out: Zmena[] = []
  if (menoZ(a) !== menoZ(b)) out.push({ veta: veta('premenovaný na', menoZ(b)), stara: menoZ(a) || '—', nova: menoZ(b) || '—' })
  if (!rovnakeJson(a.vyskyty, b.vyskyty)) {
    const n = (x: unknown) => plural(Array.isArray(x) ? x.length : 0, 'výskyt', 'výskyty', 'výskytov')
    out.push({ veta: 'zmenené výskyty', stara: n(a.vyskyty), nova: n(b.vyskyty) })
  }
  out.push(...ineZmeny(a, b, ['nazov', 'vyskyty']))
  return out
}

/** Zmeny poradia krokov a rýchlych štartov (pridané, odobraté, posunuté – s menami zo zápisu). */
function zmenyPoradia(a: Obj, b: Obj): Zmena[] {
  return [
    ...zmenyZoznamu(sMenami(a.kroky, a.nazvyKrokov), sMenami(b.kroky, b.nazvyKrokov), KROK, false),
    ...zmenyZoznamu(sMenami(a.rychleStarty, a.nazvyStartov), sMenami(b.rychleStarty, b.nazvyStartov), START, false),
  ]
}

/**
 * Rozdiel časti definície z uložených hodnôt pred a po (dlaždica, krok, rýchly štart, poradie); pridaná a odstránená
 * časť jednou vetou. Iné časti (texty, voľby cien a riadkov) alebo nič rozpoznateľné → null (popis ako doteraz).
 */
export function rozdielCastiDefinicie(pole: string, stara: unknown, nova: unknown): RozdielCasti | null {
  const druh = pole.split(':')[0] as string
  const a = objekt(stara)
  const b = objekt(nova)
  const nazovCasti: Record<string, string> = { dlazdica: 'Dlaždica', krok: 'Krok', rychlyStart: 'Rýchly štart', poradie: 'Poradie' }
  const cast = nazovCasti[druh]
  if (!cast || (!a && !b)) return null
  const hlavicka = veta(cast, druh === 'poradie' ? '' : menoZ(a ?? b))
  if (!a || !b) {
    const s = druh === 'dlazdica' ? DLAZDICA : druh === 'krok' ? KROK : START
    return { pole: `${hlavicka} – ${a ? tvar(s, 'odstránená', 'odstránený') : tvar(s, 'pridaná', 'pridaný')}`, stara: a ? hodnotaHistorie('konfigurator_definicia', pole, stara) : null, nova: hodnotaHistorie('konfigurator_definicia', pole, nova) }
  }
  const zmeny = druh === 'dlazdica' ? zmenyDlazdice(a, b) : druh === 'krok' ? zmenyKroku(a, b) : druh === 'rychlyStart' ? zmenyStartu(a, b) : zmenyPoradia(a, b)
  const [prva] = zmeny
  if (!prva) return null
  return { pole: skrat(`${hlavicka} – ${zmeny.map((z) => z.veta).join(', ')}`), stara: prva.stara, nova: prva.nova }
}

/**
 * Podoba dlaždíc a volieb (`definiciaId`) ľudsky (kolo k21 B10): v Správe nová podoba pre nové zákazky (zákazky si
 * nechali doterajšiu), v zákazke podoba zo Správy, ktorú si zákazka vzala – nie „iná podoba (revízia)“ či „pripnutá“.
 */
function zmenaPodoby(z: Pick<ZaznamHistorie, 'entita' | 'stara' | 'nova'>): RozdielCasti | null {
  if (z.entita === 'nastavenie_modulu') {
    return { pole: 'Dlaždice a voľby pre nové zákazky', stara: z.stara ? 'doterajšia podoba – zákazky si ju nechali' : null, nova: z.nova ? (z.stara ? 'upravená podoba' : 'prvá podoba') : '—' }
  }
  if (z.entita === 'konfig') return { pole: 'Dlaždice a voľby zo Správy', stara: z.stara ? 'predošlá podoba' : null, nova: z.nova ? 'podoba k tomuto dňu' : '—' }
  return null
}

/** Voľby konfigurátora zákazky v histórii (stav dlaždice, vlastná voľba, prepis ceny, snímka ceny). */
function textVolieb(pole: string, x: unknown): string {
  if (pole === 'definiciaId') return typeof x === 'string' ? 'podoba zo Správy' : '—'
  if (!x || typeof x !== 'object') return skrat(String(x))
  const o = x as Record<string, unknown>
  if (pole === 'dlazdica') {
    const n = Array.isArray(o.vyskyty) ? o.vyskyty.length : 0
    return `${o.zapnuta ? 'zapnutá' : 'vypnutá'} · ${plural(n, 'výskyt', 'výskyty', 'výskytov')}`
  }
  if (pole === 'vlastneVolby' && Array.isArray(x)) return skrat(x.map((v) => (v && typeof v === 'object' ? String((v as { nazov?: unknown }).nazov ?? '?') : '?')).join(', '))
  if (pole === 'vlastnaDlazdica') return typeof o.nazov === 'string' ? skrat(o.nazov) : 'vlastná práca'
  if (pole === 'prepisCeny') return `${cena(o.predajMj) ?? '—'}${cena(o.nakupMj) ? ` (nákup ${cena(o.nakupMj)})` : ''}`
  if (pole === 'cena') return textCeny(o)
  return 'zmenené'
}

/** Výpočet plôch miestností (Správa): „dvere 1,6 m², okno 1,8 m², výška 2,6 m“. */
function textVypoctu(o: Record<string, unknown>): string {
  const c = (k: string, j: string) => (jeCislo(o[k]) ? `${fcislo(o[k] as string, 0, 3)} ${j}` : '?')
  return `dvere ${c('plochaDveri', 'm²')}, okno ${c('plochaOkna', 'm²')}, šírka dverí ${c('sirkaDveri', 'm')}, výška dverí ${c('vyskaDveri', 'm')}, výška miestnosti ${c('vyskaMiestnosti', 'm')}`
}

/** „spalna Spálňa“ → „Spálňa“ (kód je iba názov bez diakritiky); „9.98 Komora“ ostáva. */
function bezKoduMiestnosti(t: string): string {
  const i = t.indexOf(' ')
  if (i <= 0) return t
  const nazov = t.slice(i + 1).trim()
  return kodZNazvu({ kod: t.slice(0, i), nazov }) ? nazov : t
}

/** Názov z objektu založenia / zmazania (predmet položky, názov, značka, kód). */
function predmetZObjektu(x: unknown): string | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null
  const o = x as Record<string, unknown>
  // miestnosť: „1.01 Chodba“
  // nová revízia definície: „Stavba – práca · revízia 2“
  if (typeof o.revizia === 'number' && typeof o.modulKod === 'string') return `${modulPodlaKodu(o.modulKod)?.nazov ?? o.modulKod} · podoba ${o.revizia}`
  // technický kód = názov bez diakritiky („spalna Spálňa“) sa nepíše – iba „Spálňa“ (fáza C k20, ako Správa C7)
  if (typeof o.kod === 'string' && o.kod && !('mj' in o) && !('modulKod' in o)) {
    if (typeof o.nazov === 'string' && kodZNazvu({ kod: o.kod, nazov: o.nazov })) return skrat(o.nazov.trim())
    return skrat([o.kod, o.nazov].filter((x) => typeof x === 'string' && x).join(' '))
  }
  for (const k of ['predmet', 'znacka', 'nazov', 'meno']) {
    const h = o[k]
    if (typeof h === 'string' && h.trim()) return skrat(h.trim())
  }
  return null
}

/**
 * Čoho sa zmena týka (názov položky, dodávateľa, značka MJ …): z hodnoty pri založení / zmazaní, z čitateľného
 * id (značka MJ, kód konfigurátora, kód výmery) alebo z mien, ktoré dodala stránka (`entita:id` → názov).
 */
export function predmetZaznamu(
  z: Pick<ZaznamHistorie, 'entita' | 'entitaId' | 'stara' | 'nova' | 'pole'> & { nazovEntity?: string | null },
  mena: Readonly<Record<string, string>> = {},
): string | null {
  const zMien = mena[`${z.entita}:${z.entitaId}`]
  if (zMien) return zMien
  // názov entity, ktorá ešte existuje, dodal server (položka, sekcia, výmera, položka cenníka …); miestnosť šablóny
  // má „kód názov“ – technický kód = názov bez diakritiky sa nepíše (fáza C k20)
  if (z.nazovEntity) {
    if (z.entita === 'sablona_miestnosti') return bezKoduMiestnosti(z.nazovEntity)
    // revízia definície ľudsky – „Stavba – práca · podoba 2“ (slovo zo Správy, kolo k21 B10)
    if (z.entita === 'konfigurator_definicia') return z.nazovEntity.replace(/ · revízia (\d+)$/, ' · podoba $1')
    return z.nazovEntity
  }
  if (z.pole === null) {
    const zObjektu = predmetZObjektu(z.nova) ?? predmetZObjektu(z.stara)
    if (zObjektu) return zObjektu
  }
  if (z.pole === 'nazov' && typeof z.nova === 'string' && z.entita !== 'zakazka') return z.nova
  if (z.entita === 'merna_jednotka' || z.entita === 'vymera') return z.entitaId
  if (z.entita === 'nastavenie_modulu' || z.entita === 'modul') return modulPodlaKodu(z.entitaId)?.nazov ?? z.entitaId
  // voľby zákazky: iba konfigurátor (kľúč za lomkou je interný); snímka ceny aj s názvom položky, ak ho nesie
  if (z.entita === 'konfig') {
    const modul = modulPodlaKodu(z.entitaId.split('/')[0] as string)?.nazov ?? 'konfigurátor'
    const polozka = z.pole === 'cena' ? textZ(objekt(z.nova ?? z.stara)?.nazov) : ''
    return polozka ? `${modul} · ${polozka}` : modul
  }
  if (z.entita === 'miestnost') return z.entitaId
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Riadok histórie
// ---------------------------------------------------------------------------------------------------------------

/** Entita, ktorej sa operácia týka predovšetkým (pri iných entitách tej istej dávky sa predmet doplní o druh). */
const HLAVNA_ENTITA: Record<string, string> = {
  polozka: 'polozka',
  sekcia: 'sekcia',
  vymera: 'vymera',
  modul: 'modul',
  rozpocet: 'verzia',
  zakazka: 'zakazka',
  verzia: 'verzia',
  cennik: 'katalog_polozka',
  dodavatel: 'dodavatel',
  mj: 'merna_jednotka',
  sablonaSekcie: 'sablona_sekcie',
  sablonaMiestnosti: 'sablona_miestnosti',
  konfigurator: 'nastavenie_modulu',
  definicia: 'konfigurator_definicia',
  konfig: 'konfig',
  miestnost: 'miestnost',
  nastavenia: 'nastavenia',
  pouzivatel: 'pouzivatel',
}

/** Entity zákazky – bez zákazky v zázname (zákazka bola zmazaná) sa to povie, nie „Správa“. */
const ENTITY_ZAKAZKY = new Set<string>(ENTITY_ZAKAZIEK)

const velke = (t: string) => t.charAt(0).toLocaleUpperCase('sk') + t.slice(1)

/**
 * Predmet riadku: pri zázname inej entity, než ktorej sa operácia týka (založenie zákazky zapíše aj jej sekcie a
 * položky, naplnenie Správy viac číselníkov), sa doplní druh – „Sekcia: Práce búracie“.
 */
function predmetRiadku(z: ZaznamHistorie, mena: Readonly<Record<string, string>>): string | null {
  const predmet = predmetZaznamu(z, mena)
  const hlavna = z.operacia ? HLAVNA_ENTITA[z.operacia.split('.')[0] as string] : undefined
  if (hlavna === z.entita || (hlavna === 'zakazka' && z.entita === 'zakazka_klient')) return predmet
  const druh = ENTITY[z.entita]
  if (!druh) return predmet
  return predmet ? `${velke(druh)}: ${predmet}` : velke(druh)
}

export type RiadokHistorie = {
  id: number
  /** „12. 11. 2026 o 21:05“ */
  kedy: string
  /** meno; bez používateľa „Systém“ / „Import“ */
  kto: string
  /** „AI“, „import“, „systém“; ručná zmena null */
  zdroj: string | null
  /** „Vrátená zmena“ / „Zopakovaná zmena“ (tlačidlo Vrátiť zmenu / Znova) */
  spatZnova: string | null
  /** zákazka s odkazom; `id` null = zákazka už neexistuje; celé null = zmena Správy (mimo zákaziek) */
  zakazka: { id: string | null; text: string } | null
  /** čo sa stalo: „Upravená položka cenníka“ */
  co: string
  /** čoho sa týka: „Demontáž …“, „m²“, „Stavba – práca“ */
  predmet: string | null
  /** pole: „Množstvo“; pri založení / zmazaní null */
  pole: string | null
  stara: string | null
  nova: string | null
}

const ZDROJE: Record<ZaznamHistorie['zdroj'], string | null> = { rucne: null, ai: 'AI', import: 'import', system: 'systém' }

/** Pole riadku: pri časti definície aj čo sa v nej zmenilo („Dlaždica – parametre a voľby“). */
function popisPolaZaznamu(z: ZaznamHistorie): string {
  const pole = popisPola(z.entita, z.pole as string)
  if (z.entita !== 'konfigurator_definicia') return pole
  const zmenene = [...new Set(zmeneneVCasti(z.stara, z.nova))]
  return zmenene.length ? `${pole} – ${zmenene.join(', ')}` : pole
}

/**
 * Voľby konfigurátora v zákazke (stav dlaždice, snímka ceny …), ktoré predtým neboli – „— → zapnutá“ by bola stará hodnota,
 * ktorá neexistovala; História ukáže iba novú (fáza C k21). Ostatné polia (kód, množstvo …) „—“ ako „prázdne“ nechávajú.
 */
function bezStarejHodnoty(z: Pick<ZaznamHistorie, 'entita' | 'stara' | 'nova'>): boolean {
  return z.entita === 'konfig' && (z.stara === null || z.stara === undefined) && z.nova !== null && z.nova !== undefined
}

/** Záznam AuditLogu → riadok histórie na zobrazenie. */
export function riadokHistorie(z: ZaznamHistorie, mena: Readonly<Record<string, string>> = {}): RiadokHistorie {
  const zalozenie = z.pole === null
  // definícia a jej podoba: rozdiel z uložených hodnôt, nie súhrn „z X → na X“ (kolo k21 B10)
  const rozdiel = zalozenie ? null : z.pole === 'definiciaId' ? zmenaPodoby(z) : z.entita === 'konfigurator_definicia' ? rozdielCastiDefinicie(z.pole as string, z.stara, z.nova) : null
  return {
    id: z.id,
    kedy: formatujCas(z.kedy),
    kto: z.kto?.meno ?? (z.zdroj === 'import' ? 'Import' : 'Systém'),
    // bez používateľa je zdroj už v mene („Systém“, „Import“)
    zdroj: z.kto ? ZDROJE[z.zdroj] : null,
    spatZnova: z.spatZnova === 'spat' ? 'Vrátená zmena' : z.spatZnova === 'znova' ? 'Zopakovaná zmena' : null,
    zakazka: z.zakazka
      ? {
          id: z.zakazka.id,
          text: `${z.zakazka.cislo ? `${z.zakazka.cislo} · ` : ''}${z.zakazka.nazov || 'Zákazka'}${z.verziaCislo ? ` · verzia ${z.verziaCislo}` : ''}`,
        }
      : ENTITY_ZAKAZKY.has(z.entita)
        ? { id: null, text: 'zákazka už neexistuje' }
        : null,
    co: popisOperacie(z),
    predmet: predmetRiadku(z, mena),
    pole: zalozenie ? null : (rozdiel?.pole ?? popisPolaZaznamu(z)),
    stara: zalozenie || (rozdiel === null && bezStarejHodnoty(z)) ? null : rozdiel ? rozdiel.stara : hodnotaHistorie(z.entita, z.pole, z.stara, mena),
    nova: zalozenie ? null : (rozdiel?.nova ?? hodnotaHistorie(z.entita, z.pole, z.nova, mena)),
  }
}

/** „Strana 2 z 14 · 680 záznamov“. */
export function textStrany(s: { strana: number; pocetStran: number; spolu: number }): string {
  const zaznamy = plural(s.spolu, 'záznam', 'záznamy', 'záznamov')
  return s.pocetStran > 1 ? `Strana ${s.strana} z ${s.pocetStran} · ${zaznamy}` : zaznamy
}

// ---------------------------------------------------------------------------------------------------------------
// Filter v adrese
// ---------------------------------------------------------------------------------------------------------------

/** Filter histórie v adrese (`?zakazka=…&kto=…&druh=…&od=…&do=…&strana=…`); prázdny reťazec = bez filtra. */
export type FilterHistorieVAdrese = { zakazka: string; kto: string; druh: string; od: string; do: string }

/** Adresa strany histórie s filtrom: prázdne hodnoty a prvá strana sa vynechajú (`/sprava/historia?druh=cennik`). */
export function adresaHistorie(cesta: string, filter: FilterHistorieVAdrese, strana = 1): string {
  const p = new URLSearchParams()
  for (const k of ['zakazka', 'kto', 'druh', 'od', 'do'] as const) if (filter[k]) p.set(k, filter[k])
  if (strana > 1) p.set('strana', String(strana))
  const q = p.toString()
  return q ? `${cesta}?${q}` : cesta
}

/** Je zapnutý aspoň jeden filter? */
export function jeFiltrovane(filter: FilterHistorieVAdrese): boolean {
  return Object.values(filter).some(Boolean)
}
