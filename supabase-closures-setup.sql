-- 指定日期暫停：在 Supabase SQL Editor 貼上整份 Run（可重複執行）
create table if not exists public.closures (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities(id) on delete cascade,
  date date not null,
  hour int check (hour is null or (hour >= 0 and hour <= 23)),
  created_at timestamptz not null default now()
);
create unique index if not exists closures_unique_slot
  on public.closures (facility_id, date, coalesce(hour, -1));
alter table public.closures enable row level security;
drop policy if exists "read closures" on public.closures;
drop policy if exists "admin write closures" on public.closures;
create policy "read closures" on public.closures for select using (true);
create policy "admin write closures" on public.closures for all
  using (public.is_admin()) with check (public.is_admin());
grant select on public.closures to anon, authenticated;
grant insert, update, delete on public.closures to authenticated;
revoke insert, update, delete on public.closures from anon;
