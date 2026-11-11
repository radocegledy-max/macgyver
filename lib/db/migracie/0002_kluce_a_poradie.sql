ALTER TABLE "polozka" ALTER COLUMN "poradie" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "sekcia" ALTER COLUMN "poradie" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "vymera" ALTER COLUMN "poradie" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "polozka" ADD COLUMN "kluc" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "sekcia" ADD COLUMN "kluc" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "polozka_kluc_v_module_uq" ON "polozka" USING btree ("modul_id","kluc");--> statement-breakpoint
CREATE UNIQUE INDEX "sekcia_kluc_v_module_uq" ON "sekcia" USING btree ("modul_id","kluc");