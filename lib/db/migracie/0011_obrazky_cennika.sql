CREATE TABLE "obrazok_cennika" (
	"id" text PRIMARY KEY NOT NULL,
	"typ" text NOT NULL,
	"data" "bytea" NOT NULL,
	"sirka" integer NOT NULL,
	"vyska" integer NOT NULL,
	"velkost" integer NOT NULL,
	"vytvorene" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "obrazok_cennika_id" CHECK ("obrazok_cennika"."id" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "obrazok_cennika_typ" CHECK ("obrazok_cennika"."typ" in ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "obrazok_cennika_rozmer" CHECK ("obrazok_cennika"."sirka" between 1 and 4000 and "obrazok_cennika"."vyska" between 1 and 4000),
	CONSTRAINT "obrazok_cennika_velkost" CHECK ("obrazok_cennika"."velkost" = octet_length("obrazok_cennika"."data") and "obrazok_cennika"."velkost" <= 1048576)
);
--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD COLUMN "obrazok_id" text;--> statement-breakpoint
ALTER TABLE "katalog_polozka" ADD CONSTRAINT "katalog_polozka_obrazok_id_obrazok_cennika_id_fk" FOREIGN KEY ("obrazok_id") REFERENCES "public"."obrazok_cennika"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "katalog_polozka_obrazok_idx" ON "katalog_polozka" USING btree ("obrazok_id") WHERE "katalog_polozka"."obrazok_id" is not null;--> statement-breakpoint

-- Ručná časť: obrázok je podľa obsahu (id = SHA-256 dát) – riadok sa nikdy nemení. Zmazať ho nedovolí cudzí kľúč
-- položky cenníka (restrict); nepoužité obrázky maže iba upratovanie (`db:uprac`, lib/db/upratovanie.ts).
CREATE FUNCTION rozpocet_obrazok_cennika_nemenny() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Obrázok cenníka sa nedá meniť (je uložený podľa obsahu).'
    USING ERRCODE = 'RZ001', TABLE = TG_TABLE_NAME;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER obrazok_cennika_nemenny BEFORE UPDATE ON obrazok_cennika FOR EACH ROW EXECUTE FUNCTION rozpocet_obrazok_cennika_nemenny();
--> statement-breakpoint

-- JPEG, PNG aj WebP sú už skomprimované: TOAST ich neskúša komprimovať znova (iba uloží mimo riadku).
ALTER TABLE obrazok_cennika ALTER COLUMN data SET STORAGE EXTERNAL;
--> statement-breakpoint

-- Migrácia iba pridáva: existujúce položky cenníka ostanú bez obrázka (null).
COMMENT ON TABLE obrazok_cennika IS 'Obrázky položiek cenníka podľa obsahu (id = SHA-256 dát), nemenné; nepoužité maže db:uprac.';
--> statement-breakpoint
COMMENT ON COLUMN katalog_polozka.obrazok_id IS 'Obrázok položky cenníka (obrazok_cennika); null = bez obrázka. Kópia položky zdieľa ten istý obrázok.';
