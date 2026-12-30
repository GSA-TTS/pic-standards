# Example 1: Basic exchange

An applicant applies for a right-of-way across federal land. Two systems take
part:

- the **Agency Permitting System**, which publishes the application process
  and reviews applications;
- the **Applicant Portal**, which helps the applicant fill in the application
  and shows them its progress.

They share nothing but the standard's tables and REST API. This example
leaves out identity and authentication so the data exchange is easy to see;
[Example 2](../02-identity-and-collaboration/) adds them. A real deployment
must not accept writes from anonymous callers.

The exchange happens in three trips:

1. **Broadcast the model.** The agency publishes how its process works.
2. **Receive data.** The portal sends the application, section by section.
3. **Report back.** The agency reviews it and reports through case events,
   including messages and status changes.

Most of this page is written for the agency: what to publish, what to expect
back, and how to answer.

## Files

| File | What it is |
|---|---|
| [`model.json`](model.json) | Everything the agency publishes in trip 1: legal structure, process model and five sections |
| [`model.sql`](model.sql) | Loads `model.json` into a database built with `src/database/schema-v1.2.0.sql` |
| [`process.bpmn`](process.bpmn) | The process flow, also stored in `process_model.bpmn_model` |
| [`outcome.dmn`](outcome.dmn) | The outcome decision table, also stored in `process_model.DMN_model` |
| [`case-submitted.json`](case-submitted.json) | All case records just after the applicant submits (end of trip 2) |
| [`case-approved.json`](case-approved.json) | All case records after review, one return, a fix and approval (end of trip 3) |
| [`requests.http`](requests.http) | Every REST call in the three trips, in order |

Every JSON file is a data document that validates against
`src/jsonschema/nepa.schema.json`. Run in order, the calls in `requests.http`
create the rows in `case-approved.json` with the same IDs.

```mermaid
sequenceDiagram
    participant A as Agency Permitting System
    participant DB as Standard REST API
    participant P as Applicant Portal
    Note over A,P: Trip 1: broadcast the model
    A->>DB: POST legal_structure, process_model, decision_element
    P->>DB: GET process_model by model_key, then its decision_elements
    Note over A,P: Trip 2: receive data
    P->>DB: POST project, process_instance, one payload per section
    P->>DB: POST gis_data, document, then PATCH payloads as sections are saved
    P->>DB: PATCH process_instance stage=submitted, POST case_event application_submitted
    Note over A,P: Trip 3: report back
    A->>DB: GET process_instance where stage=submitted
    A->>DB: PATCH payload results, POST case_event section_reviewed
    A->>DB: PATCH process_instance stage=returned or approved, POST case_event
    P->>DB: GET case_event since the last one seen
```

## Trip 1: Broadcast the model

The agency publishes three kinds of record. Together they tell any portal
what to ask, in what order, under what authority, and what happens after
submission.

### The process model

| Column | In this example |
|---|---|
| `title`, `description`, `agency` | Right-of-Way Application (SF-299), run by Example Land Agency |
| `legal_structure_id` | The rights-of-way regulations (43 CFR part 2800) |
| `screening_description`, `screening_desc_json` | When to use this process: the project crosses federal land with a road, pipeline, line or similar facility |
| `bpmn_model` | `{"format": "application/bpmn+xml", "bpmn_version": "2.0", "process_id": "sf299_row", "xml": "…"}` |
| `DMN_model` | `{"format": "application/dmn+xml", "dmn_version": "1.3", "decisions": {…}, "xml": "…"}` |
| `other` | `{"model_key": "sf299-row", "model_version": "1.0.0"}` |

The BPMN ([`process.bpmn`](process.bpmn)) describes the flow:

```mermaid
flowchart LR
    start((Start)) --> complete[Applicant completes sections]
    complete --> submit[Applicant submits]
    submit --> review[Agency reviews each section]
    review --> decide{{Determine outcome<br/>DMN application_outcome}}
    decide -- approved --> done((Approved))
    decide -- returned --> complete
```

The DMN ([`outcome.dmn`](outcome.dmn)) makes the outcome rule explicit.
Its inputs are counted from the section payloads:

| sections_rejected | sections_unreviewed | outcome |
|---|---|---|
| > 0 | any | `returned` |
| 0 | > 0 | `in_review` |
| 0 | 0 | `approved` |

Publishing the flow and the rule lets a portal tell the applicant what will
happen next without hard-coding the agency's process. Both are optional in the
standard, but they are what makes a process model machine-readable.

### The sections

Each form section is one `decision_element`:

| Order | `process_model_internal_reference_id` | Title | Notes |
|---|---|---|---|
| 1 | `sf299.project` | Project Information | Field names match `project` columns |
| 2 | `sf299.applicant` | Applicant Information | SF-299 items 1 to 4 |
| 3 | `sf299.right-of-way` | Right-of-Way Description and Location | Refers to a `gis_data` record |
| 4 | `sf299.environmental` | Environmental Information | Refers to `document` records |
| 5 | `sf299.certification` | Certification | `certified` must be `true` |

