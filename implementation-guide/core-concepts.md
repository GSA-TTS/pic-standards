# Core concepts

This page explains how the standard's process tables fit together. The worked
examples build on it.

The guide is written against version 1.3 of the standard
([`schema-v1.3.0.sql`](../src/database/schema-v1.3.0.sql)). This page marks
the columns 1.3 added *(1.3)*; a 1.2 database gets them from
[`schema-v1.2.0-to-1.3.0.sql`](../src/database/schema-v1.2.0-to-1.3.0.sql).

## Two kinds of record

The standard holds two kinds of record:

- **Definitions** describe a process in general and are published once by
  the agency that runs it: `legal_structure`, `process_model` and
  `decision_element`.
- **Case records** describe one project going through that process:
  `project`, `process_instance`, `process_decision_payload`, `case_event`,
  `document` and `gis_data`.

```mermaid
erDiagram
    legal_structure ||--o{ process_model : "legal_structure_id"
    process_model ||--o{ decision_element : "process_model"
    project ||--o{ process_instance : "parent_project_id"
    process_model ||--o{ process_instance : "process_model"
    process_instance ||--o{ process_decision_payload : "process"
    decision_element ||--o{ process_decision_payload : "process_decision_element"
    process_instance ||--o{ case_event : "parent_process_id"
    project ||--o{ case_event : "parent_project_id"
    decision_element ||--o{ case_event : "related_decision_element_id"
    process_instance ||--o{ document : "parent_process_id"
    project ||--o{ gis_data : "parent_project_id"
    document ||--o{ case_event : "related_document_id"
    document ||--o{ process_decision_payload : "related_document_id"
    process_decision_payload ||--o{ process_decision_payload : "supersedes_payload_id"
```

## Definitions

**`legal_structure`** is the law, regulation or policy behind a process.
Link it from the process model (`legal_structure_id`), and from individual
decision elements when a question has its own legal basis.

**`process_model`** is one process, such as an application or a level of
environmental review. The main columns:

| Column | Holds |
|---|---|
| `title`, `description`, `agency` | What the process is and who runs it |
| `model_code`, `model_version` *(1.3)* | A stable code and version that other systems use to find the model |
| `model_kind`, `effective_date` *(1.3)* | What kind of process it is (`application`, `agency_review`, …) and when this version takes effect |
| `screening_description`, `screening_desc_json` | When the process applies to a project, in words and as data |
| `bpmn_model` | The process flow as BPMN 2.0 XML, wrapped in a JSON object |
| `DMN_model` | Decision tables as DMN 1.3 XML, wrapped in a JSON object |

**`decision_element`** is one thing the process asks or decides: a form
section, a screening question or an approval step. The main columns:

| Column | Holds |
|---|---|
| `process_model` | The model it belongs to |
| `process_model_internal_reference_id` | A stable code for the element, unique within the model |
| `title`, `description` | What is being asked |
| `sort_order`, `required` *(1.3)* | Where the element comes, and whether it must be completed |
| `element_type` *(1.3)* | What kind of step it is: `form`, `review`, `gate` and so on. `category` is its legal role |
| `form_data` | A JSON Schema describing the answer, which a form library can render |
| `evaluation_method`, `evaluation_dmn` | How an answer is judged, in words or as a DMN decision |
| `response_data` | The shape of the result the agency writes back |
| `parent_decision_element_id` | A question that depends on an earlier answer |

## Case records

**`project`** is the activity being reviewed: what, who, and where in summary.
A project can go through several processes.

**`process_instance`** is one project going through one process model, with
a `title` of its own *(1.3)*. Two columns describe where it stands:

- **`status`** uses the standard's general vocabulary: `planned`, `underway`,
  `paused`, `completed`. Any system can read it without knowing the process.
- **`stage`** is the process's own step, such as `draft` or `submitted`. The
  process model defines the values.

