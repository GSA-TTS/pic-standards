# Example 2: Identity, consent and live collaboration

[Example 1](../01-basic-exchange/) exchanged a right-of-way application
without asking who anyone was. This example uses the same application, the
same process model and the same three trips. It adds what a real exchange
needs:

1. **Identity.** Each system knows who its users are, and what each may see
   and do.
2. **Consent.** A person links their accounts in the two systems, and that
   link is the only thing that lets one system act for them in the other.
3. **An exchange envelope.** The systems send standard records in signed,
   repeatable messages instead of writing to each other's tables.
4. **Live collaboration (optional).** Several people edit the same section
   at once without overwriting each other, and changes reach the other system
   as they happen.

The cast:

- **Dana Ortiz** applies for Mesa Valley Water Cooperative. She has an
  account in both systems.
- **Lee Park** is Dana's colleague. Lee helps in the portal only.
- **A reviewer** at the agency.
- **The Applicant Portal** (`applicant-portal.example`) is where Dana and
  Lee prepare the application.
- **The Agency Permitting System** (`agency-permitting-system.example`) owns
  the official record and makes the decisions.

## Files

| File | What it is |
|---|---|
| [`schemas/exchange-descriptor.schema.json`](schemas/exchange-descriptor.schema.json) | What an agency publishes so other systems can find and use its exchange |
| [`schemas/exchange-envelope.schema.json`](schemas/exchange-envelope.schema.json) | Messages between the systems and their replies |
| [`extension.sql`](extension.sql) | Tables and functions the agency adds next to the standard's tables: members, link requests, grants, project links, inbox, outbox, field history |
| [`policies.sql`](policies.sql) | Row-level rules deciding which records each person can see and change |
| [`examples/`](examples/) | The descriptor, the linking requests, and every message in this walkthrough, numbered in order |

The envelope and descriptor are examples, not part of the standard. Every
record inside an envelope uses the standard's tables and columns. The four
layers below describe how these two example systems work; they don't set
requirements for other systems.

## Layer 1: Identity

Each system signs its own users in, for example with OpenID Connect against
an identity provider it trusts. Then:

- **Membership is explicit.** A person can use the agency system once they
  have a row in `exchange.member`, which gives their role here (`applicant`,
  `reviewer` or `administrator`). Signing in alone grants nothing.
- **Account identifiers stay home.** `person_id` is the agency's own
  identifier for Dana. It never appears in a message to the portal, and the
  portal's identifier for Dana never appears here.
- **The database enforces access.** The agency's API server checks each
  caller, then runs every query as the role `nepa_api` with
  `app.person_id` set to the person it is acting for. The rules in
  [`policies.sql`](policies.sql) then apply, in two parts:
  - **Which rows a person can touch.** This covers every case table: project,
    process, payloads, events, documents and locations.
    - A reviewer can touch every application.
    - An applicant can touch only applications linked to a live grant they
      hold, and only while their membership is active. Deactivating a member
      cuts off their access without revoking each grant.
  - **What an applicant may change on those rows.** Decisions are the
    agency's:
    - an applicant can write answers, but never `result`, `result_bool` or
      `result_notes`, whether updating a section or inserting a new one;
    - the only stage change an applicant can make is submitting, moving a
      `draft` or `returned` process to `submitted`;
    - only the agency creates processes, records section reviews and records
      its milestones: `application_received`, `information_requested` and
      `authorization_decision`.

  The agency's own exchange service creates the records during a hand-off.
  It runs as the table owner, not as `nepa_api`.

The portal applies the same idea to its own records. In the portal, Lee is
an editor on Dana's project and has no account at the agency at all.

## Layer 2: Consent and account linking

The portal can act for Dana at the agency only after Dana approves it,
signed in at the agency. The flow follows OAuth 2.0 with a proof key (PKCE):

