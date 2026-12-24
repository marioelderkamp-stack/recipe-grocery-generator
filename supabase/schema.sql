-- The whole database, as the app and the import-recipe function expect to find it. To set up a new Supabase
-- project: run this in its SQL editor, store the write secret (see the end) and then `npm run restore`.

-- ---------- What there is to cook and to buy ----------

create table supermarkets (
  id text primary key,
  name text not null
);

create table ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  diepvries boolean not null default false,       -- not used any more
  recipes_per_unit integer not null default 1,    -- how many recipes one purchase lasts
  aisle_category text check (aisle_category in ('fruit', 'groente', 'brood', 'kruiden', 'noten', 'houdbaar', 'kaas_vlees_vis')),
  veg_group text                                  -- vegetables in the same group can stand in for each other
);

create table ingredient_availability (
  ingredient_id uuid not null references ingredients (id) on delete cascade,
  supermarket_id text not null references supermarkets (id) on delete cascade,
  status text not null check (status in ('bio', 'non_bio_only', 'not_available')),
  primary key (ingredient_id, supermarket_id)
);

-- On the list every week, whatever is being cooked: 1 is there by itself, a higher number is only suggested.
create table recurring_items (
  ingredient_id uuid primary key references ingredients (id) on delete cascade,
  interval_weeks integer not null check (interval_weeks > 0)
);

create table recipes (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  tag text not null check (tag in ('veg', 'vlees', 'vis')),
  instructions text not null default '',
  complexity text not null default 'medium' check (complexity in ('simple', 'medium', 'complex')),            -- not used any more
  histamine_level text not null default 'medium' check (histamine_level in ('low', 'medium', 'high')),        -- not used any more
  cost_tier text not null default 'gemiddeld' check (cost_tier in ('goedkoop', 'gemiddeld', 'duur')),         -- not used any more
  created_at timestamptz not null default now(),
  prep_minutes integer not null,
  suspended boolean not null default false,       -- "gepauzeerd": never picked by the app itself
  course text not null default 'main' check (course in ('main', 'side')),
  side_recommended boolean not null default false
);

create table recipe_ingredients (
  recipe_id text not null references recipes (id) on delete cascade,
  ingredient_id uuid not null references ingredients (id) on delete restrict,
  quantity text not null constraint recipe_ingredients_quantity_format_check
    check (quantity ~ '^[0-9]+(,[0-9]+)?(g|ml|st)$'),   -- per person, see src/lib/quantities.js
  sort_order integer not null default 0,
  flexible boolean not null default false,        -- any vegetable in the same veg_group will do
  primary key (recipe_id, ingredient_id)
);

-- ---------- The weeks ----------

-- Every date below is the day before the one that is meant: the first version of the app went through UTC,
-- where midnight here is still the evening before. src/api/rows.js converts them.

create table plan_days (
  day date primary key,
  recipe_id text references recipes (id) on delete set null,
  persons integer,                                -- empty: the usual number
  side_recipe_id text references recipes (id),
  side_persons integer,
  two_day boolean not null default false,         -- enough for the evening after as well
  veg_override_ingredient_id uuid references ingredients (id) on delete set null
);

create table weeks (
  week_start date primary key,                    -- weeks start on Sunday
  locked boolean not null default false
);

create table grocery_checked (
  week_start date not null,
  ingredient_id uuid not null references ingredients (id) on delete cascade,
  checked boolean not null default true,
  primary key (week_start, ingredient_id)
);

create table grocery_overrides (
  week_start date not null,
  ingredient_id uuid not null references ingredients (id) on delete cascade,
  action text not null check (action in ('include', 'skip')),   -- the app only uses include: added by hand
  primary key (week_start, ingredient_id)
);

-- ---------- Not used any more ----------

create table ingredient_prices (
  ingredient_id uuid not null references ingredients (id) on delete cascade,
  supermarket_id text not null references supermarkets (id) on delete cascade,
  price_cents integer,
  updated_at timestamptz not null default now(),
  primary key (ingredient_id, supermarket_id)
);

create table ingredient_restock (
  ingredient_id uuid primary key references ingredients (id) on delete cascade,
  category text not null check (category in ('wekelijks', 'maandelijks', 'per_paar_maanden', 'zelden')),
  last_bought_week date not null,
  prev_bought_week date,
  avg_interval_weeks numeric
);

-- ---------- Who can do what ----------

-- There is no login. Anyone with the publishable key can read; writing takes the household secret, which the
-- app sends along as a header.
create schema private;
grant usage on schema private to anon, authenticated;

create function private.household_write_allowed() returns boolean
language sql stable security definer set search_path to 'private', 'vault' as $function$
  select current_setting('request.headers', true)::json->>'x-household-secret'
    = (select decrypted_secret from vault.decrypted_secrets where name = 'household_write_secret');
$function$;
revoke execute on function private.household_write_allowed() from public;
grant execute on function private.household_write_allowed() to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
do $$
declare
  name text;
begin
  for name in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', name);
    execute format('create policy "public read" on %I for select using (true)', name);
    execute format('create policy "household insert" on %I for insert with check (private.household_write_allowed())', name);
    execute format('create policy "household update" on %I for update using (private.household_write_allowed()) with check (private.household_write_allowed())', name);
    execute format('create policy "household delete" on %I for delete using (private.household_write_allowed())', name);
  end loop;
end $$;

-- One row per AI import, for the maximum per day. Without a policy only the import-recipe function, which has
-- a key of its own, gets at it.
create table ai_import_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table ai_import_log enable row level security;
grant select, insert, update, delete on ai_import_log to service_role;

-- The secret itself, the same value as VITE_HOUSEHOLD_SECRET. Only run this by hand, never save it here:
-- select vault.create_secret('...', 'household_write_secret');
