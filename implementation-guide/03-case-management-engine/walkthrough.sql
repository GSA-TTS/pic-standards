-- Example 3 walkthrough: two cases driven through the engine, step by step.
--
--   Case A: a culvert replacement is categorically excluded, after the
--           coordinator sends one step back for more explanation.
--   Case B: a road widening reaches the official, who rejects the categorical
--           exclusion. The initiation case reopens, and the analyst chooses an
--           environmental assessment instead.
--
-- Run in an empty database after schema-v1.3.0.sql,
-- extension.sql and model.sql. Times are fixed so the result can be compared with
-- case-excluded.json and case-rejected.json. Every engine call is one transition.

BEGIN;

INSERT INTO engine.person_role (person_id, role_key) VALUES
  ('ana', 'analyst'),
  ('wren', 'specialist'), ('cruz', 'specialist'), ('hale', 'specialist'),
  ('kim', 'coordinator'),
  ('morgan', 'approver');

-- Fixed ID ranges make the output easy to read.
SELECT setval(pg_get_serial_sequence('public.project', 'id'), 3100);
SELECT setval(pg_get_serial_sequence('public.process_instance', 'id'), 3200);
SELECT setval(pg_get_serial_sequence('public.process_decision_payload', 'id'), 3300);
SELECT setval(pg_get_serial_sequence('public.case_event', 'id'), 3400);

INSERT INTO public.project (created_at, title, description, sector, lead_agency, location_text, current_status)
VALUES
  ('2026-04-01T15:00:00Z', 'Juniper Wash culvert replacement',
   'Replace a failed culvert where the Juniper Wash road crosses the wash, within the existing road prism.',
   'transportation', 'Example Land Agency', 'Juniper Wash road, mile 4.2', 'underway'),
  ('2026-04-01T15:00:00Z', 'Mesa Rim road widening',
   'Widen 2.5 miles of the Mesa Rim road from one lane to two, with new cut slopes.',
   'transportation', 'Example Land Agency', 'Mesa Rim road, miles 1 to 3.5', 'underway');

--------------------------------------------------------------------------
-- Case A: project 3101
--------------------------------------------------------------------------

SELECT engine.start_case(301, 3101, 'ana', '2026-04-01T15:01:00Z');                -- process 3201

SELECT engine.submit(engine.pending_task(3201, 3011), 'ana', '{
  "summary": "Remove the failed 36-inch culvert and install a 48-inch culvert in the same location.",
  "location_text": "Juniper Wash road, mile 4.2",
  "purpose": "The failed culvert floods the road in storms and blocks access to the grazing allotment."
}', '2026-04-01T15:20:00Z');

-- The answer matches the route gate, which starts the review as child process 3202.
SELECT engine.submit(engine.pending_task(3201, 3012), 'ana', '{
  "nepa_review_level": "categorical_exclusion",
  "rationale": "Maintenance of an existing road structure within the disturbed road prism."
}', '2026-04-01T15:25:00Z');

SELECT engine.submit(engine.pending_task(3202, 3021), 'ana', '{
  "exclusion": "ELA-CE-1 Maintenance of existing roads and structures",
  "fit": "Like-for-like replacement of a road drainage structure inside the existing road prism."
}', '2026-04-02T16:00:00Z');

SELECT engine.submit(engine.pending_task(3202, 3022), 'ana', '{
  "conforms": true, "plan": "Mesa District Resource Management Plan", "decision_reference": "Decision TR-4: maintain existing roads"
}', '2026-04-02T16:10:00Z');

SELECT engine.submit(engine.pending_task(3202, 3023), 'ana', '{
  "a": "no", "b": "no", "c": "no", "d": "no", "e": "no", "f": "no",
  "g": "no", "h": "no", "i": "no", "j": "no", "k": "no", "l": "no"
}', '2026-04-02T16:40:00Z');

SELECT engine.submit(engine.pending_task(3202, 3024), 'ana', '{
  "endangered_species_consultation": "not_needed", "historic_preservation_consultation": "complete",
  "notes": "Historic preservation review found no historic properties in the road prism."
}', '2026-04-02T17:00:00Z');

-- Step 5 fans out to one task per specialist. It completes when all three are done.
SELECT engine.submit(engine.pending_task(3202, 3025, 'wildlife'), 'wren', '{"concurs": true}', '2026-04-03T15:00:00Z');
SELECT engine.submit(engine.pending_task(3202, 3025, 'cultural'), 'cruz', '{"concurs": true, "comments": "Matches the completed consultation."}', '2026-04-03T15:30:00Z');
SELECT engine.submit(engine.pending_task(3202, 3025, 'hydrology'), 'hale', '{"skipped": true, "comments": "Replacement keeps the existing flow line."}', '2026-04-03T16:00:00Z');