```mermaid
sequenceDiagram
    actor D as Dana
    participant P as Applicant Portal
    participant A as Agency Permitting System
    P->>A: GET /.well-known/nepa-exchange
    A-->>P: descriptor.json
    P->>P: make a secret verifier; keep it; hash it into the challenge
    P->>D: redirect to the agency's authorize URL with the challenge
    D->>A: sign in at the agency; approve "delegated" access
    A->>A: store link_request with the challenge and Dana's person_id
    A->>D: redirect to the portal with a one-time code
    D->>P: callback with code and state
    P->>A: POST token: code + verifier (signed client assertion)
    A->>A: hash(verifier) = challenge? code unused and under 10 minutes old?
    A-->>P: grant_id, scope
```

The files:

- [`link-authorize-request.json`](examples/link-authorize-request.json): the
  redirect;
- [`link-token-request.json`](examples/link-token-request.json): the code
  exchange;
- [`link-token-response.json`](examples/link-token-response.json): the grant.

Rules the agency enforces:

- **The challenge is a SHA-256 hash.** The agency stores only the challenge,
  so a stolen code is useless without the verifier.
- **Codes are short-lived.** Each is single-use and expires after 10
  minutes.
- **Scope limits what the portal can do:**
  - `transfer` allows one hand-off;
  - `delegated` allows continued work through the portal.
- **Either side can revoke a grant at any time** (`exchange.grant.revoked_at`).
  After that, every message under it is refused with `grant_revoked`.

## Layer 3: The exchange

The endpoints, tokens and envelope here are this example's own, not part of
the standard.

### System-to-system authentication

Every message is an HTTP `POST` to the receiver's exchange endpoint, carrying:

- **a bearer token for the sending system.** It is a short-lived JWT signed
  with the sender's key, which the receiver checks against the sender's
  published keys (`jwks`). The audience is the receiver's exchange URL, and
  the lifetime is an hour or less.
- **a `grant_id`.** It stands for the person the system is acting for.

The receiver accepts a message only if the system token is valid and the grant
is live, has the right scope and covers this record
(`exchange.grant_allows`).

### The envelope

```json
{
  "contract_version": "1.0",
  "message_id": "0d6c1b7e-4f3a-4c2b-8e9d-000000000002",
  "sent_at": "2026-03-03T17:20:00Z",
  "sender": { "system": "applicant-portal.example" },
  "grant_id": "5b0f6f0a-2d7c-4c8e-9a51-0e7e3c1d9b42",
  "process": { "model_code": "sf299-row", "model_version": "1.0.0",
               "source_project_id": 2001, "target_project_id": 8001,
               "target_process_id": 9001, "revision": 0 },
  "payload": { "type": "write", "bundle": { "process_decision_payload": [ … ] } }
}
```

- **A bundle is a data document of the standard:** rows keyed by table name,
  using the standard's columns. New rows have no `id` yet; the receiver
  assigns IDs and returns them in the reply's `ids`. A bundle never carries an
  account identifier.
- **`message_id` makes every message safe to repeat.** The receiver records
  each one in `exchange.inbox`. A repeat gets the stored reply with status
  `duplicate` and changes nothing.
- **`process` names the application in both systems' IDs.** `revision` is
  the agency record's workflow revision the sender last saw. A stage change
  sent with an older revision is refused with `conflict`.
- **Replies** have a `status` of `accepted`, `duplicate`, `conflict` or
  `rejected`. They may include assigned `ids`, a `bundle`, a `conflict`
  description or an `error`.

### The same three trips, through the envelope

| Trip | Example 1 | Example 2 |
|---|---|---|
| 1. Broadcast | The portal reads the tables | The agency publishes a descriptor ([`descriptor.json`](examples/descriptor.json)) naming the models it accepts, its endpoints, the scopes, a stage-to-status map, and optional extensions. The model itself is published exactly as in Example 1 |
| 2. Receive data | The portal writes the tables | **Hand-off**: the portal's own project, route and survey ([`01`](examples/01-handoff.json)). The agency creates its own copies and a process instance with one payload per section, and returns their IDs ([`01` reply](examples/01-handoff-reply.json)). **Write**: the sections, using the agency's IDs, including for the route and survey ([`02`](examples/02-write-sections.json)). **Submit**: a stage change, each section's `status` and `completed_at`, and an event, under revision 0 ([`03`](examples/03-submit.json)) |
| 3. Report back | The portal polls events | The agency **pushes** changes in `notify` messages ([`04`](examples/04-notify-returned.json): returned, a rejected section and a question). The portal can always **read** the current state ([`11`](examples/11-read.json)) |

