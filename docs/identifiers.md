# Identifiers (version 1.3)

Every record in the standard has a database `id`, which is only meaningful
inside the database that assigned it. The same project, process or document
is usually known elsewhere by other identifiers:

- an agency case number;
- a tracking number on a permitting dashboard;
- a Federal Register or EIS number;
- the record's ID in the system it came from;
- a label people use as a key.

Version 1.3 adds an `identifiers` column to every table, so a record can list
those identifiers and be found by any of them.

## The column

`identifiers` is a JSON list. Each entry names the **system** that issued an
identifier and the identifier's **value**:

```json
"identifiers": [
  {
    "system": "https://permits.example.gov/cases",
    "value": "ROW-2026-0117",
    "type": "case_number",
    "label": "Agency case number",
    "assigner": "Example Land Agency",
    "url": "https://permits.example.gov/cases/ROW-2026-0117",
    "status": "active",
    "assigned_at": "2026-02-12T17:05:00Z"
  },
  { "system": "https://portal.example", "value": "2001", "type": "source_record", "entity": "project" },
  { "system": "https://permits.example.gov/cases", "value": "ROW-2025-0990", "type": "case_number", "status": "superseded" }
]
```

| Field | Required | Meaning |
|---|---|---|
| `system` | Yes | The namespace the value is unique in: the system, registry or program that assigned it. Use a URI the issuer controls where possible |
| `value` | Yes | The identifier as that system writes it. Always a string |
| `type` | Recommended | What kind of identifier it is. Common values: `source_record`, `case_number`, `federal_id`, `tracking_id`, `document_number`, `registry_id`, `doi`, `label`. Other lowercase values are allowed |
| `label` | No | A human-readable name for the identifier |
| `entity` | No | What the identifier names in that system, when it is a different kind of record. For example, a project's entry in a case system may identify the case |
| `assigner` | No | The organization that assigned it, when the system doesn't make that clear |
| `url` | No | Where the identified record can be viewed |
| `status` | No | `active` (default), `superseded` (replaced in the same system, kept so old references still resolve), or `retired` |
| `assigned_at` | No | When it was assigned or first recorded |

The full definition is
[`src/jsonschema/identifiers.schema.json`](../src/jsonschema/identifiers.schema.json).

## Rules

- **An identifier is its `system` and `value` together.** Two identifiers are
  the same only if both match.
- **A record lists a pair at most once.** Other records may carry the same
  pair: a copy, a mirror in another system, or a later version of the same
  thing.
- **Set `type` when you know it.** In particular, when you copy a record from
  another system, add its ID there with `type: source_record`, so the copy
  can be traced to its original.
- **When `type` is missing,** choose an identifier by its `system` and show
  its `label`. Don't infer meaning from what the value looks like.
- **Keep superseded identifiers** with `status: superseded`, so old references
  still resolve.

## Finding a record by an identifier

The column is indexed for containment lookups. A lookup can match more than
one record. Tell them apart with `data_source_system`, `record_owner_agency`,
`entity` and `status`.

In SQL:

```sql
SELECT * FROM process_instance
WHERE identifiers @> '[{"system": "https://permits.example.gov/cases", "value": "ROW-2026-0117"}]';
```

Through the REST API, the `cs` (contains) filter does the same:

```
GET /process_instance?identifiers=cs.[{"system":"https://permits.example.gov/cases","value":"ROW-2026-0117"}]
```

## How it relates to other columns

- **`data_source_system`, `data_source_agency` and `record_owner_agency`** say
  where a record came from and who owns it. `identifiers` says what the record
  is called elsewhere.
- **`process_instance.agency_id` and `federal_id`** remain. List them in
  `identifiers` as well, so lookups work the same way on every table.
- **`process_model_internal_reference_id`** is a key within a process model,
  not an outside identifier.

## Database

[`src/database/schema-v1.3.0.sql`](../src/database/schema-v1.3.0.sql) has the
column on all 13 tables, and
[`src/database/schema-v1.2.0-to-1.3.0.sql`](../src/database/schema-v1.2.0-to-1.3.0.sql)
adds it to a 1.2 database. The upgrade can be run more than once.

- **Type and default:** `jsonb`, default an empty list, null allowed, so
  existing 1.2 documents stay valid.
- **A check, `public.identifiers_are_valid`,** enforces:
  - a list of objects;
  - a non-empty string `system` and `value`;
  - known keys and status values;
  - no repeated `system` and `value` pair within a record.

  It is looser than the JSON Schema: it doesn't check the values of the
  optional keys, such as `type`, `url` or `assigned_at`. Only the JSON Schema
  (`npm run validate:data`) checks those, so validate documents before loading
  them.
- **A GIN index** for the lookups above.