For each section:

- **`form_data`** is a JSON Schema for the answers. Any JSON Schema form
  library can render it, and the agency validates submissions against it.
- **`x-pic-reference`** marks a field whose value is the ID of another
  record, for example `"x-pic-reference": "gis_data"`. Portals use it to show
  a map or file picker instead of a number box.
- **`response_data`** is a JSON Schema for the review the agency writes back
  (`result`, `result_bool`, `result_notes`).
- **`evaluation_method`** says, in words, how the section is judged.
  Here a person reviews it, so there is no `evaluation_dmn`.
- **`other.section_order`** sets the order; `other.sf299_items` lists the form
  items the section covers.

Excerpt from `model.json`:

```json
{
  "id": 1013,
  "process_model": 101,
  "process_model_internal_reference_id": "sf299.right-of-way",
  "title": "Right-of-Way Description and Location",
  "form_data": {
    "type": "object",
    "properties": {
      "length_miles": { "type": "number", "minimum": 0, "title": "8. Length (miles)" },
      "width_feet": { "type": "number", "minimum": 0, "title": "8. Width (feet)" },
      "location_gis_data_id": { "type": "integer", "title": "8. Map of the right-of-way", "x-pic-reference": "gis_data" }
    },
    "required": ["facility_description", "length_miles", "width_feet", "legal_description", "location_gis_data_id"]
  },
  "other": { "section_order": 3, "sf299_items": ["7", "8"], "bpmn_task": "complete_sections" }
}
```

### How the portal discovers it

1. Find the model by its stable key, newest first:
   `GET /process_model?other->>model_key=eq.sf299-row&order=id.desc&limit=1`.
2. Read the legal basis: `GET /legal_structure?id=eq.101`.
3. Read the sections in order:
   `GET /decision_element?process_model=eq.101&order=other->section_order.asc`.

Use the stable keys, not numeric IDs, in portal code. To change the form, the
agency publishes a new model version with new rows, and keeps the old one so
applications already in progress can finish.

## Trip 2: Receive data

The portal creates the case records in this order:

1. **Check for an earlier attempt.** The portal stores its own reference in
   `project.other.portal_reference` and looks it up first, so a retry after a
   network failure doesn't create a second project.
2. **Create the project and the process instance.** The instance starts with
   `stage: "draft"` and `status: "planned"`.
3. **Create one payload per section** with empty `evaluation_data`. One
   payload per section per instance makes later reads and reviews simple.
4. **Record `application_started`.**
5. **Attach locations and files:**
   - the route is a `gis_data` row holding GeoJSON, linked to the project;
   - the biological survey is a `document` row with file details in
     `document_files`, linked to the process instance.

   The sections refer to them by ID (`location_gis_data_id`,
   `attachment_document_ids`).
6. **Save sections** with `PATCH` on each payload's `evaluation_data`. Saves
   don't create events: events record milestones, not keystrokes.
7. **Submit:**
   - set the instance to `stage: "submitted"` and `status: "underway"`;
   - set the project's `current_status` to `underway`;
   - record `application_submitted`.

[`case-submitted.json`](case-submitted.json) shows every record at this
point.

The agency should check each payload's `evaluation_data` against its section's
`form_data` before review, and treat any mismatch as an incomplete
application.

## Trip 3: Report back with case events

### Status and stage

| `stage` | `status` | Project `current_status` | Who sets it | When |
|---|---|---|---|---|
| `draft` | `planned` | `pre-application` | Portal | Application started |
| `submitted` | `underway` | `underway` | Portal | Submitted or resubmitted |
| `in_review` | `underway` | `underway` | Agency | Agency picked it up |
| `returned` | `underway` | `underway` | Agency | Outcome decision gave `returned` |
| `approved` | `completed` | `completed` | Agency | Outcome decision gave `approved` |

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted: portal submits
    submitted --> in_review: agency picks it up
    in_review --> returned: a section rejected
    returned --> submitted: portal fixes and resubmits
    in_review --> approved: every section approved
    approved --> [*]
