-- Daily cumulative EMS & energy ledger for Vega del Guadiana (ADR 0025).
-- Apply in Supabase SQL Editor or via `supabase db push`.

create table if not exists public.daily_ledger (
  date_local date primary key,
  day_kind text not null check (day_kind in ('observed', 'today')),
  pv_forecast_mwh double precision,
  pv_observed_mwh double precision not null,
  poi_export_mwh double precision not null,
  bess_charged_mwh double precision not null,
  bess_discharged_mwh double precision not null,
  bess_equivalent_cycles double precision not null,
  bess_aux_mwh double precision not null,
  bess_temp_cell_max_c double precision not null,
  price_min_eur_per_mwh double precision not null,
  price_mean_eur_per_mwh double precision not null,
  price_max_eur_per_mwh double precision not null,
  pv_only_revenue_eur double precision not null,
  revenue_rules_eur double precision not null,
  revenue_mpc_eur double precision,
  revenue_perfect_eur double precision not null,
  cycle_cost_eur double precision not null,
  forecast_error_eur double precision,
  registry_hash text not null,
  engine_version text not null,
  weather_source text not null,
  updated_utc timestamptz not null default now()
);

comment on table public.daily_ledger is
  'Daily cumulative ledger for fictional plant Vega del Guadiana over real OMIE + Open-Meteo data (ADR 0025).';

alter table public.daily_ledger enable row level security;

drop policy if exists "daily_ledger_public_read" on public.daily_ledger;
create policy "daily_ledger_public_read"
  on public.daily_ledger
  for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on table public.daily_ledger to anon, authenticated;
grant all on table public.daily_ledger to service_role;