**`process_decision_payload`** carries the answer to one decision element for
one process instance:

- **The submitter writes** `evaluation_data`: the answers, as JSON that
  validates against the element's `form_data`. *(1.3)* It also sets
  `respondent` (who answered), `response_basis` (`attestation`, `system`,
  `ai_suggested` or `reviewer`), `status` and `completed_at`, and may link
  evidence in `related_document_id`.
- **The reviewer writes** `result`, `result_bool` (true for pass),
  `result_notes` and `result_data`, and names itself in `result_source`.
  It also records the review as a `case_event` for the element, so the
  history survives later changes to the payload.
- **To keep earlier answers** *(1.3)*, write a new payload with
  `supersedes_payload_id` pointing at the old one, and set the old one's
  `is_current` to `false`.

**`case_event`** is a dated record of something that happened in the process:
a milestone, a review, a message. Events are the history. The other case
records hold the current state. *(1.3)* Each event can say:

- which project it belongs to (`parent_project_id`), for events about the
  whole project;
- who did it (`actor`, `actor_type`), as distinct from who acts next
  (`assigned_entity`);
- which step it is about (`related_decision_element_id`);
- for a message, who it is from and to (`from_party`, `to_party`) and whether
  an answer is expected (`response_required`). A reply's `parent_event_id` is
  the message it answers.

`datetime` is when the event happened; order by it, not by `last_updated`.

*(1.3)* **Milestones are events with `tier` 1.** Their `type` is a milestone
type from the [milestone taxonomy](../src/milestone-taxonomy/), such as
`application_complete` or `authorization_decision`, and their `status` is
`planned`, `in progress`, `paused`, `completed`, `cancelled` or
`not applicable`. A planned milestone carries `baseline_date` and
`target_date`; when the schedule changes, update `target_date` and leave
`baseline_date`. Steps and tasks under a milestone are tier 2 or 3 events
with the milestone as `parent_event_id`, and use their own type codes.
`source` is a link to more about the event; name the system that wrote it in
`data_source_system`.

**`document`** and **`gis_data`** hold files and locations. Link them to the
case through their parent columns, and refer to them from answers by ID.

## Identifiers

- **Numeric IDs are assigned by each database** and differ from one system to
  another. Use them only within one exchange, where the receiving system
  returns them.
- **Stable codes identify definitions across systems:**
  - `model_code` and `model_version` for a process model (for example
    `sf299-row`, `1.0.0`);
  - `process_model_internal_reference_id` for each decision element.
- **Other systems' identifiers for a record go in `identifiers`** *(1.3)*,
  such as a portal's reference or an agency case number. Look a record up by
  any of them; see [identifiers](../docs/identifiers.md).
- **Change a definition by publishing a new version.** Publish a new process
  model row instead of editing one that cases already use.

## The REST API

The standard's API (`src/openapi/openapi.yaml`) exposes each table at
`/<table>`. The examples use these conventions:

| Need | Request |
|---|---|
| Filter | `GET /case_event?parent_process_id=eq.3001` |
| Filter on a JSON key | `GET /gis_data?other->>role=eq.project_location` |
| Find by another system's identifier | `GET /project?identifiers=cs.[{"system":"https://applicant-portal.example","value":"APP-2026-0042"}]` |
| Several values | `GET /process_decision_payload?id=in.(6001,6002)` |
| Choose columns | `select=id,title` |
| Sort | `order=datetime.asc,id.asc` |
| Create and get the new row back | `POST /project` with `Prefer: return=representation` |
| Create several rows | `POST` a JSON array |
| Update | `PATCH /project?id=eq.2001` |

## JSON columns

Store structured values as JSON, not as JSON text inside a string:

- **Geometry is GeoJSON** with longitude first, as the GeoJSON standard
  requires.
- **Dates are ISO 8601.**
- **References to other records are IDs** with a name that says what they
  point to, such as `location_gis_data_id`.
