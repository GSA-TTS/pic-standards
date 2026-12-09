# Implementation guide for version 1.2

> **Archived.** This is the implementation guide for version 1.2 of the
> standard, kept so systems on 1.2 have worked examples that match it. The
> [current guide](../implementation-guide/) is written for the 1.3 draft and
> uses its new columns (process model codes, step order, answer status, event
> actors and more). Fixes to this archive are welcome; new material goes in the
> current guide.

This guide shows how to build systems that exchange data using the NEPA and
Permitting Data and Technology Standard. Each worked example is a complete,
self-contained scenario with:

- data documents that validate against the standard's JSON Schema;
- SQL that loads into a database built from `src/database/`;
- the REST calls against the standard's API (`src/openapi/`).

It's for anyone building either side of an exchange: agency systems, or
portals that send them applications. The systems in the examples are made up.

The examples are illustrations, not requirements. Where an example goes beyond
the standard, it says so.

Start with [core concepts](core-concepts.md), which explains how the process
tables fit together.

| Example | Scenario | Shows |
|---|---|---|
| [1. Basic exchange](01-basic-exchange/) | An applicant portal and an agency permitting system handle a right-of-way application | Publishing a process model, receiving answers section by section, and reporting back with case events. Leaves out identity and authentication |
| [2. Identity and collaboration](02-identity-and-collaboration/) | The same exchange between systems that trust each other through user consent | Identity, account linking, exchange envelopes, messaging and optional live collaboration |
| [3. Case management engine](03-case-management-engine/) | An agency runs categorical exclusion reviews on the standard's tables | Extending the standard into a formal transition system with roles, guards, reviews and end states |

## Checking the examples

`npm test` validates every data document and exchange message in this guide
against its schema. When `PIC_TEST_DATABASE_URL` is set, it also loads the SQL
and data into PostgreSQL and runs Example 3's walkthrough.
