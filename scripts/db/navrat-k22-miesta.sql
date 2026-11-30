-- Návrat z vydania kola k22 (alebo novšieho) na vydanie spred k22 (napr. 20261129-202411-069432e) – docs/NASADENIE.md
-- „Kolo k22“. Skript uložený od k22 nesie v kroku rýchleho štartu pole start.miesta (k22 A1 – kde boli kusy vecí
-- v pôvodnej zákazke). Staré vydanie má schému krokov strictObject a taký skript neprečíta (skript sa nespustí, Správa
-- ho ukáže na opravu). Tento skript pole odstráni zo skriptov firmy, z krokov prijatých príkazov AI (podklad
-- opakovaného príkazu) a z návrhov zvyklostí; nič iné nemení. Skript potom dá kusy ako pred k22 (podľa návrhu dlaždice
-- alebo na predvolené miesto) – aj keď sa k22 neskôr nasadí znova (veta „v skripte 6, tu 3 … – dal som 3“).
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db/navrat-k22-miesta.sql
--
-- Spustiť pred `scripts/navrat.sh <vydanie>` (alebo hneď po ňom). Opakované spustenie nič nezmení.
begin;

update agent_skript s
set kroky = (
  select jsonb_agg(case when e.k->'start' ? 'miesta' then jsonb_set(e.k, '{start}', (e.k->'start') - 'miesta') else e.k end order by e.i)
  from jsonb_array_elements(s.kroky) with ordinality as e(k, i)
)
where exists (select 1 from jsonb_array_elements(s.kroky) as x(k) where x.k->'start' ? 'miesta');

update agent_uloha u
set obsah = jsonb_set(u.obsah, '{kroky}', (
  select jsonb_agg(case when e.k->'start' ? 'miesta' then jsonb_set(e.k, '{start}', (e.k->'start') - 'miesta') else e.k end order by e.i)
  from jsonb_array_elements(u.obsah->'kroky') with ordinality as e(k, i)
))
where jsonb_typeof(u.obsah->'kroky') = 'array'
  and exists (select 1 from jsonb_array_elements(u.obsah->'kroky') as x(k) where x.k->'start' ? 'miesta');

update agent_navrh n
set obsah = jsonb_set(n.obsah, '{kroky}', (
  select jsonb_agg(case when e.k->'start' ? 'miesta' then jsonb_set(e.k, '{start}', (e.k->'start') - 'miesta') else e.k end order by e.i)
  from jsonb_array_elements(n.obsah->'kroky') with ordinality as e(k, i)
))
where jsonb_typeof(n.obsah->'kroky') = 'array'
  and exists (select 1 from jsonb_array_elements(n.obsah->'kroky') as x(k) where x.k->'start' ? 'miesta');

commit;
