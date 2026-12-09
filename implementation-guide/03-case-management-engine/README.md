# Example 3: The standard as a case management engine

Examples 1 and 2 used the standard to **exchange** data between systems. This
example uses it inside one agency to **run** reviews. The standard's tables
already describe a process (`process_model`, `decision_element`) and record
what happens in a case (`process_instance`, `process_decision_payload`,
`case_event`). Add a few columns and a small set of rules, and the same tables
drive the work itself:

- who must act next;
- what they may decide;
- where the case goes after each decision;
- when it is finished.

**This is an example of extending the standard, not a requirement.** Nothing
here changes what the standard asks of other systems. Every case record
remains a valid record of the standard; the extension adds columns beside it.

The example is a categorical exclusion (CE) review at a fictional Example Land
Agency, from project initiation to decision.

## Files

| File | What it is |
|---|---|
| [`extension.sql`](extension.sql) | The extension: added columns on four standard tables, an `engine` schema, and the transition rules as functions |
| [`model.sql`](model.sql) / [`model.json`](model.json) | Roles, and the two process models with their steps and gates |
| [`schemas/extension-columns.json`](schemas/extension-columns.json) | The added columns as JSON Schema, to validate documents that carry them |
| [`walkthrough.sql`](walkthrough.sql) | Two cases driven through the engine, one call per transition |
| [`case-excluded.json`](case-excluded.json) | Every record of case A after it ends: categorically excluded |
| [`case-rejected.json`](case-rejected.json) | Every record of case B after it ends: CE rejected, case re-routed |

To run it:

```bash
createdb engine-example
```

```bash
psql -d engine-example -v ON_ERROR_STOP=1 -f ../../src/database/schema-v1.3.0.sql -f extension.sql -f model.sql -f walkthrough.sql
```

The tests run `walkthrough.sql` and check that the database ends up exactly
as the two case documents say.

## 1. What stays standard and what is added

| Concern | Uses | Standard or extension |
|---|---|---|
| The process and its steps | `process_model` (with `model_code` and `model_version`), `decision_element` (title, form, `sort_order`, `required`, and `element_type`: `form`, `review` or `gate`) | Standard |
| Who may act on a step, review scope, gates, routing | New columns on `decision_element` and `process_model` | **Extension** |
| A case and its result | `process_instance.status`, `stage`, `outcome`, `complete_date` | Standard, with standard `status` values |
| The work waiting for someone | `case_event` rows with `type: "task"`, naming their step in `related_decision_element_id` | Standard columns, with conventions |
| The record of what happened | `case_event` rows with `type: "transition"` | Standard columns, with conventions |
| Answers and decisions | `process_decision_payload`, with `status`, `completed_at`, `respondent` and `response_basis` | Standard, plus a `version` column |
| Roles and who holds them | `engine.role`, `engine.person_role` | **Extension** |
| Earlier versions of answers | `engine.payload_history` | **Extension** |
| The rules themselves | Functions in the `engine` schema | **Extension** |

A system that knows nothing about the extension can still read a case. The
process's `status` and `outcome` say how it ended, and its events list every
task and transition in order.

## 2. The formal model

Each case (one `process_instance`) is a **labelled transition system**
(S, A, →, I, F).

### State (S)

A case's state is everything the rules read:

- **the process row:** `status`, `stage`, `outcome`, and `other` (for a
  child case, which step routed it);
- **the pending tasks:** `case_event` rows with `type = 'task'` and
  `status = 'pending'`, each naming its step and the role it needs;
- **the payloads:** one `process_decision_payload` per step (one per item for
  fan-out steps), with the answers, the `result` and a `version`;
- **who holds which role:** `engine.person_role`.

Two cases waiting on the same step but with different answers are in
different states, and the rules may treat them differently.

### Actions (A)

| Action | Function | Who |
|---|---|---|
| Start a case | `engine.start_case(model, project, owner)` | Anyone allowed to start work, for a model with `start = true` |
| Submit a task | `engine.submit(task, person, answers)` | A person holding the task's `required_role`, or an administrator |

Everything else (branching, routing, fan-out, end gates, reopening a parent)
happens inside these two calls.

### Transitions (→)

`engine.submit` runs as **one database transaction**. Either every row it
writes is written, or none is. The steps:

1. **Guard.** The task must be pending, and the person must hold its role. A
   review must carry a decision of `approved`, `revision_needed` or
   `rejected`. A `revision_needed` decision must name the steps to send back.
2. **Record.**
   - Write the answers as the next `version` of the step's payload, with
     `status: "submitted"`, `completed_at`, the person as `respondent`, and
     `response_basis` of `reviewer` for a review or `attestation` otherwise.
   - Copy the previous version into `engine.payload_history`.
   - Mark the task `completed`, with the person as `actor` and the time in
     `other.completed_at`.
   - Log a `transition` event.
