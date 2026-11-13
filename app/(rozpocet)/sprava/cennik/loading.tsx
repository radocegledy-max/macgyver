import { NacitavanieSpravy } from '@/components/sprava/ciselniky/Nacitavanie'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'

/** Načítavanie Položiek a cien pri príchode na obrazovku (zmeny filtrov ukazuje obrazovka sama – zoznam stíchne). */
export default function NacitavanieCennika() {
  return <NacitavanieSpravy nazov={obrazovkaSpravy('cennik').nazov} riadkov={10} />
}
