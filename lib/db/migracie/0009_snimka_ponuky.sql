CREATE TABLE "logo_ponuky" (
	"id" text PRIMARY KEY NOT NULL,
	"typ" text NOT NULL,
	"data" "bytea" NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logo_ponuky_id" CHECK ("logo_ponuky"."id" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD COLUMN "snimka_ponuky" jsonb;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD COLUMN "snimka_logo_id" text;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_rozpoctu_snimka_logo_id_logo_ponuky_id_fk" FOREIGN KEY ("snimka_logo_id") REFERENCES "public"."logo_ponuky"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_snimka_ponuky" CHECK ("verzia_rozpoctu"."snimka_ponuky" is null or ("verzia_rozpoctu"."uzamknuta_kedy" is not null and jsonb_typeof("verzia_rozpoctu"."snimka_ponuky") = 'object'));--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ADD CONSTRAINT "verzia_snimka_logo" CHECK ("verzia_rozpoctu"."snimka_logo_id" is null or "verzia_rozpoctu"."snimka_ponuky" is not null);--> statement-breakpoint

-- Ručná časť: snímka a logo odoslanej verzie sú rovnako nemenné ako jej číslo ponuky. Funkcia strážcu verzie
-- (migrácia 0001) navyše stráži snimka_ponuky a snimka_logo_id – zapisujú sa v tom istom UPDATE ako uzamknutie
-- (OLD.uzamknuta_kedy je vtedy ešte null), potom už nie.
CREATE OR REPLACE FUNCTION rozpocet_strazit_verziu() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.uzamknuta_kedy IS NOT NULL AND pg_trigger_depth() = 1 THEN
      RAISE EXCEPTION 'Uzamknutú (odoslanú) verziu rozpočtu nemožno zmazať.'
        USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.uzamknuta_kedy IS NOT NULL AND (
       NEW.uzamknuta_kedy IS DISTINCT FROM OLD.uzamknuta_kedy
    OR NEW.zakazka_id IS DISTINCT FROM OLD.zakazka_id
    OR NEW.cislo IS DISTINCT FROM OLD.cislo
    OR NEW.sadzba_dph IS DISTINCT FROM OLD.sadzba_dph
    OR NEW.prenesenie_danovej_povinnosti IS DISTINCT FROM OLD.prenesenie_danovej_povinnosti
    OR NEW.cislo_ponuky IS DISTINCT FROM OLD.cislo_ponuky
    OR NEW.snimka_ponuky IS DISTINCT FROM OLD.snimka_ponuky
    OR NEW.snimka_logo_id IS DISTINCT FROM OLD.snimka_logo_id
  ) THEN
    RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
      USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

-- Logo odoslaných ponúk je podľa obsahu (id = SHA-256) – riadok sa nikdy nemení; zmazať ho nedovolí cudzí kľúč verzie.
CREATE FUNCTION rozpocet_logo_ponuky_nemenne() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Logo odoslanej ponuky sa nedá meniť.'
    USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER logo_ponuky_nemenne BEFORE UPDATE ON logo_ponuky FOR EACH ROW EXECUTE FUNCTION rozpocet_logo_ponuky_nemenne();
--> statement-breakpoint

-- Migrácia iba pridáva: existujúce odoslané verzie ostanú bez snímky (null) a ich PDF a náhľad berú ako doteraz
-- aktuálne údaje firmy, texty a klienta. Nič sa nedopĺňa spätne – nevieme, aké údaje klient vtedy dostal.
COMMENT ON COLUMN verzia_rozpoctu.snimka_ponuky IS 'Hlavička a texty ponuky z času odoslania (firma, zákazka, klient, platnosť, úvod, záver); null = rozpracovaná alebo odoslaná pred zavedením snímok.';
--> statement-breakpoint
COMMENT ON COLUMN verzia_rozpoctu.snimka_logo_id IS 'Logo firmy z času odoslania (logo_ponuky); null = bez loga alebo bez snímky.';
--> statement-breakpoint
COMMENT ON TABLE logo_ponuky IS 'Logá z odoslaných ponúk podľa obsahu (id = SHA-256 dát), nemenné.';
