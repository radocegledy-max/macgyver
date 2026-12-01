-- Kolo k25 (docs/KOLO-K25.md R1): nastavenie firmy „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“ – iba
-- predvolený režim formulára ceny a importu v Správe, cenník ostáva bez DPH. Jeden stĺpec s predvolenou hodnotou false
-- (dnešné správanie); staršie vydanie ho nečíta, návrat na k24 je bez obnovy databázy.
ALTER TABLE "nastavenia" ADD COLUMN "zadanie_cien_s_dph" boolean DEFAULT false NOT NULL;