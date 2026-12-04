-- Nástroj Diktátor (Termínovanie projektov – odkukaný z Terminátora a integrovaný do MacGyvera).
-- 1) Konfigurácia Diktátora (zapnuté firmy, číslovanie projektov, predvolené šablóny krokov, externé osoby) v nastaveniach.
-- 2) Samostatná tabuľka projektov Diktátora s voliteľnou väzbou na zákazku MacGyvera.
ALTER TABLE "nastavenia" ADD COLUMN IF NOT EXISTS "diktator_nastavenia" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "diktator_projekt" (
  "id" text PRIMARY KEY NOT NULL,
  "firma_id" uuid NOT NULL REFERENCES "firma"("id") ON DELETE RESTRICT,
  "zakazka_id" uuid REFERENCES "zakazka"("id") ON DELETE SET NULL,
  "cislo" text NOT NULL,
  "nazov" text NOT NULL,
  "termin_iso" text NOT NULL,
  "start_iso" text NOT NULL,
  "smer" text,
  "rezim_dni" text,
  "poznamka" text NOT NULL DEFAULT '',
  "archivovany" boolean NOT NULL DEFAULT false,
  "kroky" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "vytvoril_id" text REFERENCES "pouzivatel"("id") ON DELETE SET NULL,
  "vytvoril_meno" text NOT NULL DEFAULT '',
  "vytvorene" timestamptz NOT NULL DEFAULT now(),
  "zmenene" timestamptz NOT NULL DEFAULT now(),
  "zmenil_id" text REFERENCES "pouzivatel"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "diktator_projekt_firma_idx" ON "diktator_projekt" ("firma_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "diktator_projekt_zakazka_idx" ON "diktator_projekt" ("zakazka_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "diktator_projekt_zmenene_idx" ON "diktator_projekt" ("zmenene");
