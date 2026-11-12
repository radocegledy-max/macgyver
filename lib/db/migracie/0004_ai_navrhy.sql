ALTER TABLE "ai_navrh" ALTER COLUMN "verzia_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD COLUMN "nazov" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_navrh" ADD COLUMN "obsah" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "ai_navrh_vytvoril_idx" ON "ai_navrh" USING btree ("vytvoril_id","vytvorene" DESC NULLS LAST);