create extension if not exists "pgcrypto";

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  reset_token text,
  reset_expires timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists charge_settings (
  user_id uuid primary key references users(id) on delete cascade,
  rates jsonb not null
);

create table if not exists positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('long','short')),
  product text not null check (product in ('delivery','intraday')),
  qty integer not null check (qty > 0),
  entry_price_paise bigint not null check (entry_price_paise >= 0),
  entry_date date not null,
  stop_loss_paise bigint,
  target_paise bigint,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists fills (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references positions(id) on delete cascade,
  qty integer not null check (qty > 0),
  price_paise bigint not null check (price_paise >= 0),
  fill_date date not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_positions_user on positions(user_id, entry_date desc);
create index if not exists idx_fills_position on fills(position_id);

-- Personal monthly P&L allocation plan
create table if not exists allocation_config (
  user_id uuid primary key references users(id) on delete cascade,
  config jsonb not null
);

create table if not exists monthly_pnl (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  month date not null,            -- first day of the month
  net_pnl_paise bigint not null,  -- signed
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

create index if not exists idx_monthly_user on monthly_pnl(user_id, month);
