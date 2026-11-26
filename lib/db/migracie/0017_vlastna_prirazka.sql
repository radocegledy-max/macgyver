-- Kolo k15: vlastná prirážka položky cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §11, rozhodnutie koordinátora) –
-- konfigurátor s „predajom z cenníka“ ráta položku s vlastnou prirážkou ako riadok `own`. Iba nový nullable stĺpec
-- a CHECK: existujúce položky ostávajú `null` (prirážka konfigurátora), hodnoty zapíše seed 04.
ALTER TABLE "katalog_polozka" ADD COLUMN "vlastna_prirazka" numeric(14, 10);--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_vlastna_prirazka" CHECK ("katalog_polozka"."vlastna_prirazka" is null or ("katalog_polozka"."vlastna_prirazka" >= 0 and "katalog_polozka"."vlastna_prirazka" <= 100));