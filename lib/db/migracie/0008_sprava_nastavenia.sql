ALTER TABLE "dodavatel" ADD COLUMN "predvoleny_rabat" numeric(14, 10);--> statement-breakpoint
ALTER TABLE "nastavenia" ADD COLUMN "stara_cena_mesiacov" integer;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "popis" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "minimalna_prirazka" numeric(14, 10);--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "predvolene_poznamky" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "predvoleny_termin" jsonb DEFAULT '{"rezim":"dohoda","od":null,"do":null,"text":""}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD COLUMN "predvolene_platby" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "dodavatel" ADD CONSTRAINT "dodavatel_predvoleny_rabat" CHECK ("dodavatel"."predvoleny_rabat" is null or ("dodavatel"."predvoleny_rabat" >= 0 and "dodavatel"."predvoleny_rabat" <= 1));--> statement-breakpoint
ALTER TABLE "nastavenia" ADD CONSTRAINT "nastavenia_stara_cena" CHECK ("nastavenia"."stara_cena_mesiacov" is null or "nastavenia"."stara_cena_mesiacov" between 1 and 120);--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_minimalna_prirazka" CHECK ("nastavenie_modulu"."minimalna_prirazka" is null or ("nastavenie_modulu"."minimalna_prirazka" >= 0 and "nastavenie_modulu"."minimalna_prirazka" <= 100));--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_popis" CHECK (char_length("nastavenie_modulu"."popis") <= 160);--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_poznamky_pole" CHECK (jsonb_typeof("nastavenie_modulu"."predvolene_poznamky") = 'array');--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_termin_objekt" CHECK (jsonb_typeof("nastavenie_modulu"."predvoleny_termin") = 'object');--> statement-breakpoint
ALTER TABLE "nastavenie_modulu" ADD CONSTRAINT "nastavenie_modulu_platby_pole" CHECK (jsonb_typeof("nastavenie_modulu"."predvolene_platby") = 'array');--> statement-breakpoint

-- Ručná poznámka: migrácia iba pridáva stĺpce. Existujúce riadky dostanú predvolené hodnoty – konfigurátory bez popisu,
-- minimálnej prirážky a predvolených textov, dodávatelia bez rabatu, upozornenie na starú cenu vypnuté. Predvolené
-- poznámky, termín a splátky konfigurátorov zo vzorovej zákazky doplní db:napln-spravu (iba nezmenené polia).
COMMENT ON COLUMN nastavenie_modulu.minimalna_prirazka IS 'Minimálna prirážka konfigurátora (podiel); null = spoločná z nastavenia.minimalna_prirazka.';
