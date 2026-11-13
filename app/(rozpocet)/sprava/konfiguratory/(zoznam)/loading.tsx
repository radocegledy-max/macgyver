import { NacitavanieSpravy } from '@/components/sprava/ciselniky/Nacitavanie'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'

export default function Nacitavanie() {
  return <NacitavanieSpravy nazov={obrazovkaSpravy('konfiguratory').nazov} />
}
