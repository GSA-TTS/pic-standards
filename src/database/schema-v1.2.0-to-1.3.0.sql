-- Upgrades a version 1.2 database to version 1.3:
--   * add an identifiers column to every table;
--   * add a title column to process_instance;
--   * add project, actor, decision element and message columns to case_event,
--     and clarify the descriptions of some existing case_event columns;
--   * add baseline and target dates to case_event, and describe Tier 1 case
--     events as milestones whose type comes from the milestone taxonomy
--     (src/milestone-taxonomy);
--   * add code, kind and version columns to process_model, order, required and
--     type columns to decision_element, and status, respondent, evidence and
--     history columns to process_decision_payload, and clarify descriptions.
--
-- identifiers lists other identifiers for the same record, each issued by a
-- named system, so a record can be found by any of them, not only by its
-- database id. Each entry is an object:
--   {"system": "<namespace>", "value": "<identifier>", "type": "...", "label": "...",
--    "entity": "...", "assigner": "...", "url": "...", "status": "active", "assigned_at": "..."}
-- system and value are required, and (system, value) is unique within a record.
-- The full shape is src/jsonschema/identifiers.schema.json.
--
-- Plain PostgreSQL 13 or later. Safe to run more than once.

BEGIN;

-- Checks the shape the database can check cheaply. The JSON Schema also checks
-- formats such as url and assigned_at.
CREATE OR REPLACE FUNCTION public.identifiers_are_valid(p_identifiers jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT p_identifiers IS NULL OR p_identifiers = 'null'::jsonb OR (
    jsonb_typeof(p_identifiers) = 'array'
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_identifiers) AS item
      WHERE jsonb_typeof(item) <> 'object'
         OR jsonb_typeof(item -> 'system') IS DISTINCT FROM 'string' OR item ->> 'system' = ''
         OR jsonb_typeof(item -> 'value') IS DISTINCT FROM 'string' OR item ->> 'value' = ''
         OR EXISTS (
           SELECT 1 FROM jsonb_object_keys(item) AS key
           WHERE key NOT IN ('system', 'value', 'type', 'label', 'entity', 'assigner', 'url', 'status', 'assigned_at')
         )
         OR (item ? 'status' AND item ->> 'status' NOT IN ('active', 'superseded', 'retired'))
    )
    AND (
      SELECT count(*) = count(DISTINCT (item ->> 'system', item ->> 'value'))
      FROM jsonb_array_elements(p_identifiers) AS item
    )
  )
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'project', 'process_instance', 'document', 'comment', 'engagement', 'case_event', 'gis_data',
    'gis_data_element', 'decision_element', 'process_model', 'process_decision_payload', 'legal_structure', 'user_role'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS identifiers jsonb DEFAULT ''[]''::jsonb', t);
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', t, t || '_identifiers_valid');
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (public.identifiers_are_valid(identifiers))', t, t || '_identifiers_valid');
    -- Supports lookups such as identifiers @> '[{"system": "...", "value": "..."}]'.
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I USING gin (identifiers jsonb_path_ops)', 'idx_' || t || '_identifiers', t);
    EXECUTE format(
      'COMMENT ON COLUMN public.%I.identifiers IS %L', t,
      'Other identifiers for this record, each issued by a named system: a list of {system, value} objects with optional type, label, entity, assigner, url, status and assigned_at. (system, value) is unique within the record.'
    );
  END LOOP;
END
$$;

-- process_instance had no name of its own; project, process_model and document
-- each have a title. Optional, so existing rows stay valid.
ALTER TABLE public.process_instance ADD COLUMN IF NOT EXISTS title text;
COMMENT ON COLUMN public.process_instance.title IS 'Descriptive name of the process, such as "Big Sky Solar Right-of-Way EA".';

-- case_event: columns that implementations were keeping in case_event.other.
ALTER TABLE public.case_event
  ADD COLUMN IF NOT EXISTS parent_project_id bigint,
  ADD COLUMN IF NOT EXISTS actor text,
  ADD COLUMN IF NOT EXISTS actor_type text,
  ADD COLUMN IF NOT EXISTS related_decision_element_id bigint,
  ADD COLUMN IF NOT EXISTS response_required boolean,
  ADD COLUMN IF NOT EXISTS from_party text,
  ADD COLUMN IF NOT EXISTS to_party text;

