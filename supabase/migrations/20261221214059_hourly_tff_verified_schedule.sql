create function scout_clock.tff_rows(w int) returns table(mid bigint,h int,a int,ko timestamptz)
language plpgsql set search_path=pg_catalog,scout_clock as $$
declare page http_response;
begin
 if w not between 17 and 34 then raise exception 'invalid week'; end if;
 perform http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS','5000');
 perform http_set_curlopt('CURLOPT_TIMEOUT_MS','12000');
 page:=http_get('https://www.tff.org/Default.aspx?pageId=198&hafta='||w);
 if page.status<>200 then raise exception 'TFF HTTP %',page.status; end if;
 if position('class=haftaNoActive><a href=Default.aspx?pageId=198&hafta='||w||'#mac' in page.content)=0 then raise exception 'unexpected TFF week'; end if;
 return query with clubs(t,id) as (values (3596,1),(4123,2),(39,3),(132,4),(3678,5),(3592,6),(3600,7),(3199,8),(3590,9),(3688,10),(3606,11),(3631,12),(3665,13),(51,14),(3597,15),(3610,16),(3604,17),(3672,18)),
 rows as (select split_part(s,'</tr>',1) x from unnest(string_to_array(page.content,'class="haftaninMaclariTr"')) with ordinality v(s,i) where i>1)
 select substring(x from 'macId=([0-9]+)')::bigint,c.id,d.id,
 (to_date(substring(x from '_lblTarih">([0-9]{2}[.][0-9]{2}[.]2027)<'),'DD.MM.YYYY')+substring(x from '_lblSaat">([0-9]{2}:[0-9]{2})<')::time) at time zone 'Europe/Istanbul'
 from rows join clubs c on c.t=substring(x from 'kulupID=([0-9]+)')::int join clubs d on d.t=substring(x from 'haftaninMaclariDeplasman">[^&]+&kulupID=([0-9]+)')::int;
end $$;
create table scout_clock.fixture_log(checked_at timestamptz default clock_timestamp(),week int,result text);
create function scout_clock.refresh_tff(w int) returns text language plpgsql set search_path=pg_catalog,scout_clock,public as $$
declare n int; changed int; data jsonb;
begin
 if w not between 17 and 34 or now()>'2027-06-30'::date then return 'outside season'; end if;
 if exists(select from scout_gameweeks where gameweek=w and (locked_at is not null or deadline_at<=now())) then return 'locked'; end if;
 select jsonb_agg(t) into data from scout_clock.tff_rows(w) t;
 if data is null or jsonb_array_length(data)<>9 then return 'incomplete'; end if;
 create temp table tff_incoming on commit drop as select * from jsonb_to_recordset(data) r(mid bigint,h int,a int,ko timestamptz);
 if (select count(distinct mid) from pg_temp.tff_incoming)<>9 or (select count(*) from (select h from pg_temp.tff_incoming union select a from pg_temp.tff_incoming) x)<>18 or exists(select from pg_temp.tff_incoming where ko is null or ko<=now()+interval '1 hour' or ko>='2027-07-01') then raise exception 'unconfirmed or invalid times'; end if;
 perform pg_advisory_xact_lock(260017);
 if exists(select from scout_gameweeks where gameweek=w and (locked_at is not null or deadline_at<=now())) then raise exception 'week locked'; end if;
 select count(*) into n from scout_match_history where gameweek=w and season='2026-27';
 if n=0 and not exists(select from fixtures where gameweek=w) then
 insert into scout_match_history(season,gameweek,match_id,home_team_id,away_team_id,home_team_name,away_team_name,kickoff_at,match_status,fantasy_closure,source_updated_at)
 select '2026-27',w,i.mid,i.h,i.a,b.name,c.name,i.ko,'Planlandı','AÇIK',now() from pg_temp.tff_incoming i join scout_teams b on b.id=i.h join scout_teams c on c.id=i.a;
 insert into fixtures(gameweek,home_team_id,away_team_id,match_date,is_finished) select w,h,a,ko at time zone 'UTC',false from pg_temp.tff_incoming;
 end if;
 if (select count(*) from scout_match_history m join pg_temp.tff_incoming i on m.home_team_id=i.h and m.away_team_id=i.a where m.gameweek=w and m.season='2026-27' and m.fantasy_closure='AÇIK' and m.home_goals is null and m.away_goals is null and m.kickoff_at>now())<>9 or (select count(*) from fixtures f join pg_temp.tff_incoming i on f.home_team_id=i.h and f.away_team_id=i.a where f.gameweek=w and not f.is_finished)<>9 then raise exception 'pair mismatch'; end if;
 update scout_match_history m set kickoff_at=i.ko,source_updated_at=now() from pg_temp.tff_incoming i where m.gameweek=w and m.season='2026-27' and m.home_team_id=i.h and m.away_team_id=i.a and m.kickoff_at is distinct from i.ko;
 get diagnostics changed=row_count;
 update fixtures f set match_date=i.ko at time zone 'UTC' from pg_temp.tff_incoming i where f.gameweek=w and f.home_team_id=i.h and f.away_team_id=i.a and f.match_date is distinct from (i.ko at time zone 'UTC');
 update scout_match_predictions p set kickoff_at=i.ko from pg_temp.tff_incoming i, scout_model_runs r where p.run_id=r.id and r.gameweek=w and p.gameweek=w and p.home_team_id=i.h and p.away_team_id=i.a and p.kickoff_at is distinct from i.ko and (r.is_current or r.id in(select run_id from scout_forecast_publications where forecast_gameweek=w));
 drop table pg_temp.tff_incoming;
 return case when n=0 then 'inserted 9' else 'updated '||changed end;
end $$;
create function scout_clock.check_tff() returns void language plpgsql set search_path=pg_catalog,scout_clock as $$
declare gw int; w int; result text;
begin
 select gameweek into strict gw from public.scout_model_runs where is_current;
 for w in greatest(gw,17)..least(gw+3,34) loop
 begin result:=scout_clock.refresh_tff(w);
 exception when others then result:=left(sqlerrm,160); end;
 insert into fixture_log(week,result) values(w,result);
 end loop;
end $$;
revoke all on scout_clock.fixture_log from public,anon,authenticated;
revoke execute on all functions in schema scout_clock from public,anon,authenticated;
select cron.schedule('scout-tff-hourly','10 * * * *','select scout_clock.check_tff()');