The portal keeps a **mirror** of the agency's record:

- **Its own `process_instance`** lists the agency's process ID in
  `identifiers` (with the agency's `system` and `type: "source_record"`), so
  it can be found by either system's ID, and keeps the last revision seen in
  `other`.
- **Its `status`** comes from the agency's `stage` through the descriptor's
  `status_map`.
- **The portal never changes the agency's record directly.** It sends
  messages and shows what comes back.

### Events

Events use Example 1's [event vocabulary](../01-basic-exchange/README.md#event-vocabulary).
*(1.3)* The agency's milestones (`application_received`,
`information_requested`, `authorization_decision`) and the portal's
resubmission (`information_received`) are tier 1, with types from the
[milestone taxonomy](../../src/milestone-taxonomy/). The portal's submit
event is tier 2.

### Messages

Messages are `case_event` rows with `type: "message"`, exactly as in
Example 1, carried in `write` and `notify` bundles:

1. The agency's question arrives in [`04`](examples/04-notify-returned.json)
   with `status: "pending"`, `from_party: "agency"`, `to_party: "applicant"`
   and `response_required: true`.
2. Dana answers through the portal in
   [`08`](examples/08-write-message.json). The bundle holds the reply, with
   `parent_event_id` pointing to the question, and an update closing the
   question.

Every event in a bundle names who did it (`actor`, `actor_type`) as an
organization or role, never a person's account, and the sending system in
`data_source_system`.

Messages are never public (`public_access: false`). Policies limit them to the
people on the application and to reviewers.

## Layer 4: Live collaboration (optional)

Like the envelope and descriptor, this extension is an example, not part of
the standard.

In this example, an agency system that supports live collaboration says so in
its descriptor:
`"extensions": {"collaboration": {"version": "1.0", "operations": ["patch", "notify"]}}`.
The example portal uses it only with systems that do. Without it, everything above still works:

- whole sections are written under the workflow revision;
- the portal finds out about changes by reading.

### Field versions

Every answer field has a version, kept with the payload:

```json
"other": { "fields": { "width_feet": { "version": 2, "updated_at": "2026-03-11T16:31:00Z", "via": "agency-permitting-system.example" } } }
```

- **A field never saved is version 0.**
- **A save must say which version it is changing.** If that's no longer the
  current version, nothing changes and the reply describes the current value.
- **`via` names the system a change came through, never a person.**

`exchange.save_field` in [`extension.sql`](extension.sql) does this:

1. Lock the payload.
2. Compare versions.
3. Set the value and the next version.
4. Clear any earlier review, so the agency looks at the section again.
5. Write `exchange.field_history`.

### Inside one system: shared editing

Dana and Lee both have section 3 open in the portal. The portal gives each
application a publish/subscribe channel (for example WebSockets or
server-sent events), which only people who can read the application may join.
It carries:

- **presence**, so each sees who else is editing which field:
  `{"person": "Lee Park", "field": "width_feet", "state": "editing"}`;
- **saved fields**, so the other screen updates:
  `{"event": "field.saved", "payload_id": 9103, "field": "width_feet", "value": 30, "version": 3, "via": "applicant-portal.example"}`.

The channel is only a convenience: every save still goes through the version
check. If the channel drops, the page says live updates are paused and reloads
saved data.

### Across systems: patch and notify

```mermaid
sequenceDiagram
    actor D as Dana (in the agency system)
    actor L as Lee (in the portal)
    participant P as Applicant Portal
    participant A as Agency Permitting System
    D->>A: change width_feet to 35 (version 1 → 2)
    A->>A: same transaction: write exchange.outbox notify
    L->>P: change width_feet to 30 (portal last saw version 1)
    P->>A: 06 patch: width_feet = 30, expected_version 1
    A-->>P: 06 reply: conflict, current 35, version 2, via agency
    A->>P: 05 notify: width_feet = 35, version 2
    P->>L: "Changed by the agency system: use 35, keep 30, or compare"
    L->>P: keep 30
    P->>A: 07 patch: width_feet = 30, expected_version 2
    A-->>P: 07 reply: accepted (version 3)
```

