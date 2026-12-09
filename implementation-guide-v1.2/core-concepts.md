# Core concepts

This page explains how the standard's process tables fit together. The worked
examples build on it.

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
    process_instance ||--o{ document : "parent_process_id"
    project ||--o{ gis_data : "parent_project_id"
    document ||--o{ case_event : "related_document_id"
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
| `screening_description`, `screening_desc_json` | When the process applies to a project, in words and as data |
| `bpmn_model` | The process flow as BPMN 2.0 XML, wrapped in a JSON object |
| `DMN_model` | Decision tables as DMN 1.3 XML, wrapped in a JSON object |
| `other` | A stable key and version for the model (see below) |

**`decision_element`** is one thing the process asks or decides: a form
section, a screening question or an approval step. The main columns:

| Column | Holds |
|---|---|
| `process_model` | The model it belongs to |
| `process_model_internal_reference_id` | A stable key for the element, unique within the model |
| `title`, `description` | What is being asked |
| `form_data` | A JSON Schema describing the answer, which a form library can render |
| `evaluation_method`, `evaluation_dmn` | How an answer is judged, in words or as a DMN decision |
| `response_data` | The shape of the result the agency writes back |
| `parent_decision_element_id` | A question that depends on an earlier answer |

## Case records

**`project`** is the activity being reviewed: what, who, and where in summary.
A project can go through several processes.

**`process_instance`** is one project going through one process model. Two
columns describe where it stands:

- **`status`** uses the standard's general vocabulary: `planned`, `underway`,
  `paused`, `completed`. Any system can read it without knowing the process.
- **`stage`** is the process's own step, such as `draft` or `submitted`. The
  process model defines the values.

**`process_decision_payload`** carries the answer to one decision element for
one process instance:

- **The submitter writes** `evaluation_data`: the answers, as JSON that
  validates against the element's `form_data`.
- **The reviewer writes** `result`, `result_bool`, `result_notes` and
  `result_data`, and names itself in `result_source`.

**`case_event`** is a dated record of something that happened in the process:
a milestone, a review, a message. Events are the history. The other case
records hold the current state.

**`document`** and **`gis_data`** hold files and locations. Link them to the
case through their parent columns, and refer to them from answers by ID.

## Identifiers

- **Numeric IDs are assigned by each database** and differ from one system to
  another. Use them only within one exchange, where the receiving system
  returns them.
- **Stable keys identify definitions across systems:**
  - a model key and version in `process_model.other` (for example
    `{"model_key": "sf299-row", "model_version": "1.0.0"}`);
  - `process_model_internal_reference_id` for each decision element.
- **Change a definition by publishing a new version.** Publish a new process
  model row instead of editing one that cases already use.

## The REST API

The standard's API (`src/openapi/openapi.yaml`) exposes each table at
`/<table>`. The examples use these conventions:

| Need | Request |
|---|---|
| Filter | `GET /case_event?parent_process_id=eq.3001` |
| Filter on a JSON key | `GET /process_model?other->>model_key=eq.sf299-row` |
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