```

### Event vocabulary

| `type` | Written by | `tier` | `outcome` | Meaning |
|---|---|---|---|---|
| `application_started` | Portal | 1 | | Draft created |
| `application_submitted` | Portal | 1 | | Sent for review |
| `application_received` | Agency | 1 | | Review started |
| `section_reviewed` | Agency | 2 | `Approved` or `Rejected` | One section judged; `other` names the section and payload |
| `application_returned` | Agency | 1 | `Returned` | Back to the applicant; `other.sections_rejected` lists sections |
| `application_resubmitted` | Portal | 1 | | Fixed and sent again; `other.sections_changed` lists sections |
| `application_approved` | Agency | 1 | `Approved` | Final decision; `related_document_id` points to the grant |
| `message` | Either | 3 | `Answered` when replied to | A question or reply (see below) |

Every event sets:

- `parent_process_id`;
- `datetime`, which is when it happened and the order to read events in;
- `source`, the system that wrote it;
- `status`;
- `assigned_entity`, saying whose turn it is next;
- `public_access`, set to `false` unless the event may be shown publicly.

### Reviewing sections

The agency writes its judgment on each payload. When an application comes back
for another look, it re-reviews only the sections whose result is empty.

```json
{ "result": "Rejected", "result_bool": false,
  "result_notes": "A 50-foot permanent width is more than a buried water line normally needs. Please justify it or reduce it.",
  "result_source": "agency-permitting-system" }
```

It then evaluates `application_outcome`:

- `sections_rejected` counts payloads with `result_bool = false`;
- `sections_unreviewed` counts payloads with a null `result_bool`;
- the result sets the next `stage`.

### Messages

A message is a `case_event` with `type: "message"`:

- `name` is the subject and `description` the body;
- `other.from` and `other.to` give the sender and recipient;
- `other.requires_response` says whether an answer is needed;
- a reply sets `parent_event_id` to the message it answers.

A question that needs an answer starts with `status: "pending"`. The side that
answers sets it to `completed` with `outcome: "Answered"`.

### Fixing and resubmitting

When the applicant edits a rejected section, the portal clears `result`,
`result_bool` and `result_notes` in the same update and increases
`data_record_version`. That puts the section back in the agency's review queue.
The portal then sets `stage: "submitted"` and records
`application_resubmitted`.

### Finishing

When every section is approved, the agency:

1. creates the decision document;
2. sets the instance to `stage: "approved"`, `status: "completed"`,
   `outcome: "Approved"`, `complete_date`, and its own case number in
   `agency_id`;
3. sets the project's `current_status` to `completed`;
4. records `application_approved` pointing to the document.

[`case-approved.json`](case-approved.json) shows the end state, with the full
event history:

| Event | `type` | Outcome |
|---|---|---|
| 7001 | `application_started` | |
| 7002 | `application_submitted` | |
| 7003 | `application_received` | |
| 7004–7008 | `section_reviewed` | four `Approved`, one `Rejected` |
| 7009 | `application_returned` | `Returned` |
| 7010 | `message` (question from the agency) | `Answered` |
| 7011 | `message` (reply, `parent_event_id: 7010`) | |
| 7012 | `application_resubmitted` | |
| 7013 | `section_reviewed` | `Approved` |
| 7014 | `application_approved` | `Approved`, linked to document 5002 |

### How the portal follows along

The portal polls for events newer than the last one it has seen:

```
GET /case_event?parent_process_id=eq.3001&datetime=gt.2026-02-04T18:30:00Z&order=datetime.asc,id.asc
```

It reads `assigned_entity` to know whose turn it is, and reads rejected
sections' `result_notes` to show the reviewer's feedback.

## Checklist for the agency side

- Publish the process model with a `model_key` and `model_version` in
  `other`, a legal structure, and BPMN and DMN if you have them.
- Publish one decision element per section or question, with a stable
  `process_model_internal_reference_id` and a JSON Schema in `form_data`.
- Publish a new model version instead of changing one that cases use.
- Find submitted work by `process_model` and `stage`.
- Validate answers against `form_data` before reviewing.
- Record a result on every payload you review, with notes when you reject.
- Record a `case_event` for every milestone and decision, with `datetime` and
  `assigned_entity`.
- Keep `status` in the standard's general vocabulary and use `stage` for your
  own steps.
- Link the decision document from the final event.

## Pitfalls

| Pitfall | What goes wrong | Do instead |
|---|---|---|
| Looking up models by numeric ID or title | IDs differ between systems and titles change | Use `model_key` and `process_model_internal_reference_id` |
| Not clearing the review when a rejected section is edited | The agency can't tell it needs another look | Clear the result fields in the same update as the new answers |
| Ordering events by `last_updated` or by ID alone | Order is wrong when systems write at different times | Always set `datetime`, and order by `datetime` then `id` |
| GeoJSON stored as a string, or with latitude first | Maps show the wrong place, or the value can't be queried | Store GeoJSON as JSON, longitude first, in `gis_data` |
| One event per field save | The history is noise | Record milestones and decisions only |
| Retrying a failed create | Duplicate projects | Look up the portal's own reference first |
| Editing a published model in place | In-flight applications change under the applicant | Publish a new version |

## What this example leaves out

- **Identity and authentication:** who the applicant is, how each side
  proves who it is, and what each may read or write.
- **Push notifications and live collaboration.**
- **Concurrency control** when two people edit the same section.

[Example 2](../02-identity-and-collaboration/) adds all three on top of the
same three trips.