-- The coordinator sends step 3 back: every "no" needs an explanation for (b).
SELECT engine.submit(engine.pending_task(3202, 3026), 'kim', '{
  "decision": "revision_needed", "return_to": ["3"],
  "comments": "Explain (b): the wash is mapped as a riparian area."
}', '2026-04-06T15:00:00Z');

-- The analyst resubmits step 3, which brings the coordinator review back.
SELECT engine.submit(engine.pending_task(3202, 3023), 'ana', '{
  "a": "no", "b": "no", "c": "no", "d": "no", "e": "no", "f": "no",
  "g": "no", "h": "no", "i": "no", "j": "no", "k": "no", "l": "no",
  "explanations": {"b": "Work stays in the road prism; no riparian vegetation is removed and flows are maintained."}
}', '2026-04-06T17:00:00Z');

SELECT engine.submit(engine.pending_task(3202, 3026), 'kim', '{"decision": "approved"}', '2026-04-07T15:00:00Z');

-- The official approves: the "Categorically excluded" end gate closes the
-- review, and the initiation case closes with the same outcome.
SELECT engine.submit(engine.pending_task(3202, 3027), 'morgan', '{
  "decision": "approved", "official_name": "Morgan Reyes", "official_title": "Field Manager"
}', '2026-04-08T15:00:00Z');

--------------------------------------------------------------------------
-- Case B: project 3102
--------------------------------------------------------------------------

SELECT engine.start_case(301, 3102, 'ana', '2026-04-01T15:05:00Z');                -- process 3203

SELECT engine.submit(engine.pending_task(3203, 3011), 'ana', '{
  "summary": "Widen 2.5 miles of road from one lane to two.",
  "location_text": "Mesa Rim road, miles 1 to 3.5",
  "purpose": "Safety: the single lane has blind curves."
}', '2026-04-01T15:30:00Z');

SELECT engine.submit(engine.pending_task(3203, 3012), 'ana', '{
  "nepa_review_level": "categorical_exclusion",
  "rationale": "Proposed as maintenance of an existing road."
}', '2026-04-01T15:35:00Z');                                                       -- child process 3204

SELECT engine.submit(engine.pending_task(3204, 3021), 'ana', '{
  "exclusion": "ELA-CE-1 Maintenance of existing roads and structures",
  "fit": "The road already exists; widening improves safety."
}', '2026-04-02T18:00:00Z');
SELECT engine.submit(engine.pending_task(3204, 3022), 'ana', '{"conforms": true, "plan": "Mesa District Resource Management Plan"}', '2026-04-02T18:10:00Z');
SELECT engine.submit(engine.pending_task(3204, 3023), 'ana', '{
  "a": "no", "b": "no", "c": "no", "d": "no", "e": "no", "f": "no",
  "g": "no", "h": "no", "i": "no", "j": "no", "k": "no", "l": "no"
}', '2026-04-02T18:30:00Z');
SELECT engine.submit(engine.pending_task(3204, 3024), 'ana', '{
  "endangered_species_consultation": "not_needed", "historic_preservation_consultation": "not_needed"
}', '2026-04-02T18:40:00Z');
SELECT engine.submit(engine.pending_task(3204, 3025, 'wildlife'), 'wren', '{"concurs": true}', '2026-04-03T17:00:00Z');
SELECT engine.submit(engine.pending_task(3204, 3025, 'cultural'), 'cruz', '{"concurs": true}', '2026-04-03T17:10:00Z');
SELECT engine.submit(engine.pending_task(3204, 3025, 'hydrology'), 'hale', '{"concurs": true}', '2026-04-03T17:20:00Z');
SELECT engine.submit(engine.pending_task(3204, 3026), 'kim', '{"decision": "approved"}', '2026-04-07T16:00:00Z');

-- The official rejects: widening creates new disturbance outside the road
-- prism, so the exclusion does not fit. The "Not categorically excluded" end
-- gate closes the review and reopens the initiation case at step 2.
SELECT engine.submit(engine.pending_task(3204, 3027), 'morgan', '{
  "decision": "rejected", "official_name": "Morgan Reyes", "official_title": "Field Manager",
  "comments": "New cut slopes disturb ground outside the existing road prism."
}', '2026-04-08T16:00:00Z');

-- The analyst chooses an environmental assessment, which this example does not model.
SELECT engine.submit(engine.pending_task(3203, 3012), 'ana', '{
  "nepa_review_level": "environmental_assessment",
  "rationale": "New disturbance outside the road prism needs an environmental assessment."
}', '2026-04-09T15:00:00Z');

COMMIT;
