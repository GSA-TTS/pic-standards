-- Add shared screening services: a service that several data layers use, such
-- as one that answers many yes/no questions in a single call (section 3.1.1 of
-- nepa_gis_catalog_standard.md).
--
-- A layer points to a service from a screening endpoint's service_id, with the
-- response_key that selects its answer. Those fields, and the auth and
-- auth_details of endpoints, live inside data_layers.screening_endpoints and
-- data_layers.access_endpoints, whose shape is defined by
-- data-layer.schema.json, so they need no column changes.
--
-- auth_details describes how to authenticate. It must never hold a key, token
-- or password.
--
-- Plain PostgreSQL. Safe to run more than once.

begin;

create table if not exists public.screening_services (
  service_id text primary key,
  name text not null,
  description text,
  url text not null,
  auth text not null default 'public'
    check (auth in ('public', 'api_key', 'oauth2', 'vpn', 'other')),
  auth_details jsonb
    check (auth_details is null or jsonb_typeof(auth_details) = 'object'),
  request_schema_ref text,
  response_schema_ref text,
  answer_values jsonb
    check (answer_values is null or jsonb_typeof(answer_values) = 'object'),
  distance_m numeric check (distance_m is null or distance_m > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.screening_services is
  'Screening services shared by several data layers. A layer names one in a screening endpoint''s service_id.';
comment on column public.screening_services.auth_details is
  'How a client presents its credential and how to get one. Describes authentication; never contains a secret.';
comment on column public.screening_services.answer_values is
  'The values the service returns for a question, grouped as yes, no and not_computed. A not_computed value is not a no.';
comment on column public.screening_services.distance_m is
  'The search distance the service uses, in meters, if fixed. It governs in place of a policy''s buffer_distance_m.';

commit;
