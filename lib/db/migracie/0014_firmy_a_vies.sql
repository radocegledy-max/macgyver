-- Kolo k9: firmy, ktoré vystavujú ponuku, a overenie IČ DPH vo VIES (docs/ODCHYLKY.md, Kolo k9).
-- Existujúce dáta: z údajov firmy a textov ponuky v `nastavenia` (aj keď sú prázdne) vznikne prvá firma, je
-- predvolená a dostanú ju všetky zákazky. Stĺpce `nastavenia.firma_*` a `ponuka_*` ostávajú (zastarané, číta ich
-- predošlé vydanie pri návrate). Odoslané verzie so snímkou sa nemenia. Verzie riadkov zákaziek sa nemenia
-- (ADD COLUMN nespúšťa triggery). Dodávatelia a klienti dostanú prázdne DIČ / IČ DPH / adresu / IČO a bez overenia.
CREATE TABLE "firma" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"ico" text DEFAULT '' NOT NULL,
	"dic" text DEFAULT '' NOT NULL,
	"ic_dph" text DEFAULT '' NOT NULL,
	"adresa" text DEFAULT '' NOT NULL,
	"logo" "bytea",
	"logo_typ" text,
	"ponuka_uvod" text DEFAULT '' NOT NULL,
	"ponuka_zaver" text DEFAULT '' NOT NULL,
	"ponuka_platnost_dni" integer DEFAULT 30 NOT NULL,
	"vies" jsonb,
	"aktivna" boolean DEFAULT true NOT NULL,
	"predvolena" boolean DEFAULT false NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "firma_logo" CHECK (("firma"."logo" is null) = ("firma"."logo_typ" is null)),
	CONSTRAINT "firma_platnost_ponuky" CHECK ("firma"."ponuka_platnost_dni" between 1 and 365),
	CONSTRAINT "firma_predvolena_aktivna" CHECK (not "firma"."predvolena" or "firma"."aktivna"),
	CONSTRAINT "firma_vies" CHECK ("firma"."vies" is null or jsonb_typeof("firma"."vies") = 'object'),
	CONSTRAINT "firma_nazov" CHECK (char_length("firma"."nazov") <= 200)
);
--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "firma_predvolena_uq" ON "firma" USING btree ("predvolena") WHERE "firma"."predvolena";
--> statement-breakpoint
CREATE INDEX "firma_poradie_idx" ON "firma" USING btree ("poradie");
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON firma FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
-- prvá firma z doterajších Nastavení (logo, texty a platnosť ponuky tiež), predvolená
INSERT INTO firma (nazov, ico, dic, ic_dph, adresa, logo, logo_typ, ponuka_uvod, ponuka_zaver, ponuka_platnost_dni, predvolena, aktivna, poradie, zmenil_id)
SELECT left(n.firma_nazov, 200), n.firma_ico, n.firma_dic, n.firma_ic_dph, n.firma_adresa, n.firma_logo, n.firma_logo_typ,
       n.ponuka_uvod, n.ponuka_zaver, n.ponuka_platnost_dni, true, true, 0, n.zmenil_id
FROM nastavenia n WHERE n.id = 1;
--> statement-breakpoint
INSERT INTO firma (predvolena) SELECT true WHERE NOT EXISTS (SELECT 1 FROM firma);
--> statement-breakpoint
-- záznam v Histórii zmien: firma vznikla z Nastavení (systém)
INSERT INTO audit_log (entita, entita_id, nova_hodnota, zdroj, operacia)
SELECT 'firma', f.id::text, jsonb_build_object('nazov', f.nazov, 'ico', f.ico, 'dic', f.dic, 'icDph', f.ic_dph, 'adresa', f.adresa, 'predvolena', true, 'zdroj', 'nastavenia'), 'system', 'firma.migracia'
FROM firma f;
--> statement-breakpoint
-- predvolená firma pre vkladanie zákazky bez firmy (sprievodca, import, vzor, testy; aj predošlé vydanie po návrate)
CREATE FUNCTION predvolena_firma_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM firma WHERE predvolena $$;
--> statement-breakpoint
ALTER TABLE "zakazka" ADD COLUMN "firma_id" uuid DEFAULT predvolena_firma_id() NOT NULL;
--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_firma_id_firma_id_fk" FOREIGN KEY ("firma_id") REFERENCES "public"."firma"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "zakazka_firma_idx" ON "zakazka" USING btree ("firma_id");
--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD COLUMN "ico" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD COLUMN "dic" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD COLUMN "ic_dph" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD COLUMN "vies" jsonb;
--> statement-breakpoint
ALTER TABLE "dodavatel" ADD COLUMN "dic" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "dodavatel" ADD COLUMN "ic_dph" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "dodavatel" ADD COLUMN "adresa" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "dodavatel" ADD COLUMN "vies" jsonb;
