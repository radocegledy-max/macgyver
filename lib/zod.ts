/**
 * Zod pre celú aplikáciu – importuj `z` iba odtiaľto (eslint `no-restricted-imports`), nie priamo zo „zod“.
 *
 * Zod 4 pri vytváraní objektovej schémy skúša, či smie kompilovať rýchly parser cez `new Function("")`. Pri prísnej
 * CSP (bez 'unsafe-eval', lib/bezpecnost/csp.ts) výnimku síce zachytí, ale prehliadač aj tak nahlási porušenie CSP
 * (`securitypolicyviolation`, chyba v konzole). `jitless` sondu vypne – a musí platiť skôr, než vznikne prvá schéma,
 * preto je nastavené tu, v module, ktorý každý súbor so schémami importuje ako prvý (ES moduly sa vyhodnocujú
 * v poradí importov, telo tohto modulu teda beží pred telom modulu so schémami).
 */
import { z } from 'zod'

z.config({ jitless: true })

export { z }
