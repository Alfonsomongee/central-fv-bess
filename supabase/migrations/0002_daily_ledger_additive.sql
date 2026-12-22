-- Additive columns of the daily ledger (ADR 0025, amendment of 2026-12-22).
-- Apply in Supabase SQL Editor or via `supabase db push`. Until it is applied the engine keeps
-- syncing the columns of 0001 and says so in the run summary; the first run after it fills them.

alter table public.daily_ledger
  add column if not exists cycle_basis text check (cycle_basis in ('usable')),
  add column if not exists pv_available_mwh double precision,
  add column if not exists plant_aux_mwh double precision,
  add column if not exists forecast_error_net_eur double precision,
  add column if not exists forecast_origin text check (forecast_origin in ('d_minus_1', 'same_day')),
  add column if not exists forecast_issued_utc timestamptz,
  add column if not exists forecast_first_issued_utc timestamptz,
  add column if not exists forecast_run_kind text check (forecast_run_kind in ('observed', 'today')),
  add column if not exists forecast_run_utc timestamptz;

comment on column public.daily_ledger.bess_equivalent_cycles is
  'Discharged AC energy over the usable energy (SoC window) when cycle_basis = usable; over the nominal energy when cycle_basis is null (rows synced before this migration).';
comment on column public.daily_ledger.pv_observed_mwh is
  'PV energy delivered after curtailment. Compare the forecast with pv_available_mwh, not with this.';
comment on column public.daily_ledger.pv_available_mwh is
  'Available AC energy of the PV plant simulated from observed weather, before curtailment.';
comment on column public.daily_ledger.bess_aux_mwh is
  'Auxiliary load of the plant; kept under its first name. Same figure as plant_aux_mwh.';
comment on column public.daily_ledger.forecast_error_eur is
  'Gross market revenue of the optimum minus the predictive controller.';
comment on column public.daily_ledger.forecast_error_net_eur is
  'The same difference after subtracting the battery cycling each one pays.';
