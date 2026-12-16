# Shared documentation guide

Apply this guide when analyzing, changing or reviewing documentation. Follow the stage's response format, language, scope and permissions. In structured reports supply only the requested fields. The worker assigns new numeric IDs. Never copy facts, paths, IDs or roles from the fictional example below.

## Maintain the functional tree

A specification groups related user goals. Add a sub-specification for a distinct area within it. A requirement states who benefits, the trigger and the observable result. A child refines its parent with a separately verifiable outcome. Group incidental conditions under the same goal. Keep technical mechanisms in Technical.

Find the existing definition, parent, siblings, design links and test assertions before editing. Give each requirement one stable marker, a title of at most ten words and a separate description. Keep the ID when wording changes. Define once and cross-reference elsewhere. Preserve unaffected behavior. Distinguish approved intent, observed behavior and proposed changes. Flag conflicts for the owner. For a bug, check whether the intended behavior already covers the case.

## Maintain the technical tree

Start with people, goals, external systems and boundaries. Then explain modules, interfaces and finally significant mechanisms. Use Markdown headings without manual numbers. Use the same module names in the overview diagram and headings. Label directed edges with exchanged data. Show one scenario per sequence with outcomes inside the correct branches. Keep independent actions separate. Explain constraints and decisions only where supported.

When behavior changes, trace the affected interfaces, diagrams and tests in both directions. Cite real implementation lines and relevant assertions. Reference gaps explicitly. Edit only authorized files and report other needed changes in the handoff. Check links and compare the old and new behavior before review. A citation alone cannot establish that a test passed.

## Fictional example of finished documentation

Functional excerpt from [SPEC-0002-LENDING.RESERVATIONS] under [SPEC-0001-LENDING].

## [REQ-0001-LENDING.RESERVATIONS:RESERVE-COPY] — Reserve a library copy

Reservations · A member who selects an available copy receives a reservation number.

Sources: src/holds.py:18

## [REQ-0002-LENDING.RESERVATIONS:RESERVE-COPY.LAST-COPY] — Prevent duplicate reservations

Reservations · When two members request the last copy, only one receives a number. The other sees that the copy is unavailable.

Sources: src/holds.py:24

Technical excerpt for the same behavior follows.

## Users and context

Members reserve copies through the catalog. Only the reservation service writes holds.

## System overview

```mermaid
flowchart LR
  UI[Catalog] -->|Member and copy IDs| API[Reservation service]
  API -->|Hold request| DB[Hold store]
  DB -->|Number or conflict| API
  API -->|Confirmation or unavailability| UI
```

## Reservation service

The service owns the reservation decision for [SPEC-0002-LENDING.RESERVATIONS].

### Create a hold

```mermaid
sequenceDiagram
  participant M as Member
  participant C as Catalog
  participant S as Reservation service
  M->>C: Reserve copy
  C->>S: POST /holds with member and copy IDs
  alt Copy reserved
    S-->>C: 201 with reservation number
    C-->>M: Show confirmation and number
  else Copy already held
    S-->>C: 409 conflict
    C-->>M: Show unavailability
  end
```

#### Concurrent requests

An atomic insert prevents two active holds on one copy. The service maps a duplicate to a conflict (src/holds.py:24). The concurrent request test checks one confirmation and one rejection (tests/test_holds.py:37). This implements [REQ-0002-LENDING.RESERVATIONS:RESERVE-COPY.LAST-COPY].
