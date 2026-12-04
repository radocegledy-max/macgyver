-- Harmonogram prác a dodávok v nadväznostiach (krok 5 zákazky + číselník profesií a šablóna nadväzností v Správe).
-- Oba stĺpce sú voliteľné jsonb: null na zákazke = harmonogram sa automaticky navrhne z rozpočtu;
-- null na nastaveniach = použije sa vstavaný číselník profesií a šablóna nadväzností.
ALTER TABLE "zakazka" ADD COLUMN IF NOT EXISTS "harmonogram" jsonb;
ALTER TABLE "nastavenia" ADD COLUMN IF NOT EXISTS "harmonogram_sablona" jsonb;
