-- Archív rozsiahlych projektov a rozpočtársky agent Milan (migrácia 0021).
-- Čisto aditívna tabuľka pre komplexné viacpodlažné budovy (Heksov roh, Poliklinika Lučenec a ďalšie stavby).
CREATE TABLE IF NOT EXISTS "rozsiahly_projekt" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "cislo" text NOT NULL,
  "nazov" text NOT NULL,
  "podtitul" text DEFAULT '' NOT NULL,
  "lokalita" text DEFAULT '' NOT NULL,
  "typ_stavby" text DEFAULT 'klinika_administrativa' NOT NULL,
  "stav" text DEFAULT 'nacenovanie' NOT NULL,
  "firma_id" uuid REFERENCES "public"."firma"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "firma_nazov" text,
  "repozitar" text,
  "prehliadka_url" text,
  "struktura" jsonb NOT NULL,
  "podklady" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "rozpocet" jsonb NOT NULL,
  "historia_agenta" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "poznamka" text DEFAULT '' NOT NULL,
  "vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
  "vytvoril_id" text REFERENCES "public"."pouzivatel"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "verzia_riadku" integer DEFAULT 1 NOT NULL,
  "zmenene" timestamp with time zone DEFAULT now() NOT NULL,
  "zmenil_id" text REFERENCES "public"."pouzivatel"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rozsiahly_projekt_slug_uq" ON "rozsiahly_projekt" USING btree ("slug");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rozsiahly_projekt_cislo_uq" ON "rozsiahly_projekt" USING btree ("cislo");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rozsiahly_projekt_stav_idx" ON "rozsiahly_projekt" USING btree ("stav");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rozsiahly_projekt_zmenene_idx" ON "rozsiahly_projekt" USING btree ("zmenene");
