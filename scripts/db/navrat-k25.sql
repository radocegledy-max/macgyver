-- Návrat z vydania kola k25 (alebo novšieho) na vydanie spred k25 (k24, napr. 20261201-150836-00d21e4) – docs/NASADENIE.md
-- „Kolo k25“. Doplnenie k25 (db:napln-spravu) uloží do 01 Stavba – práca, 02 Stavba – materiál a 03 Zdravotechnika
-- novú revíziu definície s poliami k25 (číslo pri práci s rozsahom a návrhmi, raster SDK, riadok v jednotke spotreby,
-- cena z cenníka ako nákup, potrebný výkon na m³, pásma objemu a výkonu). Staré vydanie má schému definície strictObject
-- a takú revíziu neprečíta (overené fázou C k25 – Správa „Uložená podoba konfigurátora sa nedá načítať.“, nová
-- zákazka by v 01 – 03 dostala namiesto dlaždíc starý tabuľkový konfigurátor). 09 po doplnení staré vydanie prečíta.
--
-- Skript vráti ukazovateľ aktívnej revízie (nastavenie_modulu.definicia_id) každého konfigurátora, ktorého aktívna
-- revízia má polia k25, na najnovšiu revíziu bez nich (podoba spred doplnenia) a zapíše to do Histórie zmien (zdroj
-- systém). Revízie ani zákazky nemení a nič nemaže:
-- - zákazka, ktorej konfigurátor je už na revízii k25 (založená alebo prvý raz upravená v k25), ostane na nej – staré
--   vydanie ju ukáže ako tabuľku položiek (riadky, súčty, PDF a XLSX sú tie isté, úpravy v tabuľke sa uložia); po
--   opätovnom nasadení k25 má znova dlaždice;
-- - voľby zákazky (modul.volby, aj W na m³) ostávajú – staré vydanie ich pri tabuľkovom konfigurátore nečíta;
-- - konfigurátor, ktorý revíziu bez polí k25 nemá (nová inštalácia: doplnenie upravilo nepoužitú revíziu 1 na mieste),
--   skript nezmení a vypíše POZOR – tam pomôže iba obnova databázy zo zálohy pred nasadením.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db/navrat-k25.sql
--
-- Spustiť pred `scripts/navrat.sh <vydanie>` (alebo hneď po ňom). Opakované spustenie nič nezmení.
--
-- Pri opätovnom nasadení k25 sa doplnenie samo nezopakuje (obsah k25 je v stope revízií – berie ho ako zmazaný
-- správcom). Revíziu k25 vráti späť jeden príkaz (aktívna = najnovšia revízia konfigurátorov, ktorých najnovšia revízia
-- má polia k25 a nie je aktívna):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "update nastavenie_modulu n set definicia_id = d.id from (select distinct
--   on (modul_kod) modul_kod, id from konfigurator_definicia order by modul_kod, revizia desc) d where d.modul_kod =
--   n.modul_kod and n.definicia_id is distinct from d.id and n.modul_kod in ('stavba-praca', 'stavba-material',
--   'zdravotechnika')"
begin;

-- revízie s poliami k25 (kľúče min / max / navrhy / riadokV / cennikAkoNakup / vykonNaM3, základ raster, násobok
-- cisloPrace, pásma objemu a výkonu) – staré vydanie ich neprečíta
create temporary table k25_revizie on commit drop as
select d.id, d.modul_kod, d.revizia
from konfigurator_definicia d
where jsonb_path_exists(
  d.dokument,
  'strict $.** ? (exists(@.min) || exists(@.max) || exists(@.navrhy) || exists(@.riadokV) || exists(@.cennikAkoNakup) || exists(@.vykonNaM3) || @.druh == "raster" || @.druh == "cisloPrace" || @.velicina == "objem" || @.velicina == "vykon")'
);

-- aktívna revízia s poliami k25 → najnovšia revízia toho konfigurátora bez nich
create temporary table k25_navrat on commit drop as
select n.modul_kod, n.definicia_id as stara, s.id as nova
from nastavenie_modulu n
join k25_revizie k on k.id = n.definicia_id
left join lateral (
  select d.id
  from konfigurator_definicia d
  where d.modul_kod = n.modul_kod and d.id not in (select id from k25_revizie)
  order by d.revizia desc
  limit 1
) s on true;

insert into audit_log (entita, entita_id, pole, stara_hodnota, nova_hodnota, zdroj, operacia)
select 'nastavenie_modulu', modul_kod, 'definiciaId', to_jsonb(stara::text), to_jsonb(nova::text), 'system', 'sprava.navrat'
from k25_navrat
where nova is not null;

update nastavenie_modulu n
set definicia_id = v.nova
from k25_navrat v
where n.modul_kod = v.modul_kod and v.nova is not null;

do $$
declare
  r record;
  pocet integer;
begin
  for r in select modul_kod, (select revizia from konfigurator_definicia where id = nova) as revizia from k25_navrat where nova is not null order by modul_kod loop
    raise notice 'navrat-k25: % – aktívna podoba späť na revíziu %', r.modul_kod, r.revizia;
  end loop;
  for r in select modul_kod from k25_navrat where nova is null order by modul_kod loop
    raise notice 'navrat-k25: POZOR % – revízia bez polí k25 nie je (nová inštalácia), treba obnoviť databázu zo zálohy', r.modul_kod;
  end loop;
  select count(*) into pocet from modul m join k25_revizie k on k.id = m.definicia_id;
  if pocet > 0 then
    raise notice 'navrat-k25: % konfigurátorov v zákazkách ostáva na podobe k25 – staré vydanie ich ukáže ako tabuľku položiek', pocet;
  end if;
  if not exists (select 1 from k25_navrat) then
    raise notice 'navrat-k25: nič netreba vracať';
  end if;
end $$;

commit;
