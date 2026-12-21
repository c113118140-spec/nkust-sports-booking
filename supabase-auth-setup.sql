-- 登入版設定：在 Supabase SQL Editor 貼上整份 Run（可重複執行）
-- 規則：未登入只能看場地與時段狀態；登入後才能預約、取消自己的預約；
--       只有 profiles.role = 'admin' 的帳號能管理場地與取消任何人的預約。

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

alter table public.reservations add column if not exists user_id uuid references auth.users(id);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read own profile" on public.profiles for select
  using (id = auth.uid() or public.is_admin());
create policy "insert own profile" on public.profiles for insert
  with check (id = auth.uid() and role = 'student');
create policy "update own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and role = 'student');

-- 場地：所有人可看，只有管理員可改
drop policy if exists "demo read facilities" on public.facilities;
drop policy if exists "demo write facilities" on public.facilities;
drop policy if exists "read facilities" on public.facilities;
drop policy if exists "admin write facilities" on public.facilities;
create policy "read facilities" on public.facilities for select using (true);
create policy "admin write facilities" on public.facilities for all
  using (public.is_admin()) with check (public.is_admin());

-- 預約：所有人可看時段狀態；登入者只能新增自己的、取消自己的；管理員可取消任何人的
drop policy if exists "demo read reservations" on public.reservations;
drop policy if exists "demo insert reservations" on public.reservations;
drop policy if exists "demo update reservations" on public.reservations;
drop policy if exists "demo delete reservations" on public.reservations;
drop policy if exists "read reservations" on public.reservations;
drop policy if exists "insert own reservation" on public.reservations;
drop policy if exists "cancel own or admin" on public.reservations;
drop policy if exists "admin delete reservations" on public.reservations;
create policy "read reservations" on public.reservations for select using (true);
create policy "insert own reservation" on public.reservations for insert
  with check (auth.uid() is not null and user_id = auth.uid());
create policy "cancel own or admin" on public.reservations for update
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "admin delete reservations" on public.reservations for delete
  using (public.is_admin());

grant select, insert, update on public.profiles to authenticated;
grant select on public.facilities to anon, authenticated;
grant insert, update, delete on public.facilities to authenticated;
grant select on public.reservations to anon, authenticated;
grant insert, update, delete on public.reservations to authenticated;
revoke insert, update, delete on public.facilities from anon;
revoke insert, update, delete on public.reservations from anon;

-- 設定管理員：先在網站用你的 Email 註冊，再把下面 Email 改成你的，取消註解執行
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = '你的Email@example.com');