3. **Choose what comes next,** in this order:

| Situation | Effect |
|---|---|
| An item task of a fan-out step, with other items still pending | Nothing more; wait for the remaining items |
| The last item task of a fan-out step | The step completes; its payload collects every item's answers; continue below as if the step itself was submitted. The step's main task can't be submitted directly: only its items complete it |
| A step that a review sent back (`return_review` on its task) | When the last sent-back step is done, the review task is created again |
| A review with `revision_needed` | A task for each step named in `return_to`, marked with the review to come back to; those steps' payloads get `status: "returned"` |
| A step another step lists in `parent_step_ids`, whose `branch_condition` matches the answers | For an **end gate**, close the case (below). For a **route**, start a child case of `route_model`. Otherwise, create its task |
| No linked step matched | Create the task for the next step by `sort_order` (gates are skipped) |
| No next step | Close the case as `Completed` |

**Closing a case** sets:

- `status = 'completed'`, `stage = 'closed'`;
- `outcome` from the end gate;
- `complete_date`.

It then closes any pending tasks (outcome `closed_by_end_gate`) and logs the
closure. If the case has a parent, the end gate's `end_gate_result` decides
what happens to the parent:

- **`approved`:** the child answered the parent's question, so the parent
  closes with the same outcome.
- **`rejected`:** the parent reopens at the step that routed it, so a
  different path can be chosen.

### Initial and final states (I, F)

- **Initial:** a new process row with `status = 'underway'`, a `Case started`
  log entry, and one pending task for the model's first step.
- **Final:** `status = 'completed'` and no pending tasks.

### Properties the rules keep

- **Every transition is atomic.** A failed guard changes nothing; the tests
  check this.
- **Transitions on one case run one at a time.** `engine.submit` locks the
  case before reading its task. Two people finishing the last two specialist
  items, or the last two sent-back steps, at the same moment can't both
  conclude the other is still working: exactly one of them moves the case on.
  The tests run this with two connections.
- **History is append-only.** Tasks are completed or closed, never deleted.
  Payload versions only increase, and every version is kept in
  `engine.payload_history`, including the fan-out roll-ups the engine writes.
  Going back creates **new** tasks: a send-back task, or a reopened parent's
  task.
- **No duplicate work.** A step never has two pending tasks at once.
- **Only actors are a choice.** When several tasks are pending (fan-out),
  whoever submits first decides which transition happens. Given the task,
  person and answers, the result is fixed.
- **Status stays standard.** `process_instance.status` only takes the
  standard's values (`underway`, `completed`). The result of a review is in
  `outcome`, so systems outside the engine read it correctly.

## 3. Extension reference

### Columns on `process_model`

| Column | Purpose | Problem it solves |
|---|---|---|
| `start` | A case can start with this model | Distinguishes entry points (Project Initiation) from models only reached by routing |
| `parent_models` | Models whose cases can route here | Documents which reviews follow from which initiation |

### Columns on `decision_element`

| Column | Purpose | Problem it solves |
|---|---|---|
| `user_role` | Role needed to act on the step's task | Who may do each step |
| `review_scope` | Steps the review covers | Shows the reviewer what they are approving |
| `parent_step_ids` | Steps whose answers this step's condition reads | Links a gate or branch to the decision it depends on. Separate from the standard's single-valued `parent_decision_element_id`, which keeps its meaning |
| `branch_condition` | Guard: `{"path", "equals"}`, `{"path", "in"}` or `{"path", "exists"}` | Conditional paths without code |
| `end_gate`, `end_gate_result`, `end_gate_outcome` | Reaching this step closes the case with this outcome; the result tells a parent whether to close or reopen | Defined endings, and what they mean for the parent |
| `route_model` | Reaching this step starts a child case of this model | One initiation leading to the right level of review |
| `multiple_assignments`, `assignment_items` | The task fans out to one item task per specialist | Parallel specialist input before review |

Three things the engine needs come from the standard's own columns instead
of extensions:

- **Step order** is `sort_order`.
- **A review step** has `element_type: "review"`; it must record a decision
  of `approved`, `revision_needed` or `rejected`. Gates have
  `element_type: "gate"` and every other step `form`.
- **Required steps** have `required: true`. Gates and branches only run when
  their condition matches.

`process_model_internal_reference_id` is each step's stable code (`"1"` to
`"7"`); a review's `return_to` names steps by it.

### Other columns

| Column | Purpose |
|---|---|
| `process_instance.owner` | Who started the case |
| `process_decision_payload.version` | Increases with every submission of the step |

The engine keeps one payload per step and copies earlier versions to
`engine.payload_history`. The standard's own way to keep versions is a new
payload with `supersedes_payload_id` pointing at the old one, which is set to
`is_current: false`. Use that when other systems need to read the history
through the standard's tables.

