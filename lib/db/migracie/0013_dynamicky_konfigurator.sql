CREATE TABLE "konfigurator_definicia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_kod" text NOT NULL,
	"revizia" integer NOT NULL,
	"format" smallint DEFAULT 1 NOT NULL,
	"dokument" jsonb NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "konfigurator_definicia_revizia_uq" UNIQUE("modul_kod","revizia"),
	CONSTRAINT "konfigurator_definicia_modul_kod_check" CHECK ("konfigurator_definicia"."modul_kod" ~ '^[a-z0-9-]{1,80}$'),
	CONSTRAINT "konfigurator_definicia_revizia_check" CHECK ("konfigurator_definicia"."revizia" > 0),
	CONSTRAINT "konfigurator_definicia_dokument_check" CHECK (jsonb_typeof("konfigurator_definicia"."dokument") = 'object')
);
--> statement-breakpoint
ALTER TABLE "miestnost" ALTER COLUMN "poradie" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "dlzka" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "sirka" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "vyska" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "dvere" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "okna" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "miestnost" ADD COLUMN "znacky" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "modul" ADD COLUMN "definicia_id" uuid;--> statement-breakpoint
ALTER TABLE "modul" ADD COLUMN "volby" jsonb;--> statement-breakpoint
ALTER TABLE "polozka" ADD COLUMN "konfig_kluc" text;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD COLUMN "vypocet_miestnosti" jsonb DEFAULT '{"plochaDveri":"1.6","plochaOkna":"1.8","sirkaDveri":"0.8","vyskaDveri":"2","vyskaMiestnosti":"2.6"}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenia" ADD COLUMN "vypocet_miestnosti" jsonb DEFAULT '{"plochaDveri":"1.6","plochaOkna":"1.8","sirkaDveri":"0.8","vyskaDveri":"2","vyskaMiestnosti":"2.6"}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "definicia_id" uuid;--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "dlzka" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "sirka" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "dvere" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "okna" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "znacky" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "sablona_miestnosti" ADD COLUMN "v_novej_zakazke" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "konfigurator_definicia" ADD CONSTRAINT "konfigurator_definicia_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "konfigurator_definicia" ADD CONSTRAINT "konfigurator_definicia_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modul" ADD CONSTRAINT "modul_definicia_id_konfigurator_definicia_id_fk" FOREIGN KEY ("definicia_id") REFERENCES "public"."konfigurator_definicia"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_definicia_id_konfigurator_definicia_id_fk" FOREIGN KEY ("definicia_id") REFERENCES "public"."konfigurator_definicia"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "modul_definicia_idx" ON "modul" USING btree ("definicia_id") WHERE "modul"."definicia_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "polozka_konfig_kluc_uq" ON "polozka" USING btree ("modul_id","konfig_kluc") WHERE "polozka"."konfig_kluc" is not null;--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_dlzka_check" CHECK ("miestnost"."dlzka" is null or "miestnost"."dlzka" >= 0);--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_sirka_check" CHECK ("miestnost"."sirka" is null or "miestnost"."sirka" >= 0);--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_vyska_check" CHECK ("miestnost"."vyska" is null or "miestnost"."vyska" >= 0);--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_dvere_check" CHECK ("miestnost"."dvere" between 0 and 99);--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_okna_check" CHECK ("miestnost"."okna" between 0 and 99);--> statement-breakpoint
ALTER TABLE "modul" ADD CONSTRAINT "modul_volby" CHECK (("modul"."definicia_id" is null) = ("modul"."volby" is null) and ("modul"."volby" is null or jsonb_typeof("modul"."volby") = 'object'));--> statement-breakpoint
ALTER TABLE "polozka" ADD CONSTRAINT "polozka_konfig_kluc_check" CHECK ("polozka"."konfig_kluc" is null or "polozka"."konfig_kluc" ~ '^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$');--> statement-breakpoint

-- Ručná časť (docs/KONFIGURATOR-DYNAMICKY.md §2.2): verzia riadku definície a nemennosť revízie, ktorú používa zákazka.
-- Existujúce dáta sa nemenia: moduly nemajú voľby (definicia_id a volby null), položky nemajú konfig_kluc, miestnosti
-- majú prázdne rozmery, verzie a nastavenia predvolené konštanty výpočtu plôch.
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON konfigurator_definicia
  FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE FUNCTION konfigurator_definicia_strazit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM modul WHERE definicia_id = OLD.id) THEN
    RAISE EXCEPTION 'Revízia % konfigurátora % je použitá v zákazke a nedá sa meniť.', OLD.revizia, OLD.modul_kod;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
CREATE TRIGGER strazit_pouzitu BEFORE UPDATE OR DELETE ON konfigurator_definicia
  FOR EACH ROW EXECUTE FUNCTION konfigurator_definicia_strazit();
--> statement-breakpoint
COMMENT ON TABLE konfigurator_definicia IS 'Revízie definícií dynamických konfigurátorov (dokument DefiniciaKonfiguratora); revízia použitá v module zákazky je nemenná.';
--> statement-breakpoint
COMMENT ON COLUMN nastavenie_modulu.definicia_id IS 'Aktívna revízia definície dynamického konfigurátora pre nové použitie; null = konfigurátor bez definície (tabuľka).';
--> statement-breakpoint
COMMENT ON COLUMN modul.definicia_id IS 'Pripnutá revízia definície dynamického konfigurátora; null = modul bez volieb.';
--> statement-breakpoint
COMMENT ON COLUMN modul.volby IS 'Voľby zákazky v dynamickom konfigurátore (KonfigModulu bez definiciaId); null práve vtedy, keď definicia_id je null.';
--> statement-breakpoint
COMMENT ON COLUMN polozka.konfig_kluc IS 'Generovaný riadok dynamického konfigurátora (<výskyt>:hl | <výskyt>:<súčasť>); null = ručná položka.';
--> statement-breakpoint
COMMENT ON COLUMN verzia_rozpoctu.vypocet_miestnosti IS 'Snímka konštánt výpočtu plôch z Nastavení pri založení zákazky (kópia verzie ju prenesie).';
--> statement-breakpoint
COMMENT ON COLUMN sablona_miestnosti.v_novej_zakazke IS 'Nová prázdna zákazka dostane túto miestnosť (predvolene nie).';
