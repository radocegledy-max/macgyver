CREATE TABLE "cislovanie_zakazok" (
	"rok" integer PRIMARY KEY NOT NULL,
	"posledne" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "zakazka" ADD COLUMN "cislo" text DEFAULT '' NOT NULL;--> statement-breakpoint

-- Ručná časť: čísla existujúcich zákaziek RRRR-NNN podľa dátumu založenia (rok v Europe/Bratislava, poradie v roku
-- podľa času založenia, pri zhode id). Trigger verzie riadku sa pri doplnení vypne, aby sa nezmenila „posledná zmena“
-- zákaziek (zmenene) ani verzia riadku (otvorené formuláre by inak hlásili súbežnú úpravu).
ALTER TABLE "zakazka" DISABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
UPDATE "zakazka" AS z SET "cislo" = c.cislo
FROM (
  SELECT id,
    to_char(vytvorene AT TIME ZONE 'Europe/Bratislava', 'YYYY') || '-' ||
      CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END AS cislo
  FROM (
    SELECT id, vytvorene,
      row_number() OVER (PARTITION BY extract(year FROM vytvorene AT TIME ZONE 'Europe/Bratislava') ORDER BY vytvorene, id) AS n
    FROM "zakazka"
  ) p
) c
WHERE c.id = z.id;
--> statement-breakpoint
ALTER TABLE "zakazka" ENABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
INSERT INTO "cislovanie_zakazok" ("rok", "posledne")
SELECT extract(year FROM vytvorene AT TIME ZONE 'Europe/Bratislava')::integer, count(*)::integer
FROM "zakazka"
GROUP BY 1;
--> statement-breakpoint
CREATE UNIQUE INDEX "zakazka_cislo_uq" ON "zakazka" USING btree ("cislo");--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_cislo" CHECK ("zakazka"."cislo" ~ '^[0-9]{4}-[0-9]{3,}$');
--> statement-breakpoint

-- Číslo novej zákazky: trigger pred vložením (všetky cesty – prázdna, zo vzoru, import, sprievodca, seed). Počítadlo
-- roka sa zvýši INSERT … ON CONFLICT DO UPDATE – riadok roka je zamknutý do konca transakcie, súbežné založenia
-- dostanú rôzne čísla (vrátená transakcia vráti aj počítadlo). Výslovne zadané číslo sa nemení.
CREATE FUNCTION zakazka_pridel_cislo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  r integer;
  n integer;
BEGIN
  IF NEW.cislo IS NULL OR NEW.cislo = '' THEN
    r := extract(year FROM coalesce(NEW.vytvorene, now()) AT TIME ZONE 'Europe/Bratislava')::integer;
    INSERT INTO cislovanie_zakazok AS c (rok, posledne) VALUES (r, 1)
      ON CONFLICT (rok) DO UPDATE SET posledne = c.posledne + 1
      RETURNING c.posledne INTO n;
    NEW.cislo := r::text || '-' || CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER pridel_cislo BEFORE INSERT ON zakazka FOR EACH ROW EXECUTE FUNCTION zakazka_pridel_cislo();
--> statement-breakpoint
COMMENT ON COLUMN zakazka.cislo IS 'Číslo zákazky RRRR-NNN (trigger pridel_cislo); číslo ponuky = cislo/číslo verzie.';
