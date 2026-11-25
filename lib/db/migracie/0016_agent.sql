-- Kolo k10 – agent (docs/AGENT.md §2): skripty firmy, úlohy agenta, návrhy zo zvyklostí a pravidlá „zvyčajne aj“.
-- Iba nové tabuľky: existujúce dáta, zákazky ani ich verzie riadkov sa nemenia.
CREATE TABLE "agent_navrh" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"druh" text NOT NULL,
	"odtlacok" text NOT NULL,
	"stav" text DEFAULT 'caka' NOT NULL,
	"modul_kod" text,
	"obsah" jsonb NOT NULL,
	"dokaz" jsonb NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"prepocitane" timestamp with time zone DEFAULT now() NOT NULL,
	"rozhodol_id" text,
	"rozhodnute" timestamp with time zone,
	"vysledok_id" uuid,
	CONSTRAINT "agent_navrh_druh" CHECK ("agent_navrh"."druh" in ('skript', 'zvycajne', 'prirazka', 'texty', 'prikaz')),
	CONSTRAINT "agent_navrh_stav" CHECK ("agent_navrh"."stav" in ('caka', 'prijaty', 'zamietnuty', 'neplatny')),
	CONSTRAINT "agent_navrh_rozhodnutie" CHECK (("agent_navrh"."stav" in ('prijaty', 'zamietnuty')) = ("agent_navrh"."rozhodnute" is not null)),
	CONSTRAINT "agent_navrh_json" CHECK (jsonb_typeof("agent_navrh"."obsah") = 'object' and jsonb_typeof("agent_navrh"."dokaz") = 'object'),
	CONSTRAINT "agent_navrh_odtlacok" CHECK (char_length("agent_navrh"."odtlacok") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "agent_pravidlo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_kod" text NOT NULL,
	"ak_katalog_polozka_id" uuid NOT NULL,
	"pridat_katalog_polozka_id" uuid NOT NULL,
	"pravidlo" jsonb NOT NULL,
	"pocet" integer NOT NULL,
	"z" integer NOT NULL,
	"aktivne" boolean DEFAULT true NOT NULL,
	"navrh_id" uuid,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "agent_pravidlo_modul" CHECK ("agent_pravidlo"."modul_kod" ~ '^[a-z0-9-]{1,80}$'),
	CONSTRAINT "agent_pravidlo_rozne" CHECK ("agent_pravidlo"."ak_katalog_polozka_id" <> "agent_pravidlo"."pridat_katalog_polozka_id"),
	CONSTRAINT "agent_pravidlo_dokaz" CHECK ("agent_pravidlo"."pocet" >= 1 and "agent_pravidlo"."z" >= "agent_pravidlo"."pocet"),
	CONSTRAINT "agent_pravidlo_json" CHECK (jsonb_typeof("agent_pravidlo"."pravidlo") = 'object')
);
--> statement-breakpoint
CREATE TABLE "agent_skript" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nazov" text NOT NULL,
	"popis" text DEFAULT '' NOT NULL,
	"frazy" text[] DEFAULT '{}'::text[] NOT NULL,
	"kroky" jsonb NOT NULL,
	"format" smallint DEFAULT 1 NOT NULL,
	"aktivny" boolean DEFAULT true NOT NULL,
	"povod" text DEFAULT 'rucne' NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "agent_skript_nazov" CHECK ("agent_skript"."nazov" <> '' and "agent_skript"."nazov" = btrim("agent_skript"."nazov") and char_length("agent_skript"."nazov") <= 120),
	CONSTRAINT "agent_skript_popis" CHECK (char_length("agent_skript"."popis") <= 300),
	CONSTRAINT "agent_skript_frazy" CHECK (cardinality("agent_skript"."frazy") <= 10),
	CONSTRAINT "agent_skript_kroky" CHECK (jsonb_typeof("agent_skript"."kroky") = 'array'),
	CONSTRAINT "agent_skript_povod" CHECK ("agent_skript"."povod" in ('rucne', 'zakazka', 'ai', 'zvyklost'))
);
--> statement-breakpoint
CREATE TABLE "agent_uloha" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kedy" timestamp with time zone DEFAULT now() NOT NULL,
	"kto_id" text,
	"obrazovka" text NOT NULL,
	"druh" text NOT NULL,
	"vysledok" text NOT NULL,
	"skript_id" uuid,
	"zakazka_id" uuid,
	"ai_navrh_id" uuid,
	"text" text DEFAULT '' NOT NULL,
	"kluc" text DEFAULT '' NOT NULL,
	"obsah" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "agent_uloha_obrazovka" CHECK ("agent_uloha"."obrazovka" ~ '^[a-z-]{1,40}$'),
	CONSTRAINT "agent_uloha_druh" CHECK ("agent_uloha"."druh" in ('skript', 'pravidlo', 'ai')),
	CONSTRAINT "agent_uloha_vysledok" CHECK ("agent_uloha"."vysledok" in ('hotovo', 'navrh', 'prijaty', 'zamietnuty', 'nic', 'chyba')),
	CONSTRAINT "agent_uloha_text" CHECK (char_length("agent_uloha"."text") <= 2000 and char_length("agent_uloha"."kluc") <= 300),
	CONSTRAINT "agent_uloha_obsah" CHECK (jsonb_typeof("agent_uloha"."obsah") = 'object')
);
--> statement-breakpoint
ALTER TABLE "agent_navrh" ADD CONSTRAINT "agent_navrh_rozhodol_id_pouzivatel_id_fk" FOREIGN KEY ("rozhodol_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_pravidlo" ADD CONSTRAINT "agent_pravidlo_ak_katalog_polozka_id_katalog_polozka_id_fk" FOREIGN KEY ("ak_katalog_polozka_id") REFERENCES "public"."katalog_polozka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_pravidlo" ADD CONSTRAINT "agent_pravidlo_pridat_katalog_polozka_id_katalog_polozka_id_fk" FOREIGN KEY ("pridat_katalog_polozka_id") REFERENCES "public"."katalog_polozka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_pravidlo" ADD CONSTRAINT "agent_pravidlo_navrh_id_agent_navrh_id_fk" FOREIGN KEY ("navrh_id") REFERENCES "public"."agent_navrh"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_pravidlo" ADD CONSTRAINT "agent_pravidlo_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_skript" ADD CONSTRAINT "agent_skript_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_skript" ADD CONSTRAINT "agent_skript_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_uloha" ADD CONSTRAINT "agent_uloha_kto_id_pouzivatel_id_fk" FOREIGN KEY ("kto_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_uloha" ADD CONSTRAINT "agent_uloha_skript_id_agent_skript_id_fk" FOREIGN KEY ("skript_id") REFERENCES "public"."agent_skript"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_uloha" ADD CONSTRAINT "agent_uloha_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_uloha" ADD CONSTRAINT "agent_uloha_ai_navrh_id_ai_navrh_id_fk" FOREIGN KEY ("ai_navrh_id") REFERENCES "public"."ai_navrh"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_navrh_odtlacok_uq" ON "agent_navrh" USING btree ("odtlacok");--> statement-breakpoint
CREATE INDEX "agent_navrh_stav_idx" ON "agent_navrh" USING btree ("stav","vytvorene" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "agent_pravidlo_uq" ON "agent_pravidlo" USING btree ("ak_katalog_polozka_id","pridat_katalog_polozka_id");--> statement-breakpoint
CREATE INDEX "agent_pravidlo_modul_idx" ON "agent_pravidlo" USING btree ("modul_kod");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_skript_nazov_uq" ON "agent_skript" USING btree (lower("nazov"));--> statement-breakpoint
CREATE INDEX "agent_uloha_kedy_idx" ON "agent_uloha" USING btree ("kedy" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "agent_uloha_skript_idx" ON "agent_uloha" USING btree ("skript_id","kedy" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "agent_uloha_kluc_idx" ON "agent_uloha" USING btree ("kluc") WHERE "agent_uloha"."druh" = 'ai' and "agent_uloha"."vysledok" = 'prijaty';
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON agent_skript FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON agent_pravidlo FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
