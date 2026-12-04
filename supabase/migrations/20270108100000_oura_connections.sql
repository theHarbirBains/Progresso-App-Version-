-- Oura Ring (Phase 4 of the Health & Wearables brief -- docs/proposals/health-oura/README.md).
--
-- Oura's webhooks name the person by Oura's own user id, so their Oura connection keeps it: a
-- webhook then finds whose data changed. One Oura account reaches one person at a time (the API
-- moves it to whoever connected it last).
--
-- And deleting a source's health data (Disconnect, "Delete my health data") now also forgets the
-- connection's Oura account and drops its tokens, here in the database too -- the API revokes them
-- at Oura first, while it still has them; this makes sure nothing usable is left either way.

alter table public.health_connections
  add column provider_user_id text
    check (provider_user_id is null or char_length(provider_user_id) between 1 and 200);

create unique index health_connections_provider_user_id_key
  on public.health_connections (provider, provider_user_id)
  where provider_user_id is not null;

create or replace function public.delete_health_data(p_user uuid, p_provider text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_rows integer;
begin
  delete from public.health_daily_metrics
  where user_id = p_user and (p_provider is null or source = p_provider);
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  delete from public.health_sleep_sessions
  where user_id = p_user and (p_provider is null or source = p_provider);
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  delete from public.health_sync_runs
  where user_id = p_user and (p_provider is null or provider = p_provider);
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  if p_provider is null then
    delete from public.health_metric_preferences where user_id = p_user;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end if;

  delete from public.health_provider_tokens t
  using public.health_connections c
  where t.connection_id = c.id
    and c.user_id = p_user
    and (p_provider is null or c.provider = p_provider);

  update public.health_connections
  set status = 'disconnected', devices = '{}', granted = '{}', last_synced_at = null,
      last_error = null, provider_user_id = null
  where user_id = p_user and (p_provider is null or provider = p_provider);

  return v_count;
end;
$$;
