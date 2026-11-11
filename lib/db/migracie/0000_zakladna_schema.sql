CREATE TYPE "public"."rezim_ceny" AS ENUM('inherit', 'own', 'fixed', 'list');--> statement-breakpoint
CREATE TYPE "public"."skupina_modulu" AS ENUM('stavba', 'povrchy', 'interier', 'rezia');--> statement-breakpoint
CREATE TYPE "public"."stav_ai_navrhu" AS ENUM('caka', 'prijaty', 'zamietnuty');--> statement-breakpoint
CREATE TYPE "public"."stav_verzie" AS ENUM('rozpracovana', 'odoslana', 'schvalena', 'zamietnuta');--> statement-breakpoint
CREATE TYPE "public"."stav_zakazky" AS ENUM('rozpracovane', 'odoslane', 'schvalene', 'realizacia', 'ukoncene');--> statement-breakpoint
CREATE TYPE "public"."zdroj_ceny" AS ENUM('rucne', 'cennik', 'ponuka_dodavatela', 'zakazka', 'import');--> statement-breakpoint
CREATE TYPE "public"."zdroj_zmeny" AS ENUM('rucne', 'ai', 'import', 'system');--> statement-breakpoint
CREATE TABLE "dvojfaktor" (
	"id" text PRIMARY KEY NOT NULL,
	"tajomstvo" text NOT NULL,
	"zalozne_kody" text NOT NULL,
	"pouzivatel_id" text NOT NULL,
	"overeny" boolean DEFAULT true,
	"neuspesne_overenia" integer DEFAULT 0,
	"zamknute_do" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "obmedzenie_pokusov" (
	"id" text PRIMARY KEY NOT NULL,
	"kluc" text NOT NULL,
	"pocet" integer NOT NULL,
	"posledna_poziadavka" bigint NOT NULL,
	CONSTRAINT "obmedzenie_pokusov_kluc_unique" UNIQUE("kluc")
);
--> statement-breakpoint
CREATE TABLE "overenie" (
	"id" text PRIMARY KEY NOT NULL,
	"identifikator" text NOT NULL,
	"hodnota" text NOT NULL,
	"vyprsi" timestamp with time zone NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pouzivatel" (
	"id" text PRIMARY KEY NOT NULL,
	"meno" text NOT NULL,
	"email" text NOT NULL,
	"email_overeny" boolean DEFAULT false NOT NULL,
	"obrazok" text,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"rola" text DEFAULT 'citatel' NOT NULL,
	"deaktivovany" boolean DEFAULT false NOT NULL,
	"dovod_deaktivacie" text,
	"deaktivovany_do" timestamp with time zone,
	"dvojfaktor_zapnuty" boolean DEFAULT false NOT NULL,
	"musi_zmenit_heslo" boolean DEFAULT false NOT NULL,
	CONSTRAINT "pouzivatel_email_unique" UNIQUE("email"),
	CONSTRAINT "pouzivatel_rola_platna" CHECK ("pouzivatel"."rola" in ('admin', 'rozpoctar', 'citatel'))
);
--> statement-breakpoint
CREATE TABLE "relacia" (
	"id" text PRIMARY KEY NOT NULL,
	"vyprsi" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_adresa" text,
	"prehliadac" text,
	"pouzivatel_id" text NOT NULL,
	"zastupuje_id" text,
	CONSTRAINT "relacia_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "ucet_prihlasenia" (
	"id" text PRIMARY KEY NOT NULL,
	"externe_id" text NOT NULL,
	"poskytovatel" text NOT NULL,
	"pouzivatel_id" text NOT NULL,
	"pristupovy_token" text,
	"obnovovaci_token" text,
	"id_token" text,
	"pristupovy_token_vyprsi" timestamp with time zone,
	"obnovovaci_token_vyprsi" timestamp with time zone,
	"rozsah" text,
	"heslo" text,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vykres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zakazka_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"subor_cesta" text,
	"subor_nazov" text,
	"subor_typ" text,
	"subor_velkost" bigint,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "vykres_kod_v_zakazke_uq" UNIQUE("zakazka_id","kod"),
	CONSTRAINT "vykres_subor_velkost" CHECK ("vykres"."subor_velkost" is null or "vykres"."subor_velkost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "zakazka" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nazov" text NOT NULL,
	"stav" "stav_zakazky" DEFAULT 'rozpracovane' NOT NULL,
	"zodpovedny_id" text,
	"ai_povolene" boolean DEFAULT true NOT NULL,
	"archivovana_kedy" timestamp with time zone,
	"archivoval_id" text,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text
);
--> statement-breakpoint
CREATE TABLE "zakazka_klient" (
	"zakazka_id" uuid PRIMARY KEY NOT NULL,
	"meno" text DEFAULT '' NOT NULL,
	"adresa" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"telefon" text DEFAULT '' NOT NULL,
	"poznamka" text DEFAULT '' NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text
);
--> statement-breakpoint
CREATE TABLE "dodavatel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nazov" text NOT NULL,
	"ico" text DEFAULT '' NOT NULL,
	"kontakt" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"telefon" text DEFAULT '' NOT NULL,
	"web" text DEFAULT '' NOT NULL,
	"poznamka" text DEFAULT '' NOT NULL,
	"aktivny" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text
);
--> statement-breakpoint
CREATE TABLE "katalog_cena" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"katalog_polozka_id" uuid NOT NULL,
	"platnost_od" date NOT NULL,
	"nakup_mj" numeric(14, 4),
	"cennikova_cena" numeric(14, 4),
	"rabat" numeric(14, 10),
	"predaj_mj" numeric(14, 4),
	"zdroj" "zdroj_ceny" NOT NULL,
	"zdroj_popis" text DEFAULT '' NOT NULL,
	"zdroj_zakazka_id" uuid,
	"dodavatel_id" uuid,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	CONSTRAINT "katalog_cena_rabat" CHECK ("katalog_cena"."rabat" is null or ("katalog_cena"."rabat" >= 0 and "katalog_cena"."rabat" <= 1))
);
--> statement-breakpoint
CREATE TABLE "katalog_polozka" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kod" text,
	"nazov" text NOT NULL,
	"mj" text DEFAULT '' NOT NULL,
	"popis" text DEFAULT '' NOT NULL,
	"modul_kod" text,
	"dodavatel_id" uuid,
	"aktivna" boolean DEFAULT true NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text
);
--> statement-breakpoint
CREATE TABLE "miestnost" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verzia_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"plocha" numeric(14, 3),
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "miestnost_kod_vo_verzii_uq" UNIQUE("verzia_id","kod")
);
--> statement-breakpoint
CREATE TABLE "modul" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verzia_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"poradie" integer NOT NULL,
	"nazov" text NOT NULL,
	"skupina" "skupina_modulu" NOT NULL,
	"zapnuty" boolean DEFAULT true NOT NULL,
	"prirazka" numeric(14, 10) DEFAULT '0.2' NOT NULL,
	"poznamky" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"termin" jsonb DEFAULT '{"rezim":"dohoda","od":null,"do":null,"text":""}'::jsonb NOT NULL,
	"platby" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "modul_kod_vo_verzii_uq" UNIQUE("verzia_id","kod"),
	CONSTRAINT "modul_poznamky_pole" CHECK (jsonb_typeof("modul"."poznamky") = 'array'),
	CONSTRAINT "modul_platby_pole" CHECK (jsonb_typeof("modul"."platby") = 'array'),
	CONSTRAINT "modul_termin_objekt" CHECK (jsonb_typeof("modul"."termin") = 'object')
);
--> statement-breakpoint
CREATE TABLE "polozka" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_id" uuid NOT NULL,
	"sekcia_id" uuid NOT NULL,
	"poradie" integer NOT NULL,
	"predmet" text DEFAULT '' NOT NULL,
	"mj" text DEFAULT '' NOT NULL,
	"vykres" text DEFAULT '' NOT NULL,
	"dodavatel" text DEFAULT '' NOT NULL,
	"poznamka" text DEFAULT '' NOT NULL,
	"interna_poznamka" text DEFAULT '' NOT NULL,
	"mnozstvo" numeric(14, 3),
	"vazba" text,
	"vazba_prerusena" boolean DEFAULT false NOT NULL,
	"nakup_mj" numeric(14, 4),
	"rezim" "rezim_ceny" DEFAULT 'inherit' NOT NULL,
	"vlastna_prirazka" numeric(14, 10),
	"pevna_cena" numeric(14, 4),
	"cennikova_cena" numeric(14, 4),
	"rabat" numeric(14, 10),
	"zapocitana" boolean DEFAULT true NOT NULL,
	"udaje" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"katalog_polozka_id" uuid,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "polozka_rabat" CHECK ("polozka"."rabat" is null or ("polozka"."rabat" >= 0 and "polozka"."rabat" <= 1)),
	CONSTRAINT "polozka_udaje_objekt" CHECK (jsonb_typeof("polozka"."udaje") = 'object')
);
--> statement-breakpoint
CREATE TABLE "sekcia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modul_id" uuid NOT NULL,
	"nazov" text DEFAULT '' NOT NULL,
	"poradie" integer NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "sekcia_id_modul_uq" UNIQUE("id","modul_id")
);
--> statement-breakpoint
CREATE TABLE "verzia_rozpoctu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zakazka_id" uuid NOT NULL,
	"cislo" integer NOT NULL,
	"stav" "stav_verzie" DEFAULT 'rozpracovana' NOT NULL,
	"zdrojova_verzia_id" uuid,
	"sadzba_dph" numeric(5, 4) DEFAULT '0.23' NOT NULL,
	"prenesenie_danovej_povinnosti" boolean DEFAULT false NOT NULL,
	"cislo_ponuky" text,
	"poznamka" text DEFAULT '' NOT NULL,
	"uzamknuta_kedy" timestamp with time zone,
	"uzamkol_id" text,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"vytvoril_id" text,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "verzia_cislo_v_zakazke_uq" UNIQUE("zakazka_id","cislo"),
	CONSTRAINT "verzia_cislo_ponuky_uq" UNIQUE("cislo_ponuky"),
	CONSTRAINT "verzia_cislo_kladne" CHECK ("verzia_rozpoctu"."cislo" > 0),
	CONSTRAINT "verzia_sadzba_dph" CHECK ("verzia_rozpoctu"."sadzba_dph" >= 0 and "verzia_rozpoctu"."sadzba_dph" <= 1),
	CONSTRAINT "verzia_stav_uzamknutie" CHECK (("verzia_rozpoctu"."stav" = 'rozpracovana') = ("verzia_rozpoctu"."uzamknuta_kedy" is null))
);
--> statement-breakpoint
CREATE TABLE "vymera" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verzia_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"nazov" text NOT NULL,
	"mj" text DEFAULT '' NOT NULL,
	"poradie" integer DEFAULT 0 NOT NULL,
	"hodnota" numeric(14, 3),
	"vyraz" text,
	"miestnost_id" uuid,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "vymera_kod_vo_verzii_uq" UNIQUE("verzia_id","kod")
);
--> statement-breakpoint
CREATE TABLE "ai_navrh" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verzia_id" uuid NOT NULL,
	"modul_id" uuid,
	"typ" text NOT NULL,
	"operacie" jsonb NOT NULL,
	"vysvetlenie" text DEFAULT '' NOT NULL,
	"zdroje" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stav" "stav_ai_navrhu" DEFAULT 'caka' NOT NULL,
	"vytvoril_id" text,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	"rozhodol_id" text,
	"rozhodnute" timestamp with time zone,
	CONSTRAINT "ai_navrh_operacie_pole" CHECK (jsonb_typeof("ai_navrh"."operacie") = 'array'),
	CONSTRAINT "ai_navrh_rozhodnutie" CHECK (("ai_navrh"."stav" = 'caka') = ("ai_navrh"."rozhodnute" is null))
);
--> statement-breakpoint
CREATE TABLE "ai_spotreba" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_spotreba_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"pouzivatel_id" text,
	"kedy" timestamp with time zone DEFAULT now() NOT NULL,
	"model" text NOT NULL,
	"tokeny_vstup" integer DEFAULT 0 NOT NULL,
	"tokeny_vystup" integer DEFAULT 0 NOT NULL,
	"tokeny_cache_citanie" integer DEFAULT 0 NOT NULL,
	"tokeny_cache_zapis" integer DEFAULT 0 NOT NULL,
	"naklad_usd" numeric(14, 6) DEFAULT '0' NOT NULL,
	"ucel" text NOT NULL,
	"zakazka_id" uuid,
	"ai_navrh_id" uuid,
	CONSTRAINT "ai_spotreba_nezaporne" CHECK ("ai_spotreba"."tokeny_vstup" >= 0 and "ai_spotreba"."tokeny_vystup" >= 0 and "ai_spotreba"."tokeny_cache_citanie" >= 0 and "ai_spotreba"."tokeny_cache_zapis" >= 0 and "ai_spotreba"."naklad_usd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kedy" timestamp with time zone DEFAULT now() NOT NULL,
	"kto_id" text,
	"zakazka_id" uuid,
	"verzia_id" uuid,
	"entita" text NOT NULL,
	"entita_id" text NOT NULL,
	"pole" text,
	"stara_hodnota" jsonb,
	"nova_hodnota" jsonb,
	"zdroj" "zdroj_zmeny" NOT NULL,
	"operacia" text,
	"davka_id" uuid,
	"ai_navrh_id" uuid
);
--> statement-breakpoint
CREATE TABLE "nastavenia" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"firma_nazov" text DEFAULT '' NOT NULL,
	"firma_ico" text DEFAULT '' NOT NULL,
	"firma_dic" text DEFAULT '' NOT NULL,
	"firma_ic_dph" text DEFAULT '' NOT NULL,
	"firma_adresa" text DEFAULT '' NOT NULL,
	"firma_logo" "bytea",
	"firma_logo_typ" text,
	"predvolena_sadzba_dph" numeric(5, 4) DEFAULT '0.23' NOT NULL,
	"predvolena_prirazka" numeric(14, 10) DEFAULT '0.2' NOT NULL,
	"minimalna_prirazka" numeric(14, 10),
	"ai_zapnute" boolean DEFAULT true NOT NULL,
	"ai_denny_limit_tokenov" bigint DEFAULT 1000000,
	"ai_denny_limit_nakladov_usd" numeric(12, 4) DEFAULT '5',
	"verzia_riadku" integer DEFAULT 1 NOT NULL,
	"zmenene" timestamp with time zone DEFAULT now() NOT NULL,
	"zmenil_id" text,
	CONSTRAINT "nastavenia_jediny_riadok" CHECK ("nastavenia"."id" = 1),
	CONSTRAINT "nastavenia_sadzba_dph" CHECK ("nastavenia"."predvolena_sadzba_dph" >= 0 and "nastavenia"."predvolena_sadzba_dph" <= 1),
	CONSTRAINT "nastavenia_limity" CHECK (("nastavenia"."ai_denny_limit_tokenov" is null or "nastavenia"."ai_denny_limit_tokenov" >= 0) and ("nastavenia"."ai_denny_limit_nakladov_usd" is null or "nastavenia"."ai_denny_limit_nakladov_usd" >= 0)),
	CONSTRAINT "nastavenia_logo" CHECK (("nastavenia"."firma_logo" is null) = ("nastavenia"."firma_logo_typ" is null))
);
--> statement-breakpoint
ALTER TABLE "dvojfaktor" ADD CONSTRAINT "dvojfaktor_pouzivatel_id_pouzivatel_id_fk" FOREIGN KEY ("pouzivatel_id") REFERENCES "public"."pouzivatel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relacia" ADD CONSTRAINT "relacia_pouzivatel_id_pouzivatel_id_fk" FOREIGN KEY ("pouzivatel_id") REFERENCES "public"."pouzivatel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ucet_prihlasenia" ADD CONSTRAINT "ucet_prihlasenia_pouzivatel_id_pouzivatel_id_fk" FOREIGN KEY ("pouzivatel_id") REFERENCES "public"."pouzivatel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vykres" ADD CONSTRAINT "vykres_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vykres" ADD CONSTRAINT "vykres_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vykres" ADD CONSTRAINT "vykres_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_zodpovedny_id_pouzivatel_id_fk" FOREIGN KEY ("zodpovedny_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_archivoval_id_pouzivatel_id_fk" FOREIGN KEY ("archivoval_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD CONSTRAINT "zakazka_klient_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zakazka_klient" ADD CONSTRAINT "zakazka_klient_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dodavatel" ADD CONSTRAINT "dodavatel_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_cena" ADD CONSTRAINT "katalog_cena_katalog_polozka_id_katalog_polozka_id_fk" FOREIGN KEY ("katalog_polozka_id") REFERENCES "public"."katalog_polozka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_cena" ADD CONSTRAINT "katalog_cena_zdroj_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zdroj_zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_cena" ADD CONSTRAINT "katalog_cena_dodavatel_id_dodavatel_id_fk" FOREIGN KEY ("dodavatel_id") REFERENCES "public"."dodavatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_cena" ADD CONSTRAINT "katalog_cena_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_dodavatel_id_dodavatel_id_fk" FOREIGN KEY ("dodavatel_id") REFERENCES "public"."dodavatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "miestnost" ADD CONSTRAINT "miestnost_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modul" ADD CONSTRAINT "modul_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modul" ADD CONSTRAINT "modul_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polozka" ADD CONSTRAINT "polozka_modul_id_modul_id_fk" FOREIGN KEY ("modul_id") REFERENCES "public"."modul"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polozka" ADD CONSTRAINT "polozka_katalog_polozka_id_katalog_polozka_id_fk" FOREIGN KEY ("katalog_polozka_id") REFERENCES "public"."katalog_polozka"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polozka" ADD CONSTRAINT "polozka_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polozka" ADD CONSTRAINT "polozka_sekcia_v_module_fk" FOREIGN KEY ("sekcia_id","modul_id") REFERENCES "public"."sekcia"("id","modul_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sekcia" ADD CONSTRAINT "sekcia_modul_id_modul_id_fk" FOREIGN KEY ("modul_id") REFERENCES "public"."modul"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sekcia" ADD CONSTRAINT "sekcia_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_zdrojova_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("zdrojova_verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_uzamkol_id_pouzivatel_id_fk" FOREIGN KEY ("uzamkol_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vymera" ADD CONSTRAINT "vymera_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vymera" ADD CONSTRAINT "vymera_miestnost_id_miestnost_id_fk" FOREIGN KEY ("miestnost_id") REFERENCES "public"."miestnost"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vymera" ADD CONSTRAINT "vymera_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD CONSTRAINT "ai_navrh_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD CONSTRAINT "ai_navrh_modul_id_modul_id_fk" FOREIGN KEY ("modul_id") REFERENCES "public"."modul"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD CONSTRAINT "ai_navrh_vytvoril_id_pouzivatel_id_fk" FOREIGN KEY ("vytvoril_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD CONSTRAINT "ai_navrh_rozhodol_id_pouzivatel_id_fk" FOREIGN KEY ("rozhodol_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spotreba" ADD CONSTRAINT "ai_spotreba_pouzivatel_id_pouzivatel_id_fk" FOREIGN KEY ("pouzivatel_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spotreba" ADD CONSTRAINT "ai_spotreba_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spotreba" ADD CONSTRAINT "ai_spotreba_ai_navrh_id_ai_navrh_id_fk" FOREIGN KEY ("ai_navrh_id") REFERENCES "public"."ai_navrh"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_kto_id_pouzivatel_id_fk" FOREIGN KEY ("kto_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_ai_navrh_id_ai_navrh_id_fk" FOREIGN KEY ("ai_navrh_id") REFERENCES "public"."ai_navrh"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nastavenia" ADD CONSTRAINT "nastavenia_zmenil_id_pouzivatel_id_fk" FOREIGN KEY ("zmenil_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dvojfaktor_tajomstvo_idx" ON "dvojfaktor" USING btree ("tajomstvo");--> statement-breakpoint
CREATE INDEX "dvojfaktor_pouzivatel_idx" ON "dvojfaktor" USING btree ("pouzivatel_id");--> statement-breakpoint
CREATE INDEX "overenie_identifikator_idx" ON "overenie" USING btree ("identifikator");--> statement-breakpoint
CREATE INDEX "relacia_pouzivatel_idx" ON "relacia" USING btree ("pouzivatel_id");--> statement-breakpoint
CREATE INDEX "relacia_vyprsi_idx" ON "relacia" USING btree ("vyprsi");--> statement-breakpoint
CREATE INDEX "ucet_prihlasenia_pouzivatel_idx" ON "ucet_prihlasenia" USING btree ("pouzivatel_id");--> statement-breakpoint
CREATE INDEX "zakazka_stav_idx" ON "zakazka" USING btree ("stav");--> statement-breakpoint
CREATE INDEX "zakazka_zodpovedny_idx" ON "zakazka" USING btree ("zodpovedny_id");--> statement-breakpoint
CREATE INDEX "zakazka_aktivne_idx" ON "zakazka" USING btree ("zmenene") WHERE "zakazka"."archivovana_kedy" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "dodavatel_nazov_uq" ON "dodavatel" USING btree (lower("nazov"));--> statement-breakpoint
CREATE INDEX "katalog_cena_platnost_idx" ON "katalog_cena" USING btree ("katalog_polozka_id","platnost_od" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "katalog_polozka_kod_uq" ON "katalog_polozka" USING btree ("kod") WHERE "katalog_polozka"."kod" is not null;--> statement-breakpoint
CREATE INDEX "katalog_polozka_modul_idx" ON "katalog_polozka" USING btree ("modul_kod");--> statement-breakpoint
CREATE INDEX "katalog_polozka_dodavatel_idx" ON "katalog_polozka" USING btree ("dodavatel_id");--> statement-breakpoint
CREATE INDEX "modul_poradie_idx" ON "modul" USING btree ("verzia_id","poradie");--> statement-breakpoint
CREATE INDEX "polozka_poradie_idx" ON "polozka" USING btree ("modul_id","poradie");--> statement-breakpoint
CREATE INDEX "polozka_sekcia_idx" ON "polozka" USING btree ("sekcia_id");--> statement-breakpoint
CREATE INDEX "polozka_vazba_idx" ON "polozka" USING btree ("vazba") WHERE "polozka"."vazba" is not null;--> statement-breakpoint
CREATE INDEX "sekcia_poradie_idx" ON "sekcia" USING btree ("modul_id","poradie");--> statement-breakpoint
CREATE INDEX "vymera_poradie_idx" ON "vymera" USING btree ("verzia_id","poradie");--> statement-breakpoint
CREATE INDEX "ai_navrh_verzia_idx" ON "ai_navrh" USING btree ("verzia_id","vytvorene" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_navrh_cakajuce_idx" ON "ai_navrh" USING btree ("verzia_id") WHERE "ai_navrh"."stav" = 'caka';--> statement-breakpoint
CREATE INDEX "ai_spotreba_pouzivatel_idx" ON "ai_spotreba" USING btree ("pouzivatel_id","kedy");--> statement-breakpoint
CREATE INDEX "audit_zakazka_idx" ON "audit_log" USING btree ("zakazka_id","kedy" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_entita_idx" ON "audit_log" USING btree ("entita","entita_id");--> statement-breakpoint
CREATE INDEX "audit_davka_idx" ON "audit_log" USING btree ("davka_id");--> statement-breakpoint
CREATE INDEX "audit_kto_idx" ON "audit_log" USING btree ("kto_id","kedy" DESC NULLS LAST);