### The `engine` schema

| Object | Purpose |
|---|---|
| `engine.role`, `engine.person_role` | Roles a step can require, and who holds them. `administrator` may act on any task |
| `engine.payload_history` | Every version of every payload, with who changed it and when |
| `engine.start_case`, `engine.submit` | The two actions |
| `engine.pending_task(process, step, item)` | Find a step's open task |
| `engine.can_act`, `engine.matches`, `engine.advance`, `engine.create_task`, `engine.finish`, `engine.log` | The rules the actions use |

### Conventions in `case_event`

| `type` | Column | Meaning |
|---|---|---|
| `task` | `name` | The step's title (with the item label for fan-out items) |
| | `status` | `pending`, `completed`, or `closed` when an end gate ended the case first |
| | `outcome` | `submitted`, `skipped`, `approved`, `revision_needed`, `rejected` or `closed_by_end_gate` |
| | `related_decision_element_id` | The step |
| | `assigned_entity` | The role that must act |
| | `actor`, `actor_type` | Who completed it: a person, or the engine (`system`) for a fan-out step's main task |
| | `parent_event_id` | For an item task, the step's main task |
| | `other` | `required_role`, and as they apply: `item`, `return_review`, `reopened_after_child`, `completed_at`, `closed_at` |
| `transition` | `name` | What happened, such as "Extraordinary circumstances" or "Routed to Categorical Exclusion Review" |
| | `outcome` | The result: `started`, `submitted`, `routed`, `reopened`, `approved` and so on |
| | `related_decision_element_id` | The step, for a transition caused by submitting one |
| | `actor`, `actor_type` | Who caused it |
| | `other` | As they apply: `task_id`, `payload_id`, `process_model` or `child_process` |

Both kinds set `parent_project_id`, `datetime`,
`data_source_system = 'case-management-engine'` and `public_access = false`.

## 4. The model

```mermaid
flowchart TD
    subgraph init [Project Initiation, start model]
        i1[1 Proposed action<br/>analyst] --> i2[2 NEPA review level<br/>analyst]
        i2 -- "nepa_review_level = categorical_exclusion" --> route{{Route to CE review}}
        i2 -- "level in EA, EIS" --> other((Other level))
    end
    route --> c1
    subgraph ce [Categorical Exclusion Review]
        c1[1 Categorical exclusion<br/>analyst] --> c2[2 Land use plan conformance<br/>analyst]
        c2 --> c3[3 Extraordinary circumstances<br/>analyst]
        c3 --> c4[4 Other obligations<br/>analyst]
        c4 --> c5[5 Interdisciplinary team<br/>one task per specialist]
        c5 --> c6[6 NEPA coordinator review<br/>coordinator]
        c6 -- revision_needed --> back[Sent-back steps<br/>analyst]
        back --> c6
        c6 -- approved --> c7[7 Authorizing official decision<br/>approver]
        c7 -- "decision = approved" --> yes((Categorically excluded))
        c7 -- "decision = rejected" --> no((Not categorically excluded))
    end
    yes -. "result approved: initiation closes" .-> init
    no -. "result rejected: initiation reopens at step 2" .-> i2
```

| ID | Model | Order | Step | Role | Extension settings |
|---|---|---|---|---|---|
| 3011 | Initiation | 1 | Proposed action | analyst | |
| 3012 | Initiation | 2 | NEPA review level | analyst | |
| 3013 | Initiation | | Route to categorical exclusion review | | `parent_step_ids [3012]`, `branch_condition {path: nepa_review_level, equals: categorical_exclusion}`, `route_model 302` |
| 3014 | Initiation | | Other level of review | | `parent_step_ids [3012]`, `branch_condition {path: nepa_review_level, in: [environmental_assessment, environmental_impact_statement]}`, end gate |
| 3021 | CE review | 1 | Categorical exclusion | analyst | |
| 3022 | CE review | 2 | Land use plan conformance | analyst | |
| 3023 | CE review | 3 | Extraordinary circumstances | analyst | The twelve circumstances of 43 CFR 46.215, each answered `no` or `yes` |
| 3024 | CE review | 4 | Other obligations | analyst | |
| 3025 | CE review | 5 | Interdisciplinary team review | specialist items | `multiple_assignments`: wildlife, cultural resources, hydrology |
| 3026 | CE review | 6 | NEPA coordinator review | coordinator | `element_type: review`; decisions `approved` or `revision_needed` |
| 3027 | CE review | 7 | Authorizing official decision | approver | `element_type: review`; decisions `approved` or `rejected` |
| 3028 | CE review | | Categorically excluded | | `parent_step_ids [3027]`, `{path: decision, equals: approved}`, end gate, result `approved` |
| 3029 | CE review | | Not categorically excluded | | `parent_step_ids [3027]`, `{path: decision, equals: rejected}`, end gate, result `rejected` |

