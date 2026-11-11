CREATE TABLE "ulozena_davka" (
	"id" uuid PRIMARY KEY NOT NULL,
	"verzia_id" uuid NOT NULL,
	"kto_id" text,
	"kedy" timestamp with time zone DEFAULT now() NOT NULL,
	"zdroj" "zdroj_zmeny" NOT NULL,
	"spat_znova" text,
	"navrh_id" text,
	"pocet_operacii" integer NOT NULL,
	"vysledok" jsonb NOT NULL,
	CONSTRAINT "ulozena_davka_spat_znova" CHECK ("ulozena_davka"."spat_znova" is null or "ulozena_davka"."spat_znova" in ('spat', 'znova'))
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "spat_znova" text;--> statement-breakpoint
ALTER TABLE "ulozena_davka" ADD CONSTRAINT "ulozena_davka_verzia_id_verzia_rozpoctu_id_fk" FOREIGN KEY ("verzia_id") REFERENCES "public"."verzia_rozpoctu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ulozena_davka" ADD CONSTRAINT "ulozena_davka_kto_id_pouzivatel_id_fk" FOREIGN KEY ("kto_id") REFERENCES "public"."pouzivatel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ulozena_davka_verzia_idx" ON "ulozena_davka" USING btree ("verzia_id","kedy" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_spat_znova" CHECK ("audit_log"."spat_znova" is null or "audit_log"."spat_znova" in ('spat', 'znova'));