- **A patch is a `write` carrying one payload row.** Its `evaluation_data`
  holds exactly one field, and `other.patch` gives `field`,
  `expected_version` and a `correlation_id`
  ([`06`](examples/06-patch.json), [`07`](examples/07-patch-retry.json)).
  A `null` value clears the field. The workflow revision doesn't guard
  patches; the field version does.
- **A conflict** ([`06` reply](examples/06-patch-conflict-reply.json)) always
  includes `current_value`, which is `null` when the field is empty. It is
  never merged automatically. A person chooses to use the current value, keep
  theirs (resend with the current version), or compare.
- **A notify** ([`05`](examples/05-notify-field.json)) carries only what
  changed: changed fields with their versions (a cleared field is sent as
  `null`), stage changes, new events.
  - **The agency writes it to `exchange.outbox` in the same transaction as
    the change.** A trigger does this in [`extension.sql`](extension.sql), so
    a change is never saved without its notification.
  - **A worker sends it.** It claims due rows (`exchange.claim_outbox`),
    posts them, and records the result (`exchange.record_delivery`).
    Failures retry after 1 second, then longer, up to hourly; after 30
    failures the message is set aside for a person.
- **The receiver applies a notified field only if its version is newer than
  the one it has.** That makes late, repeated or echoed notifications
  harmless. When a notify includes a new event, or a version it can't place,
  the receiver also reads the full record.
- **Notifications make things faster, not correct.** A periodic `read` keeps
  the mirror right even if every notify were lost.

## The whole exchange

| # | File | From | What happens |
|---|---|---|---|
| | [`descriptor.json`](examples/descriptor.json) | Agency | Published at `/.well-known/nepa-exchange` |
| | [`link-*.json`](examples/) | Both | Dana links her accounts; the portal gets grant `5b0f…9b42` with scope `delegated` |
| 01 | [`01-handoff.json`](examples/01-handoff.json) | Portal | Project 2001, route 4001, survey 5001 become agency project 8001, route 8401, survey 8501, process 9001, payloads 9101–9105 |
| 02 | [`02-write-sections.json`](examples/02-write-sections.json) | Portal | All five sections, using agency IDs |
| 03 | [`03-submit.json`](examples/03-submit.json) | Portal | Submit under revision 0; now revision 1 |
| 04 | [`04-notify-returned.json`](examples/04-notify-returned.json) | Agency | Returned: section 3 rejected, a question for Dana |
| 05 | [`05-notify-field.json`](examples/05-notify-field.json) | Agency | Dana's own edit in the agency system (width 35, version 2) |
| 06 | [`06-patch.json`](examples/06-patch.json) | Portal | Lee's edit based on version 1: conflict |
| 07 | [`07-patch-retry.json`](examples/07-patch-retry.json) | Portal | Lee keeps 30, based on version 2: accepted |
| 08 | [`08-write-message.json`](examples/08-write-message.json) | Portal | Dana answers the question |
| 09 | [`09-resubmit.json`](examples/09-resubmit.json) | Portal | Resubmit under revision 2 |
| 10 | [`10-notify-approved.json`](examples/10-notify-approved.json) | Agency | Approved, with the grant document |
| 11 | [`11-read.json`](examples/11-read.json) | Portal | A full read to confirm the mirror |

## Security checklist

- Sign people in with a provider you trust; require explicit membership.
- Never send account identifiers between systems; use the grant.
- Store only the hash of the linking proof; make codes single-use and
  short-lived.
- Authenticate every system-to-system call with a short-lived token for the
  receiver's exact URL.
- Check the grant on every message: live, right scope, this record.
- Enforce access in the database, not only in the API code.
- Let only the agency write reviews and stage decisions.
- Record every message ID and refuse to apply a message twice.
- Keep messages and their events private unless meant to be public.
- Let either side revoke a grant, and refuse everything under it afterwards.