Each step's `form_data` is a JSON Schema for its answers, as in Example 1.
The engine assumes the caller has validated answers against it before calling
`engine.submit`.

## 5. Case A: categorically excluded

Culvert replacement on an existing road (project 3101). Each row is one
`engine.submit` or `engine.start_case` call in `walkthrough.sql`.

| When | Who | Action | What the engine writes |
|---|---|---|---|
| Apr 1 15:01 | ana | Start Project Initiation | Process 3201 (`underway`); log "Case started"; task for step 1 |
| Apr 1 15:20 | ana | Submit step 1 | Payload v1; task completed; next step's task |
| Apr 1 15:25 | ana | Submit step 2: `categorical_exclusion` | Route gate 3013 matches: 3201 `stage = routed`; child process 3202 (`other.routed_from_step = 3012`) with its first task; log "Routed to Categorical Exclusion Review" |
| Apr 2 | ana | Submit CE steps 1 to 4 | Payload v1 each; next task each time |
| Apr 2 17:00 | | (task for step 5 created) | Main task plus three item tasks: wildlife, cultural, hydrology (role `specialist`) |
| Apr 3 15:00 | wren | Wildlife: concurs | Item payload; "waiting for items" |
| Apr 3 15:30 | cruz | Cultural resources: concurs | Item payload; "waiting for items" |
| Apr 3 16:00 | hale | Hydrology: not relevant (`skipped`) | Item payload `skipped`; step 5 completes, its payload collects all three; task for step 6 |
| Apr 6 15:00 | kim | Coordinator: `revision_needed`, `return_to ["3"]` | Review payload v1 (`revision_needed`); new task for step 3 with `return_review = 3026` |
| Apr 6 17:00 | ana | Resubmit step 3 with an explanation for (b) | Step 3 payload **v2** (v1 kept in history); review task for step 6 again |
| Apr 7 15:00 | kim | Coordinator: `approved` | Review payload v2; task for step 7 |
| Apr 8 15:00 | morgan | Official: `approved` | End gate 3028 matches. 3202 closes: `completed`, outcome "Categorically excluded". Its result is `approved`, so 3201 closes with the same outcome |

[`case-excluded.json`](case-excluded.json) has every row: 1 project, 2
processes, 12 payloads (including one per specialist item) and 32 events.

## 6. Case B: rejected and re-routed

Road widening (project 3102). It runs like case A, with no send-back, until
the official decides:

| When | Who | Action | What the engine writes |
|---|---|---|---|
| Apr 8 16:00 | morgan | Official: `rejected` (new cut slopes outside the road prism) | End gate 3029 matches. 3204 closes: `completed`, outcome "Not categorically excluded". Its result is `rejected`, so 3203 reopens: log "Case reopened" (`child_process` 3204) and a new task for step 2 with `reopened_after_child = 3204` |
| Apr 9 15:00 | ana | Submit step 2 again: `environmental_assessment` | Step 2 payload **v2**; gate 3014 matches; 3203 closes with outcome "Routed to a review not modeled in this example" |

In a full implementation, gate 3014 would be a route to an environmental
assessment model, just as 3013 routes to the CE review.

## 7. Choices this example makes

These are design decisions worth copying, whatever engine you build:

- **Transitions run in the database, in one transaction.** A half-applied
  transition, such as a task completed with no next task created, cannot
  happen, even if the caller fails mid-way.
- **A review can send work back without dead ends.** `revision_needed` names
  the steps, and the review returns automatically when they are done. Nothing
  is left waiting with no one able to act.
- **A child case always settles its parent.** The parent either closes with
  the child's outcome or reopens where it routed.
- **The standard's columns keep their meaning.**
  - `status` uses the standard vocabulary, and the result goes in `outcome`.
  - The single-valued `parent_decision_element_id` is left alone; multiple
    parents use a new column.
  - Tasks name their step in `related_decision_element_id` instead of
    reusing `tier`.
  - Where the standard has a column (order, review steps, who acted, the
    step an event is for), the engine uses it instead of an extension.
- **Roles are data.** People and roles live in tables, not in code.

## 8. What this example leaves out

- **Validating answers against `form_data`.** The calling application does
  this, as in Examples 1 and 2.
- **Identity.** `person_id` is whatever the application's sign-in gives;
  Example 2 shows how.
- **Other engine features:** deadlines, reminders, working ahead of order,
  automated steps, delegation, and organization hierarchies. Each would be one
  more column and one more rule in the same pattern.
- **Review models for environmental assessments and environmental impact
  statements.** They would be more models routed from initiation in the same
  way.
