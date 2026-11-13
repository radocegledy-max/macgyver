ALTER TABLE "nastavenie_modulu" ALTER COLUMN "predvolene_zapnuty" SET DEFAULT false;--> statement-breakpoint

-- Ručná časť (Koncept 3, krok 1 „Čo sa bude v tejto zákazke robiť?“): nová prázdna zákazka začína s ničím vybraným.
-- Nastavenie „Zapnutý v novej zákazke“ sa mení na „Predvybraný v novej zákazke“ a jednorazovo sa vypne všetkým
-- konfigurátorom (admin si ho v Správe môže zapnúť tým, ktoré chce mať predvybrané). Existujúce zákazky, ich moduly
-- ani iné nastavenia sa nemenia; zákazka zo vzoru, z Excelu a zo sprievodcu má konfigurátory podľa obsahu.
UPDATE nastavenie_modulu SET predvolene_zapnuty = false WHERE predvolene_zapnuty;
--> statement-breakpoint
COMMENT ON COLUMN nastavenie_modulu.predvolene_zapnuty IS 'Predvybraný v novej zákazke: nová prázdna zákazka má konfigurátor zapnutý (vybraný v kroku 1); predvolene nie.';
