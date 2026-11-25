-- Kolo k10: platiteľ DPH a vlastné číslovanie každej firmy (docs/ODCHYLKY.md, Kolo k10 – firmy).
-- Existujúce dáta: všetky firmy sú platitelia DPH; predvolená firma má prázdnu predponu (jej rad RRRR-NNN pokračuje
-- bez zmeny), ostatné firmy (v ostrej DB nie sú) dostanú návrh predpony z názvu. Žiadne číslo zákazky ani ponuky sa
-- nemení: počítadlo dostane predponu '' (dnešné riadky), rezervácie čísel sa naplnia z existujúcich zákaziek
-- a odoslaným verziám, ktoré číslo ponuky nemajú uložené (odvodzovalo sa z čísla zákazky), sa doplní to isté číslo,
-- aké dnes ukazujú – zmena firmy zákazky ho potom už nezmení. Verzie riadkov sa nemenia (triggery sa pri doplnení
-- vypnú). Staré stĺpce sa nemažú.
ALTER TABLE "firma" ADD COLUMN "platitel_dph" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "firma" ADD COLUMN "predpona_cisla" text DEFAULT '' NOT NULL;
--> statement-breakpoint
-- počítadlo po radoch predpony: dnešné riadky sú rad bez predpony
ALTER TABLE "cislovanie_zakazok" ADD COLUMN "predpona" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "cislovanie_zakazok" DROP CONSTRAINT "cislovanie_zakazok_pkey";
--> statement-breakpoint
ALTER TABLE "cislovanie_zakazok" ADD CONSTRAINT "cislovanie_zakazok_predpona_rok_pk" PRIMARY KEY("predpona","rok");
--> statement-breakpoint
ALTER TABLE "cislovanie_zakazok" ADD CONSTRAINT "cislovanie_predpona" CHECK ("cislovanie_zakazok"."predpona" ~ '^[A-Z0-9]{0,6}$');
--> statement-breakpoint
CREATE TABLE "zakazka_cislo_firmy" (
	"zakazka_id" uuid NOT NULL,
	"firma_id" uuid NOT NULL,
	"cislo" text NOT NULL,
	CONSTRAINT "zakazka_cislo_firmy_zakazka_id_firma_id_pk" PRIMARY KEY("zakazka_id","firma_id")
);
--> statement-breakpoint
ALTER TABLE "zakazka_cislo_firmy" ADD CONSTRAINT "zakazka_cislo_firmy_zakazka_id_zakazka_id_fk" FOREIGN KEY ("zakazka_id") REFERENCES "public"."zakazka"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "zakazka_cislo_firmy" ADD CONSTRAINT "zakazka_cislo_firmy_firma_id_firma_id_fk" FOREIGN KEY ("firma_id") REFERENCES "public"."firma"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "zakazka_cislo_firmy_cislo_uq" ON "zakazka_cislo_firmy" USING btree ("cislo");
--> statement-breakpoint
CREATE INDEX "zakazka_cislo_firmy_firma_idx" ON "zakazka_cislo_firmy" USING btree ("firma_id");
--> statement-breakpoint

-- Ručná časť: návrh predpony pre firmy okrem predvolenej (rovnaké pravidlo ako `navrhPredpony` v lib/firmy/cislovanie.ts:
-- začiatočné písmená prvých dvoch slov názvu bez diakritiky, bez názvu „F“, pri obsadenej číslica 2, 3 …). Trigger
-- verzie riadku sa vypne, aby sa nezmenila verzia ani „posledná zmena“ firmy.
ALTER TABLE "firma" DISABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
DO $$
DECLARE
  f record;
  slova text[];
  zaklad text;
  kandidat text;
  i integer;
BEGIN
  FOR f IN SELECT id, nazov FROM firma WHERE NOT predvolena ORDER BY poradie, vytvorene, id LOOP
    slova := array_remove(
      regexp_split_to_array(
        upper(trim(regexp_replace(regexp_replace(normalize(f.nazov, NFD), '[̀-ͯ]', '', 'g'), '[^A-Za-z0-9]+', ' ', 'g'))),
        ' '
      ),
      ''
    );
    zaklad := coalesce(left(slova[1], 1), '') || coalesce(left(slova[2], 1), '');
    IF zaklad = '' THEN
      zaklad := 'F';
    END IF;
    kandidat := zaklad;
    i := 2;
    WHILE EXISTS (SELECT 1 FROM firma WHERE predpona_cisla = kandidat) LOOP
      kandidat := zaklad || i::text;
      i := i + 1;
    END LOOP;
    UPDATE firma SET predpona_cisla = kandidat WHERE id = f.id;
  END LOOP;
END;
$$;
--> statement-breakpoint
ALTER TABLE "firma" ENABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
-- záznam v Histórii zmien: predpona z migrácie (systém)
INSERT INTO audit_log (entita, entita_id, pole, stara_hodnota, nova_hodnota, zdroj, operacia)
SELECT 'firma', f.id::text, 'predponaCisla', to_jsonb(''::text), to_jsonb(f.predpona_cisla), 'system', 'firma.migracia'
FROM firma f WHERE f.predpona_cisla <> '';
--> statement-breakpoint
CREATE UNIQUE INDEX "firma_predpona_cisla_uq" ON "firma" USING btree ("predpona_cisla");
--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_predpona_cisla" CHECK ("firma"."predpona_cisla" ~ '^[A-Z0-9]{0,6}$');
--> statement-breakpoint

