create table tff_official.price_checks(
 run_key text primary key, checked_at timestamptz default now(), gw int, base_run uuid, changes jsonb, scanned int);
revoke all on tff_official.price_checks from public,anon,authenticated;
create function public.flr_sync_prices_v1(batch jsonb, run_key_in text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare gw0 int; base uuid; delta jsonb; pending boolean; prev timestamptz;
begin
 perform pg_advisory_xact_lock(32107811);
 select s.gameweek,s.id,s.generated_at into strict gw0,base,prev from public.scout_model_runs s
 join public.scout_gameweeks g using(gameweek)
 where s.is_current and s.status='ready' and g.locked_at is null and g.deadline_at>now() for update of g,s;
 if exists(select 1 from public.scout_model_runs where gameweek=gw0 and status='building' and generated_at>now()-interval '45 minutes') then raise exception 'Model busy'; end if;
 if exists(select 1 from tff_official.price_checks where run_key=run_key_in) then raise exception 'Duplicate scan'; end if;
 create temporary table incoming_prices on commit drop as
 select * from jsonb_to_recordset(batch) as i(team_id int,label text,pos text,price numeric);
 if exists(select from pg_temp.incoming_prices where price is null or price not between 1 and 30 or price*2<>trunc(price*2))
 or (select count(distinct team_id) from pg_temp.incoming_prices)<>18
 or exists(with a as (select team_id,label,pos,count(*) n,min(price) lo,max(price) hi from pg_temp.incoming_prices group by 1,2,3),
 b as (select team_id,label,pos,count(*) n,min(price) lo,max(price) hi from tff_official.roster group by 1,2,3)
 select from a full join b using(team_id,label,pos) where a.n is distinct from b.n or (a.n>1 and (a.lo<>a.hi or a.lo<>b.lo or a.hi<>b.hi)))
 then raise exception 'Incomplete or ambiguous TFF roster'; end if;
 if exists(select from tff_official.roster r full join public.scout_players p on p.id=r.player_id
 left join public.scout_player_prices h on h.player_id=p.id and h.gameweek=gw0
 where (r.active or p.active) and (r.active is distinct from p.active or r.team_id<>p.team_id or r.pos<>p.position or p.price is distinct from r.price or h.price is distinct from p.price))
 then raise exception 'FLR active roster mismatch'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',player_id,'team',team_id,'name',label,'old',r.price,'new',i.price)),'[]') into delta
 from tff_official.roster r join pg_temp.incoming_prices i using(team_id,label,pos) where r.active and i.price<>r.price;
 if jsonb_array_length(delta)>0 then
 update public.scout_players p set price=d.new,updated_at=now() from jsonb_to_recordset(delta) d(id int,new numeric) where p.id=d.id and p.active;
 update tff_official.roster r set price=d.new,snapshot_date=(now() at time zone 'Europe/Istanbul')::date from jsonb_to_recordset(delta) d(id int,new numeric) where r.player_id=d.id and r.active;
 update public.scout_player_prices h set price=d.new,recorded_at=now() from jsonb_to_recordset(delta) d(id int,new numeric) where h.player_id=d.id and h.gameweek=gw0;
 update public.scout_squad_recommendations s set budget=(select sum(p.price) from public.scout_squad_members m join public.scout_players p on p.id=m.player_id where m.recommendation_id=s.id) where s.run_id=base and (select count(*) from public.scout_squad_members m where m.recommendation_id=s.id)=15;
 end if;
 insert into tff_official.price_checks(run_key,gw,base_run,changes,scanned) values(run_key_in,gw0,base,delta,jsonb_array_length(batch));
 select exists(select from tff_official.price_checks where gw=gw0 and checked_at>=prev and jsonb_array_length(changes)>0) into pending;
 return jsonb_build_object('week',gw0,'changes',delta,'pending',pending,'base',base);
end $$;
revoke all on function public.flr_sync_prices_v1(jsonb,text) from public,anon,authenticated;
grant execute on function public.flr_sync_prices_v1(jsonb,text) to service_role;