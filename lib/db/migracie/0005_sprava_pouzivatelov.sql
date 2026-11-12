ALTER TABLE "pouzivatel" ADD COLUMN "posledne_prihlasenie" timestamp with time zone;--> statement-breakpoint

-- Ručná časť (drizzle-kit triggery negeneruje): aplikácia musí mať vždy aspoň jedného aktívneho admina.
-- Aplikácia to kontroluje sama (zrozumiteľná hláška); trigger je poistka pre súbežné zmeny (dvaja admini si naraz
-- vezmú rolu alebo sa navzájom deaktivujú). Zámok transakcie zoradí súbežné zmeny admina za sebou a druhá už vidí
-- zapísanú prvú (READ COMMITTED: každý príkaz funkcie má nový snímok). Chyba má SQLSTATE RZ002.
-- Mazanie používateľov aplikácia nepoužíva (admin deaktivuje); testy mažú svojich používateľov priamo, preto iba UPDATE.
CREATE FUNCTION pouzivatel_strazit_admina() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.rola = 'admin' AND NOT OLD.deaktivovany AND (NEW.rola <> 'admin' OR NEW.deaktivovany) THEN
    PERFORM pg_advisory_xact_lock(724310002);
    IF NOT EXISTS (SELECT 1 FROM pouzivatel p WHERE p.id <> NEW.id AND p.rola = 'admin' AND NOT p.deaktivovany) THEN
      RAISE EXCEPTION 'Aplikácia musí mať aspoň jedného aktívneho admina.'
        USING ERRCODE = 'RZ002', TABLE = TG_TABLE_NAME;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER strazit_admina BEFORE UPDATE OF rola, deaktivovany ON pouzivatel FOR EACH ROW EXECUTE FUNCTION pouzivatel_strazit_admina();
--> statement-breakpoint
COMMENT ON COLUMN pouzivatel.posledne_prihlasenie IS 'Vznik poslednej relácie (prihlásenie); null = neznámy (pred migráciou 0005).';
