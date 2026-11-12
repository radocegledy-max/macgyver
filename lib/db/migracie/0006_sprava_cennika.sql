CREATE TABLE "merna_jednotka" (
	"znacka" text PRIMARY KEY NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"aktivna" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "merna_jednotka_znacka" CHECK ("merna_jednotka"."znacka" <> '' and "merna_jednotka"."znacka" = btrim("merna_jednotka"."znacka") and char_length("merna_jednotka"."znacka") <= 20)
);
--> statement-breakpoint
CREATE TABLE "nastavenie_modulu" (
	"modul_kod" text PRIMARY KEY NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"skryty" boolean DEFAULT false NOT NULL,
	"predvolene_zapnuty" boolean DEFAULT true NOT NULL,
	"predvolena_prirazka" numeric(14, 10),
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "nastavenie_modulu_kod" CHECK ("nastavenie_modulu"."modul_kod" ~ '^[a-z0-9-]{1,80}$'),
	CONSTRAINT "nastavenie_modulu_prirazka" CHECK ("nastavenie_modulu"."predvolena_prirazka" is null or ("nastavenie_modulu"."predvolena_prirazka" >= 0 and "nastavenie_modulu"."predvolena_prirazka" <= 100))
);
--> statement-breakpoint
CREATE TABLE "sablona_miestnosti" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kod" text NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"aktivna" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "sablona_miestnosti_kod" CHECK ("sablona_miestnosti"."kod" <> '' and "sablona_miestnosti"."kod" = btrim("sablona_miestnosti"."kod") and char_length("sablona_miestnosti"."kod") <= 20)
);
--> statement-breakpoint
CREATE TABLE "sablona_sekcie" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_kod" text NOT NULL,
	"nazov" text NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"aktivna" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "sablona_sekcie_nazov" CHECK ("sablona_sekcie"."nazov" <> '' and "sablona_sekcie"."nazov" = btrim("sablona_sekcie"."nazov") and char_length("sablona_sekcie"."nazov") <= 200),
	CONSTRAINT "sablona_sekcie_modul" CHECK ("sablona_sekcie"."modul_kod" ~ '^[a-z0-9-]{1,80}$')
);
--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "sekcia" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "udaje" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "poradie" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "predvolene_mnozstvo" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "predvolena_vazba" text;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "poznamka" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenia" ADD COLUMN "ponuka_uvod" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenia" ADD COLUMN "ponuka_zaver" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenia" ADD COLUMN "ponuka_platnost_dni" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "merna_jednotka" ADD CONSTRAINT "merna_jednotka_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD CONSTRAINT "sablona_miestnosti_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sablona_sekcie" ADD CONSTRAINT "sablona_sekcie_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "merna_jednotka_znacka_uq" ON "merna_jednotka" USING btree (lower("znacka"));--> statement-breakpoint
CREATE UNIQUE INDEX "sablona_miestnosti_kod_uq" ON "sablona_miestnosti" USING btree (lower("kod"));--> statement-breakpoint
CREATE UNIQUE INDEX "sablona_sekcie_nazov_uq" ON "sablona_sekcie" USING btree ("modul_kod",lower("nazov"));--> statement-breakpoint
CREATE INDEX "sablona_sekcie_poradie_idx" ON "sablona_sekcie" USING btree ("modul_kod","poradie");--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_udaje_objekt" CHECK (jsonb_typeof("katalog_polozka"."udaje") = 'object');--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_predvolene_mnozstvo" CHECK ("katalog_polozka"."predvolene_mnozstvo" is null or "katalog_polozka"."predvolene_mnozstvo" > 0);--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_predvolena_vazba" CHECK ("katalog_polozka"."predvolena_vazba" is null or "katalog_polozka"."predvolena_vazba" ~ '^[a-z_][a-z0-9_]{0,59}$');--> statement-breakpoint
ALTER TABLE "nastavenia" ADD CONSTRAINT "nastavenia_platnost_ponuky" CHECK ("nastavenia"."ponuka_platnost_dni" between 1 and 365);--> statement-breakpoint

-- Ručná časť (drizzle-kit triggery negeneruje): verzia_riadku a zmenene pri každej zmene riadku (súbežná úprava),
-- rovnako ako ostatné editovateľné tabuľky (migrácia 0001). Existujúce riadky cenníka dostanú predvolené hodnoty
-- nových stĺpcov (sekcia '', údaje {}, poradie 0, bez predvoleného množstva a väzby); doplní ich db:napln-spravu.
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON merna_jednotka FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON sablona_sekcie FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON sablona_miestnosti FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON nastavenie_modulu FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
COMMENT ON COLUMN katalog_polozka.sekcia IS 'Názov sekcie v module (šablóna sablona_sekcie); prázdny = nezaradená.';
--> statement-breakpoint
COMMENT ON COLUMN katalog_polozka.udaje IS 'Údaje pre položku zákazky (kľúče ako polozka.udaje, bez miestnosti a interných kľúčov).';
--> statement-breakpoint
COMMENT ON COLUMN katalog_polozka.predvolene_mnozstvo IS 'Množstvo novej položky zákazky; null = 1.';
--> statement-breakpoint
COMMENT ON COLUMN nastavenie_modulu.predvolena_prirazka IS 'Prirážka modulu v novej zákazke; null = predvolená prirážka z Nastavení.';
