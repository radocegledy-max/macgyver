/**
 * Transport ukladania dávok operácií (`Ulozit`, lib/operacie/protokol.ts) – jediné miesto, kadiaľ obchod na klientovi
 * posiela zmeny na server: server action `ulozDavku` dátovej vrstvy (transakcia, kontrola verzií riadkov, AuditLog,
 * idempotencia podľa `Davka.id`). Výnimka = chyba siete alebo prechodná chyba DB – obchod dávku zopakuje.
 */
import { ulozDavku } from '@/lib/data/ukladanie'
import type { Ulozit } from '@/lib/operacie'

export const ulozit: Ulozit = ulozDavku
