-- Add generic policy outcomes without hard-coding a binary disposition or action.
-- Existing rows receive an empty array and remain operational. Catalog stewards
-- should author outcomes before treating a policy as v0.2 executable content.

begin;

alter table public.policy_statements
  add column if not exists outcomes jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.policy_statements'::regclass
      and conname = 'policy_statements_outcomes_array'
  ) then
    alter table public.policy_statements
      add constraint policy_statements_outcomes_array
      check (jsonb_typeof(outcomes) = 'array');
  end if;
end
$$;

comment on column public.policy_statements.outcomes is
  'Explicit interpretations for named evaluation states. Each outcome may include optional workflow actions.';

commit;
