CREATE TABLE "zostava" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_kod" text NOT NULL,
	"nazov" text NOT NULL,
	"popis" text DEFAULT '' NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"aktivna" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "zostava_modul" CHECK ("zostava"."modul_kod" ~ '^[a-z0-9-]{1,80}$'),
	CONSTRAINT "zostava_nazov" CHECK ("zostava"."nazov" <> '' and "zostava"."nazov" = btrim("zostava"."nazov") and char_length("zostava"."nazov") <= 200),
	CONSTRAINT "zostava_popis" CHECK (char_length("zostava"."popis") <= 300)
);
--> statement-breakpoint
CREATE TABLE "zostava_polozka" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zostava_id" uuid NOT NULL,
	"katalog_polozka_id" uuid NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"pravidlo" text DEFAULT 'cennik' NOT NULL,
	"mnozstvo" numeric(14, 3),
	"vymera" text,
	"koeficient" numeric(10, 4),
	"predvolena_vybrana" boolean DEFAULT true NOT NULL,
	"skupina" text DEFAULT '' NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zostava_polozka_pravidlo" CHECK ("zostava_polozka"."pravidlo" in ('cennik', 'pevne', 'vymera')),
	CONSTRAINT "zostava_polozka_pevne" CHECK (("zostava_polozka"."pravidlo" = 'pevne') = ("zostava_polozka"."mnozstvo" is not null) and ("zostava_polozka"."mnozstvo" is null or "zostava_polozka"."mnozstvo" > 0)),
	CONSTRAINT "zostava_polozka_vymera" CHECK (("zostava_polozka"."pravidlo" = 'vymera') = ("zostava_polozka"."vymera" is not null) and ("zostava_polozka"."pravidlo" = 'vymera') = ("zostava_polozka"."koeficient" is not null)
        and ("zostava_polozka"."vymera" is null or "zostava_polozka"."vymera" ~ '^[a-z_][a-z0-9_]{0,59}$')
        and ("zostava_polozka"."koeficient" is null or ("zostava_polozka"."koeficient" > 0 and "zostava_polozka"."koeficient" <= 100))),
	CONSTRAINT "zostava_polozka_skupina" CHECK ("zostava_polozka"."skupina" = btrim("zostava_polozka"."skupina") and char_length("zostava_polozka"."skupina") <= 100)
);
--> statement-breakpoint
ALTER TABLE "zostava" ADD CONSTRAINT "zostava_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zostava_polozka" ADD CONSTRAINT "zostava_polozka_zostava_id_zostava_id_fk" FOREIGN KEY ("zostava_id") REFERENCES "public"."zostava"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zostava_polozka" ADD CONSTRAINT "zostava_polozka_katalog_polozka_id_katalog_polozka_id_fk" FOREIGN KEY ("katalog_polozka_id") REFERENCES "public"."katalog_polozka"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "zostava_nazov_uq" ON "zostava" USING btree ("modul_kod",lower("nazov"));--> statement-breakpoint
CREATE INDEX "zostava_poradie_idx" ON "zostava" USING btree ("modul_kod","poradie");--> statement-breakpoint
CREATE UNIQUE INDEX "zostava_polozka_uq" ON "zostava_polozka" USING btree ("zostava_id","katalog_polozka_id");--> statement-breakpoint
CREATE INDEX "zostava_polozka_katalog_idx" ON "zostava_polozka" USING btree ("katalog_polozka_id");--> statement-breakpoint

-- Ručná časť (drizzle-kit triggery negeneruje): verzia_riadku a zmenene pri každej zmene zostavy (súbežná úprava).
-- Položky zostavy sa menia iba spolu so zostavou (jedna verzia riadku na celú zostavu).
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON zostava FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
COMMENT ON TABLE zostava IS 'Zostava konfigurátora: pomenovaná sada položiek cenníka s pravidlami množstva (Správa → Konfigurátory → Zostavy).';
--> statement-breakpoint
COMMENT ON TABLE zostava_polozka IS 'Položka zostavy: položka cenníka a pravidlo množstva (cennik / pevne / vymera × koeficient), voliteľná, skupina alternatív.';
--> statement-breakpoint
COMMENT ON COLUMN zostava_polozka.koeficient IS 'Pravidlo vymera: množstvo = výmera × koeficient; 1 = položka sa na výmeru naviaže (množstvo ostane živé).';
