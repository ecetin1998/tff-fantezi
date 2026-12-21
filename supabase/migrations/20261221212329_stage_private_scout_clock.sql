create schema scout_clock;
revoke all on schema scout_clock from public,anon,authenticated;
create extension http with schema scout_clock;
revoke execute on all functions in schema scout_clock from public,anon,authenticated;
create table scout_clock.attempts(slot timestamptz,attempt int,result text not null,checked_at timestamptz default now(),primary key(slot,attempt));
revoke all on scout_clock.attempts from public,anon,authenticated;
create function scout_clock.tick(probe boolean default false) returns text language plpgsql security invoker set search_path=pg_catalog,scout_clock as $$
declare
 slot_at timestamptz:=date_trunc('hour',now())+interval '17 minutes';
 n int:=case when extract(minute from now())=27 then 2 else 1 end;
 token text; h http_header[]; response http_response; outcome text;
 endpoint constant text:='https://api.github.com/repos/ecetin1998/tff-fantezi/actions/workflows/weekly-model-lifecycle.yml';
begin
 if not pg_try_advisory_xact_lock(7812234567) then return 'busy'; end if;
 if not probe and extract(minute from now()) not in (17,27) then return 'outside_window'; end if;
 if not probe and exists(select 1 from attempts where slot=slot_at and (attempt=n or result='accepted')) then return 'already_checked'; end if;
 if not probe and n=2 and not exists(select 1 from attempts where slot=slot_at and result in ('busy','read_failed','rejected_429','rejected_503')) then return 'no_retry'; end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='scout_github_dispatch';
 h:=array[http_header('User-Agent','FanteziLigRehberi'),http_header('Accept','application/vnd.github+json')];
 if nullif(trim(token),'') is not null then h:=array_append(h,http_header('Authorization','Bearer '||trim(token))); elsif not probe then return 'missing_token'; end if;
 begin
 response:=http(('GET',endpoint||'/runs?per_page=10',h,null,null)::http_request);
 if response.status<>200 or response.content::jsonb->'workflow_runs' is null then outcome:='read_failed';
 elsif exists(select 1 from jsonb_array_elements(response.content::jsonb->'workflow_runs') x where x->>'status'<>'completed') then outcome:='busy';
 else outcome:='ready'; end if;
 exception when others then outcome:='read_failed'; end;
 if probe then return outcome; end if;
 if outcome='ready' then
 begin
 response:=http(('POST',endpoint||'/dispatches',h,'application/json','{"ref":"main"}')::http_request);
 outcome:=case when response.status in (200,201,202,204) then 'accepted' else 'rejected_'||response.status end;
 exception when others then outcome:='dispatch_uncertain'; end;
 end if;
 insert into attempts(slot,attempt,result) values(slot_at,n,outcome);
 return outcome;
end $$;
revoke execute on function scout_clock.tick(boolean) from public,anon,authenticated;
select cron.alter_job(cron.schedule('scout-weekly-dispatch','17,27 * * * *','select scout_clock.tick(false)'),active:=false);
