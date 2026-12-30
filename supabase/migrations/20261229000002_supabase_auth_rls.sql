-- Supabase only: account sync, Row Level Security and the reports bucket.
-- The backend connects with the database owner and is not limited by these policies.
-- Browser clients that use the anon key can read public data and can never write.
alter table public.users add constraint fk_users_auth foreign key (id) references auth.users (id) on delete cascade;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, full_name, role_id)
  values (new.id, new.email, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''), 1)
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Role of the signed-in user. Security definer avoids recursion in the policy on users.
create function public.current_role_name() returns text
language sql stable security definer set search_path = '' as $$
  select r.name from public.users u join public.roles r on r.id = u.role_id where u.id = (select auth.uid()) and u.is_active
$$;
revoke execute on function public.current_role_name() from public, anon;
grant execute on function public.current_role_name() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['roles','users','data_sources','geographic_regions','hotspots','environmental_data','vegetation_data','ai_models','model_metrics','fire_predictions','prediction_logs','reports','system_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['roles','data_sources','geographic_regions','hotspots','environmental_data','vegetation_data','ai_models','model_metrics','fire_predictions'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "Public read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- password_hash is never exposed through the Supabase API.
grant select (id, email, full_name, role_id, is_active, created_at) on public.users to authenticated;
create policy "Read own account or all as admin" on public.users for select to authenticated
  using (id = (select auth.uid()) or (select public.current_role_name()) = 'admin');

grant select on public.reports to authenticated;
create policy "Analysts read reports" on public.reports for select to authenticated
  using ((select public.current_role_name()) in ('analyst', 'admin'));

grant select on public.prediction_logs to authenticated;
create policy "Analysts read prediction logs" on public.prediction_logs for select to authenticated
  using ((select public.current_role_name()) in ('analyst', 'admin'));

grant select on public.system_logs to authenticated;
create policy "Admins read system logs" on public.system_logs for select to authenticated
  using ((select public.current_role_name()) = 'admin');

-- Private bucket. Only the backend uploads and downloads, with the service role key.
insert into storage.buckets (id, name, public) values ('reports', 'reports', false) on conflict (id) do nothing;

-- After the first sign-up, promote your own account in the SQL editor:
--   update public.users set role_id = 3 where email = 'you@example.org';
