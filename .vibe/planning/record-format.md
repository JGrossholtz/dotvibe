# Planning records for dotvibe itself

These files seed development and exercise the reader. A new customer project may be empty, unranked or unassigned. The bootstrap check deliberately enforces the stronger promises of this particular dataset.

## Ownership

| Source | Fields and meaning |
|---|---|
| [Project](../project.yaml) | Source remote, local-first storage, source language and registry paths. No automatic execution. |
| [Releases](../releases/VER-001.yaml) | Ordered leaf IDs in `tasks`, tracking records in `epics`, highlighted journeys in `focus`, a manual `acceptance_test` and an independent `agentic_gate`. R1 and R2 enumerate mandatory child paths. A missing date is intentional. |
| [Planning](backlog.yaml) | Release order, per-release numeric ranks and temporary Immediate entries. An empty Unscheduled group is available. Ranking confers no permission to run. |
| [Ticket](../tickets/DV-200/ticket.md) | Stable ID, kind, type, workflow revision, stage, status, target, required predecessors, spec pins, requirements, existing procedures and primary agentic cases. `execution` states the planning intent. |
| [Specification](../docs/specs/prototyping.md) | Stable ID, parent, revision and requirement IDs. Product rows use DV-prefixed codes. Detailed requirements use REQ-prefixed codes. |
| [Agentic case](../tests/agentic/AG-200.yaml) | Steps, expected outcome, evidence and pinned scope for independent evaluation. The number itself is opaque. Follow explicit IDs, including for manual procedures. |
| [Trace](../docs/specs/traceability.md) | The coverage CSV records design links only. Real commits require actual repository identity and full object IDs. Sample commits and the previous bundle stay separate. |

## Editing the plan

1. Preserve ticket IDs and the existing message history. `parent` is hierarchy. `depends_on` contains executable prerequisites. Tracking parents have no executable dependencies. When a previous prerequisite was a broad epic, the new task graph records the applicable children or the narrower dependency. No new task depends on human acceptance of the full release it helps build.
2. Maintain the epic's child list and the union of child requirements and agentic cases. The seed keeps children in the same release. The product specification permits cross-version epics in user projects. Rank prerequisites before consumers and maintain the ordered release task list and matching release-case scope.
3. Link every requirement to one or more tasks and corresponding agentic cases. Revisit expectations on a revision change before updating pins. Keep related manual checks in `tests`. Their scope may be broader than a single implementation. A passing scenario covers only the observations actually performed.
4. Run `python tools/dotvibe.py check`, then `python tools/dotvibe.py indexes` and `python tools/dotvibe.py build`. Commit only intended shared source and index changes. The local reader is generated.
5. For a current result, record the candidate, environment, case revision, observations and a link to evidence. Keep unreviewed changes, approval, integration and release status distinct. R4 work is investigative until explicitly scheduled.

## Example

[VER-001](../releases/VER-001.yaml) includes [DV-026](../tickets/DV-026/ticket.md). Its child [DV-200](../tickets/DV-200/ticket.md) implements the creation part of REQ-PROTO-001 and is checked by [AG-200](../tests/agentic/AG-200.yaml). [DV-205](../tickets/DV-205/ticket.md) covers switching an existing task. A successful creation check alone does not establish that switching works.
