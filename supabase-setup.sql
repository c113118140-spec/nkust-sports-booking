-- 校園運動場地預約系統：共用資料庫設定
-- 用法：Supabase 專案 → SQL Editor → 貼上整份 → Run

create table if not exists public.facilities (
  id text primary key,
  name text not null,
  type text not null,
  icon text not null default '🏟️',
  location text not null,
  open_hour int not null check (open_hour >= 0 and open_hour <= 23),
  close_hour int not null check (close_hour >= 1 and close_hour <= 24),
  status text not null default 'open' check (status in ('open','closed')),
  check (open_hour < close_hour)
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities(id),
  date date not null,
  hour int not null check (hour >= 0 and hour <= 23),
  student text not null,
  status text not null default 'active' check (status in ('active','cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);

-- 核心防衝突：同一場地、同一天、同一時段，只能有一筆有效預約。
-- 兩個人同時按下預約時，資料庫只會接受第一筆，第二筆會被擋下。
create unique index if not exists reservations_no_double_booking
  on public.reservations (facility_id, date, hour)
  where status = 'active';

insert into public.facilities (id, name, type, icon, location, open_hour, close_hour, status) values
  ('f1','籃球場 A','籃球','🏀','體育館 1 樓',8,21,'open'),
  ('f2','羽球場 B','羽球','🏸','體育館 2 樓',9,20,'open'),
  ('f3','排球場 C','排球','🏐','戶外運動場西側',8,18,'open')
on conflict (id) do nothing;

-- 示範版權限：未登入（anon）可讀寫，方便課堂展示多人同步。
-- 注意：這代表任何人都能新增/取消預約、改場地。正式上線前應改為登入驗證 + 依使用者限制權限。
alter table public.facilities enable row level security;
alter table public.reservations enable row level security;

drop policy if exists "demo read facilities" on public.facilities;
drop policy if exists "demo write facilities" on public.facilities;
drop policy if exists "demo read reservations" on public.reservations;
drop policy if exists "demo insert reservations" on public.reservations;
drop policy if exists "demo update reservations" on public.reservations;
drop policy if exists "demo delete reservations" on public.reservations;

create policy "demo read facilities" on public.facilities for select using (true);
create policy "demo write facilities" on public.facilities for all using (true) with check (true);
create policy "demo read reservations" on public.reservations for select using (true);
create policy "demo insert reservations" on public.reservations for insert with check (true);
create policy "demo update reservations" on public.reservations for update using (true) with check (true);
create policy "demo delete reservations" on public.reservations for delete using (true);

-- 讓前端 anon 金鑰能透過 Data API 存取（實際可做什麼仍由上面的 RLS 政策決定）
grant select, insert, update, delete on public.facilities to anon, authenticated;
grant select, insert, update, delete on public.reservations to anon, authenticated;
