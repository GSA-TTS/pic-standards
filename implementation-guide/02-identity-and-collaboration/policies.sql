-- Example 2: row-level rules for the agency system's API role.
--
-- The agency's API server verifies each caller (a person's sign-in token, or a
-- linked system's token plus a grant) and then runs every query as the role
-- nepa_api with app.person_id set to the person it is acting for:
--
--   SET LOCAL ROLE nepa_api;
--   SELECT set_config('app.person_id', '<person>', true);
--
-- These rules then decide which rows that person can see, and what they may
-- change on them. The agency's own exchange service, which performs hand-offs
-- and creates processes, runs as the table owner rather than as nepa_api.
-- Run after extension.sql. This is an example, not part of the standard.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nepa_api') THEN
    CREATE ROLE nepa_api NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public, exchange TO nepa_api;
GRANT SELECT ON exchange.member, exchange.grant, exchange.project_link TO nepa_api;
GRANT SELECT, INSERT, UPDATE ON public.project, public.process_instance, public.process_decision_payload,
  public.case_event, public.document, public.gis_data TO nepa_api;
GRANT SELECT ON public.process_model, public.decision_element, public.legal_structure TO nepa_api;
GRANT INSERT ON exchange.field_history, exchange.outbox TO nepa_api;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public, exchange TO nepa_api;

CREATE OR REPLACE FUNCTION exchange.current_person()
RETURNS text
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.person_id', true), '') $$;

CREATE OR REPLACE FUNCTION exchange.is_reviewer()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM exchange.member
    WHERE person_id = exchange.current_person() AND active AND role IN ('reviewer', 'administrator')
  )
$$;

-- Can the current person work on this agency process? Reviewers can work on
-- every process. An applicant can work only on processes linked to a live grant
-- they hold, and only while their membership is active.
CREATE OR REPLACE FUNCTION exchange.can_access_process(p_process bigint)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT exchange.is_reviewer() OR EXISTS (
    SELECT 1
    FROM exchange.project_link l
    JOIN exchange.grant g ON g.id = l.grant_id AND g.revoked_at IS NULL
    JOIN exchange.member m ON m.person_id = g.person_id AND m.active
    WHERE l.target_process_id = p_process
      AND g.person_id = exchange.current_person()
  )
$$;

-- The same rule for a project.
CREATE OR REPLACE FUNCTION exchange.can_access_project(p_project bigint)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT exchange.is_reviewer() OR EXISTS (
    SELECT 1
    FROM exchange.project_link l
    JOIN exchange.grant g ON g.id = l.grant_id AND g.revoked_at IS NULL
    JOIN exchange.member m ON m.person_id = g.person_id AND m.active
    WHERE l.target_project_id = p_project
      AND g.person_id = exchange.current_person()
  )
$$;

-- Row rules for every case table the API role can use.

ALTER TABLE public.project ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS project_access ON public.project;
CREATE POLICY project_access ON public.project
  TO nepa_api
  USING (exchange.can_access_project(id))
  WITH CHECK (exchange.can_access_project(id));

ALTER TABLE public.process_instance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS process_access ON public.process_instance;
CREATE POLICY process_access ON public.process_instance
  TO nepa_api
  USING (exchange.can_access_process(id))
  WITH CHECK (exchange.can_access_process(id));

ALTER TABLE public.process_decision_payload ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payload_access ON public.process_decision_payload;
CREATE POLICY payload_access ON public.process_decision_payload
  TO nepa_api
  USING (exchange.can_access_process(process))
  WITH CHECK (exchange.can_access_process(process));

-- Events marked public can be read by anyone the API serves.
ALTER TABLE public.case_event ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS case_event_access ON public.case_event;
CREATE POLICY case_event_access ON public.case_event
  TO nepa_api
  USING (public_access OR exchange.can_access_process(parent_process_id))
  WITH CHECK (exchange.can_access_process(parent_process_id));

-- Documents follow their process; private documents are never public.
ALTER TABLE public.document ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_access ON public.document;
CREATE POLICY document_access ON public.document
  TO nepa_api
  USING (exchange.can_access_process(parent_process_id))
  WITH CHECK (exchange.can_access_process(parent_process_id));

-- Locations follow their project or process.
ALTER TABLE public.gis_data ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gis_data_access ON public.gis_data;
CREATE POLICY gis_data_access ON public.gis_data
  TO nepa_api
  USING (exchange.can_access_project(parent_project_id) OR exchange.can_access_process(parent_process_id))
  WITH CHECK (exchange.can_access_project(parent_project_id) OR exchange.can_access_process(parent_process_id));

-- Row access says which records a person may touch. The triggers below say
-- what an applicant may change on them: decisions are the agency's.

-- Reviews: an applicant may write answers, and clear an earlier review when
-- changing them, but never record a review, on insert or update.
CREATE OR REPLACE FUNCTION exchange.protect_review()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user = 'nepa_api' AND NOT exchange.is_reviewer()
     AND NOT (NEW.result IS NULL AND NEW.result_bool IS NULL AND NEW.result_notes IS NULL)
     AND (TG_OP = 'INSERT'
          OR NEW.result IS DISTINCT FROM OLD.result
          OR NEW.result_bool IS DISTINCT FROM OLD.result_bool
          OR NEW.result_notes IS DISTINCT FROM OLD.result_notes)
  THEN
    RAISE EXCEPTION 'Only a reviewer can record a review.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS exchange_protect_review ON public.process_decision_payload;
CREATE TRIGGER exchange_protect_review
  BEFORE INSERT OR UPDATE ON public.process_decision_payload
  FOR EACH ROW EXECUTE FUNCTION exchange.protect_review();

-- Workflow: an applicant may only submit, moving a draft or returned process to
-- submitted (status underway), and may change nothing else on it. Creating
-- processes, and every other stage change, is for the agency.
CREATE OR REPLACE FUNCTION exchange.protect_process()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user <> 'nepa_api' OR exchange.is_reviewer() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'Only the agency can create a process.' USING ERRCODE = '42501';
  END IF;
  IF NOT (OLD.stage IN ('draft', 'returned') AND NEW.stage = 'submitted'
          AND NEW.status IN ('underway')
          AND to_jsonb(NEW) - '{stage,status,data_record_version,last_updated}'::text[]
              = to_jsonb(OLD) - '{stage,status,data_record_version,last_updated}'::text[])
  THEN
    RAISE EXCEPTION 'An applicant can only submit a draft or returned process.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS exchange_protect_process ON public.process_instance;
CREATE TRIGGER exchange_protect_process
  BEFORE INSERT OR UPDATE ON public.process_instance
  FOR EACH ROW EXECUTE FUNCTION exchange.protect_process();

-- Events: decisions and agency milestones are the agency's to record. The
-- milestone types come from src/milestone-taxonomy; section_reviewed is the
-- example's own tier 2 code.
CREATE OR REPLACE FUNCTION exchange.protect_events()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user = 'nepa_api' AND NOT exchange.is_reviewer()
     AND NEW.type IN ('application_received', 'section_reviewed', 'information_requested', 'authorization_decision')
  THEN
    RAISE EXCEPTION 'Only the agency can record a % event.', NEW.type USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS exchange_protect_events ON public.case_event;
CREATE TRIGGER exchange_protect_events
  BEFORE INSERT OR UPDATE ON public.case_event
  FOR EACH ROW EXECUTE FUNCTION exchange.protect_events();

COMMIT;
