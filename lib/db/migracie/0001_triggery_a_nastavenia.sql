-- Ručná migrácia (drizzle-kit triggery negeneruje).
-- 1. verzia_riadku a zmenene sa menia pri každej zmene riadku (súbežná úprava).
-- 2. Uzamknutá (odoslaná) verzia rozpočtu je nemenná – ona aj jej moduly, sekcie, položky, výmery a miestnosti.
-- 3. Jediný riadok nastavení.
-- Chyba uzamknutia má SQLSTATE RZ001 (dátová vrstva ju preloží na hlášku pre používateľa).

CREATE FUNCTION rozpocet_zvys_verziu_riadku() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.verzia_riadku := OLD.verzia_riadku + 1;
  IF NEW.zmenene IS NOT DISTINCT FROM OLD.zmenene THEN
    NEW.zmenene := now();
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON zakazka FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON zakazka_klient FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON vykres FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON dodavatel FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON katalog_polozka FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON verzia_rozpoctu FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON miestnost FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON vymera FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON modul FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON sekcia FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON polozka FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON nastavenia FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
--> statement-breakpoint

-- Je verzia uzamknutá? Neexistujúca verzia (napr. počas kaskádového mazania zákazky) nie je.
CREATE FUNCTION rozpocet_verzia_je_uzamknuta(p_verzia uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT v.uzamknuta_kedy IS NOT NULL FROM verzia_rozpoctu v WHERE v.id = p_verzia), false)
$$;
--> statement-breakpoint
CREATE FUNCTION rozpocet_verzia_modulu(p_modul uuid) RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT m.verzia_id FROM modul m WHERE m.id = p_modul
$$;
--> statement-breakpoint

-- Tabuľky so stĺpcom verzia_id: modul, vymera, miestnost.
CREATE FUNCTION rozpocet_strazit_uzamknutie_priamo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF rozpocet_verzia_je_uzamknuta(OLD.verzia_id) THEN
      RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
        USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF rozpocet_verzia_je_uzamknuta(NEW.verzia_id) THEN
      RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
        USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
--> statement-breakpoint

-- Tabuľky so stĺpcom modul_id: sekcia, polozka.
CREATE FUNCTION rozpocet_strazit_uzamknutie_cez_modul() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF rozpocet_verzia_je_uzamknuta(rozpocet_verzia_modulu(OLD.modul_id)) THEN
      RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
        USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF rozpocet_verzia_je_uzamknuta(rozpocet_verzia_modulu(NEW.modul_id)) THEN
      RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
        USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE INSERT OR UPDATE OR DELETE ON modul FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_uzamknutie_priamo();
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE INSERT OR UPDATE OR DELETE ON vymera FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_uzamknutie_priamo();
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE INSERT OR UPDATE OR DELETE ON miestnost FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_uzamknutie_priamo();
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE INSERT OR UPDATE OR DELETE ON sekcia FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_uzamknutie_cez_modul();
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE INSERT OR UPDATE OR DELETE ON polozka FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_uzamknutie_cez_modul();
--> statement-breakpoint

-- Samotná verzia: po uzamknutí sa smie meniť iba stav (odoslaná → schválená / zamietnutá),
-- interná poznámka a stĺpce „kto/kedy zmenil“. Uzamknutú verziu nemožno priamo zmazať
-- (zmazanie celej zákazky kaskádou áno).
CREATE FUNCTION rozpocet_strazit_verziu() RETURNS trigger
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
  ) THEN
    RAISE EXCEPTION 'Verzia rozpočtu je uzamknutá (odoslaná) a nedá sa meniť.'
      USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER strazit_uzamknutie BEFORE UPDATE OR DELETE ON verzia_rozpoctu FOR EACH ROW EXECUTE FUNCTION rozpocet_strazit_verziu();
--> statement-breakpoint

COMMENT ON TABLE zakazka_klient IS 'Osobné údaje klienta. Nikdy sa neposielajú AI a nepatria do logov.';
--> statement-breakpoint
COMMENT ON COLUMN polozka.mnozstvo IS 'null = bez množstva (nie 0)';
--> statement-breakpoint
COMMENT ON COLUMN polozka.nakup_mj IS 'null = bez ceny (nie 0)';
--> statement-breakpoint
COMMENT ON COLUMN verzia_rozpoctu.uzamknuta_kedy IS 'Vyplnené = verzia je odoslaná a nemenná (triggery strazit_uzamknutie).';
--> statement-breakpoint

INSERT INTO nastavenia (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