-- Číslo zákazky s predponou: PREDPONA-RRRR-NNN alebo RRRR-NNN (firma bez predpony).
ALTER TABLE "zakazka" DROP CONSTRAINT "zakazka_cislo";
--> statement-breakpoint
ALTER TABLE "zakazka" ADD CONSTRAINT "zakazka_cislo" CHECK ("zakazka"."cislo" ~ '^([A-Z0-9]{1,6}-)?[0-9]{4}-[0-9]{3,}$');
--> statement-breakpoint
-- rezervácie: každá zákazka má svoje číslo pri svojej firme
INSERT INTO zakazka_cislo_firmy (zakazka_id, firma_id, cislo) SELECT id, firma_id, cislo FROM zakazka;
--> statement-breakpoint

-- Odoslané verzie bez uloženého čísla ponuky (odoslané pred migráciou 0007) dostanú číslo, ktoré dnes ukazujú
-- („<číslo zákazky>/<verzia>“) – po zmene firmy zákazky sa nesmie zmeniť. Strážca uzamknutia a verzia riadku sa pri
-- doplnení vypnú (odoslaná verzia sa inak meniť nedá).
ALTER TABLE "verzia_rozpoctu" DISABLE TRIGGER "strazit_uzamknutie";
--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" DISABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
UPDATE verzia_rozpoctu AS v SET cislo_ponuky = z.cislo || '/' || v.cislo
FROM zakazka z
WHERE z.id = v.zakazka_id AND v.uzamknuta_kedy IS NOT NULL AND v.cislo_ponuky IS NULL;
--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ENABLE TRIGGER "zvys_verziu_riadku";
--> statement-breakpoint
ALTER TABLE "verzia_rozpoctu" ENABLE TRIGGER "strazit_uzamknutie";
--> statement-breakpoint

-- Pridelenie čísla (všetky cesty – prázdna, zo vzoru, import, sprievodca, seed; súbežné založenia dostanú rôzne čísla –
-- riadok počítadla je zamknutý do konca transakcie):
-- - pri vložení bez čísla z radu predpony firmy zákazky a roka založenia;
-- - pri zmene firmy rezervované číslo novej firmy (zákazka ho s ňou už mala), inak nové z jej radu (rok založenia
--   zákazky) a jeho rezervácia. Výslovne zadané číslo pri vložení sa nemení.
CREATE OR REPLACE FUNCTION zakazka_pridel_cislo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  r integer;
  n integer;
  p text;
  rezervovane text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.firma_id IS NOT DISTINCT FROM OLD.firma_id THEN
      RETURN NEW;
    END IF;
    SELECT c.cislo INTO rezervovane FROM zakazka_cislo_firmy c WHERE c.zakazka_id = NEW.id AND c.firma_id = NEW.firma_id;
    IF rezervovane IS NOT NULL THEN
      NEW.cislo := rezervovane;
      RETURN NEW;
    END IF;
    NEW.cislo := '';
  END IF;
  IF NEW.cislo IS NULL OR NEW.cislo = '' THEN
    SELECT f.predpona_cisla INTO p FROM firma f WHERE f.id = NEW.firma_id;
    p := coalesce(p, '');
    r := extract(year FROM coalesce(NEW.vytvorene, now()) AT TIME ZONE 'Europe/Bratislava')::integer;
    INSERT INTO cislovanie_zakazok AS c (predpona, rok, posledne) VALUES (p, r, 1)
      ON CONFLICT (predpona, rok) DO UPDATE SET posledne = c.posledne + 1
      RETURNING c.posledne INTO n;
    NEW.cislo := CASE WHEN p = '' THEN '' ELSE p || '-' END || r::text || '-' || CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    INSERT INTO zakazka_cislo_firmy (zakazka_id, firma_id, cislo) VALUES (NEW.id, NEW.firma_id, NEW.cislo);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER pridel_cislo ON zakazka;
--> statement-breakpoint
CREATE TRIGGER pridel_cislo BEFORE INSERT OR UPDATE OF firma_id ON zakazka FOR EACH ROW EXECUTE FUNCTION zakazka_pridel_cislo();
--> statement-breakpoint
-- rezervácia čísla novej zákazky (po vložení – cudzí kľúč na zákazku)
CREATE FUNCTION zakazka_rezervuj_cislo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO zakazka_cislo_firmy (zakazka_id, firma_id, cislo) VALUES (NEW.id, NEW.firma_id, NEW.cislo);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER rezervuj_cislo AFTER INSERT ON zakazka FOR EACH ROW EXECUTE FUNCTION zakazka_rezervuj_cislo();
--> statement-breakpoint
COMMENT ON COLUMN zakazka.cislo IS 'Číslo zákazky PREDPONA-RRRR-NNN alebo RRRR-NNN (trigger pridel_cislo, rad predpony firmy); číslo ponuky = cislo/číslo verzie.';
--> statement-breakpoint
COMMENT ON TABLE zakazka_cislo_firmy IS 'Číslo zákazky pri každej firme, ktorú mala – návrat k firme vráti to isté číslo (trigger pridel_cislo).';
--> statement-breakpoint
COMMENT ON COLUMN firma.platitel_dph IS 'false = ponuky firmy sú bez DPH (sadzba 0, „Dodávateľ nie je platiteľ DPH.“); odoslaná verzia má údaj v snímke.';