ALTER TABLE public.case_event DROP CONSTRAINT IF EXISTS case_event_parent_project_id_fkey;
ALTER TABLE public.case_event
  ADD CONSTRAINT case_event_parent_project_id_fkey FOREIGN KEY (parent_project_id)
  REFERENCES public.project (id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.case_event DROP CONSTRAINT IF EXISTS case_event_related_decision_element_id_fkey;
ALTER TABLE public.case_event
  ADD CONSTRAINT case_event_related_decision_element_id_fkey FOREIGN KEY (related_decision_element_id)
  REFERENCES public.decision_element (id) ON UPDATE CASCADE ON DELETE SET NULL;

COMMENT ON COLUMN public.case_event.parent_project_id IS 'Reference to Project ID of the project this event belongs to. Set it for events about the project as a whole; events about one process also set parent_process_id.';
COMMENT ON COLUMN public.case_event.actor IS 'Who or what performed the action the event records: a person, system or agency, as the source system identifies it. Not the same as assigned_entity, which is who is responsible.';
COMMENT ON COLUMN public.case_event.actor_type IS 'What kind of actor performed it, e.g. person, system, agency, applicant.';
COMMENT ON COLUMN public.case_event.related_decision_element_id IS 'Reference to the Decision Element (process model step) this event completes or tracks. Optional.';
COMMENT ON COLUMN public.case_event.response_required IS 'For an event that is a message or request: true if the recipient is expected to respond. Close it with a reply event whose parent_event_id is this event.';
COMMENT ON COLUMN public.case_event.from_party IS 'For a message or request: the party it is from, e.g. applicant, lead agency, cooperating agency, or an agency name.';
COMMENT ON COLUMN public.case_event.to_party IS 'For a message or request: the party it is addressed to, in the same terms as from_party.';

-- case_event: clearer descriptions for existing columns, from how implementations use them.
COMMENT ON COLUMN public.case_event.datetime IS 'When the event happened, or for an event not yet completed, when it is currently expected to happen. For a milestone, the actual date once completed. Use this, not last_updated, to order events.';
COMMENT ON COLUMN public.case_event.source IS 'Link (URL) to information about the event. To name the system the record came from, use data_source_system.';
COMMENT ON COLUMN public.case_event.status IS 'Event status: planned, in progress, paused, completed, cancelled or not applicable. Milestones (tier 1) use only these values.';
COMMENT ON COLUMN public.case_event.type IS 'Event class. For a milestone (tier 1), a milestone type ID from the milestone taxonomy (e.g. application_complete, eis_noi_published) or an agency type of the form x-<agency>:<code>. Other events use the source system''s or agency''s codes (e.g. scoping_complete, submission, message, task).';
COMMENT ON COLUMN public.case_event.tier IS 'Event hierarchy. Tier 1 events are milestones: significant events used for interagency reporting, schedules and performance measures. Tier 2 events are more detailed process events and tier 3 events are tasks, each usually under a parent event.';
COMMENT ON TABLE public.case_event IS 'Milestones (tier 1) and other events or steps within an environmental review or permit process, tracked in a case management system or other system, such as task management tools or reporting dashboards.';

-- case_event: baseline and target dates, so a milestone can carry its schedule
-- (as the Federal Permitting Dashboard does) as well as its actual date.
ALTER TABLE public.case_event
  ADD COLUMN IF NOT EXISTS baseline_date date,
  ADD COLUMN IF NOT EXISTS target_date date;
COMMENT ON COLUMN public.case_event.baseline_date IS 'For a planned event or milestone: the first target date set for it. Not changed when the schedule changes.';
COMMENT ON COLUMN public.case_event.target_date IS 'For a planned event or milestone: the current target date. Updated when the schedule changes and kept once the event is completed, when datetime holds the actual date.';
COMMENT ON COLUMN public.case_event.parent_event_id IS 'If applicable, the parent ID of the event: the milestone a task belongs to, or the message a reply answers.';

-- process_model: a stable code, what kind of process it models, and its version.
ALTER TABLE public.process_model
  ADD COLUMN IF NOT EXISTS model_code text,
  ADD COLUMN IF NOT EXISTS model_kind text,
  ADD COLUMN IF NOT EXISTS model_version text,
  ADD COLUMN IF NOT EXISTS effective_date date;

COMMENT ON COLUMN public.process_model.model_code IS 'Stable code for the model that does not change between databases, e.g. "sf299" or "ce-screening". Use it, not id, to refer to a model from another system.';
COMMENT ON COLUMN public.process_model.model_kind IS 'What kind of process the model describes and who drives it, e.g. screening, application, agency_review, manual, mirror (a process run in another system).';
COMMENT ON COLUMN public.process_model.model_version IS 'Version of the model, as its publisher numbers it. Not the same as data_record_version, which is the version of this record.';
COMMENT ON COLUMN public.process_model.effective_date IS 'Date this version of the model takes effect.';

-- decision_element: order, whether it must be completed, and what kind of step it is.
ALTER TABLE public.decision_element
  ADD COLUMN IF NOT EXISTS sort_order integer,
  ADD COLUMN IF NOT EXISTS required boolean,
  ADD COLUMN IF NOT EXISTS element_type text;

COMMENT ON COLUMN public.decision_element.sort_order IS 'Position of this element among the elements of its process model (or of its parent element), lowest first.';
COMMENT ON COLUMN public.decision_element.required IS 'Whether this element must be completed before the process can move on. Field-level requirements belong in form_data.';
COMMENT ON COLUMN public.decision_element.element_type IS 'What kind of step the element is, e.g. form, screening, checklist, document, review, system. See category for its legal role.';
COMMENT ON COLUMN public.decision_element.category IS 'The legal role of the element in the process, such as limitation, condition, core criterion, or extraordinary circumstance. See element_type for what kind of step it is.';
COMMENT ON COLUMN public.decision_element.process_model_internal_reference_id IS 'Stable code for this element within its process model: the ID of the matching element in bpmn_model (e.g. a BPMN task ID) or another code that does not change between databases.';
COMMENT ON COLUMN public.decision_element.form_data IS 'JSON Schema of the response this element collects. Forms are rendered from it and responses (process_decision_payload.evaluation_data) validated against it.';
COMMENT ON COLUMN public.decision_element.expected_evaluation_data IS 'Example or template of the evaluation_data a payload for this element is expected to hold.';

-- process_decision_payload: status, who answered and how, evidence, and history.
ALTER TABLE public.process_decision_payload
  ADD COLUMN IF NOT EXISTS status text,
  ADD COLUMN IF NOT EXISTS completed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS respondent text,
  ADD COLUMN IF NOT EXISTS response_basis text,
  ADD COLUMN IF NOT EXISTS related_document_id bigint,
  ADD COLUMN IF NOT EXISTS supersedes_payload_id bigint,
  ADD COLUMN IF NOT EXISTS is_current boolean DEFAULT true;

ALTER TABLE public.process_decision_payload DROP CONSTRAINT IF EXISTS process_decision_payload_related_document_id_fkey;
ALTER TABLE public.process_decision_payload
  ADD CONSTRAINT process_decision_payload_related_document_id_fkey FOREIGN KEY (related_document_id)
  REFERENCES public.document (id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.process_decision_payload DROP CONSTRAINT IF EXISTS process_decision_payload_supersedes_payload_id_fkey;
ALTER TABLE public.process_decision_payload
  ADD CONSTRAINT process_decision_payload_supersedes_payload_id_fkey FOREIGN KEY (supersedes_payload_id)
  REFERENCES public.process_decision_payload (id) ON UPDATE CASCADE ON DELETE SET NULL;

COMMENT ON COLUMN public.process_decision_payload.status IS 'Status of this response. Recommended values: draft, submitted, complete, returned, accepted.';
COMMENT ON COLUMN public.process_decision_payload.completed_at IS 'When the response was completed or submitted.';
COMMENT ON COLUMN public.process_decision_payload.respondent IS 'Who provided the response: a person, system or agency, as the source system identifies it.';
COMMENT ON COLUMN public.process_decision_payload.response_basis IS 'How the response was made, e.g. attestation (a person stated it), system (derived by a system such as a GIS screening), ai_suggested, reviewer.';
COMMENT ON COLUMN public.process_decision_payload.related_document_id IS 'Reference to a Document that is evidence for this response. Optional.';
COMMENT ON COLUMN public.process_decision_payload.supersedes_payload_id IS 'The earlier payload this one replaces, when a response is revised. Keep the earlier payload with is_current = false.';
COMMENT ON COLUMN public.process_decision_payload.is_current IS 'False for a payload that a later payload has replaced.';
COMMENT ON COLUMN public.process_decision_payload.data_description IS 'Plain-text description of the data provided about the project for this element.';
COMMENT ON COLUMN public.process_decision_payload.evaluation_data IS 'The data provided about the project for this element, as a JSON object matching the element''s form_data schema.';
COMMENT ON COLUMN public.process_decision_payload.response IS 'Text response to the element''s question or request, when it is not structured data.';
COMMENT ON COLUMN public.process_decision_payload.result IS 'Result of evaluating the response against the element''s criteria (e.g. pass, fail, needs review). Record a reviewer''s decision as a case_event with related_decision_element_id.';
COMMENT ON COLUMN public.process_decision_payload.result_bool IS 'Result as true or false: true if the response meets the element''s criteria (passes), false if it does not.';
COMMENT ON COLUMN public.process_decision_payload.result_source IS 'Where the result came from: the system, rule or person that evaluated it.';
COMMENT ON COLUMN public.process_decision_payload.parent_payload IS 'Parent payload ID (e.g. if this is a response to a submission, this would be the submission ID). For a revised version of the same response, use supersedes_payload_id.';

COMMIT;
