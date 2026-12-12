---
id: SPEC-SELF-001
parent: SPEC-DV-001
title: Building dotvibe with dotvibe
revision: 2
status: draft
locale: en-US
---

# Building dotvibe with dotvibe

The first product managed by dotvibe is dotvibe itself. The project can start with ordinary files, Git and a small reader. Each release must demonstrate its own new capabilities on actual dotvibe work before the team calls it ready.

## REQ-SELF-001 — Use one project record

Keep the product plan in `.vibe/project.yaml`, `releases/`, `planning/backlog.yaml`, `tickets/`, `docs/` and `tests/`. Regenerate the reader from those files. When a project member changes a release assignment, preserve the ticket ID and history. Treat generated counters, tables and HTML as replaceable views.

An accepted objective defines a planned release. A proposed ticket allocation may change. The design package revision, a workflow revision and the version that eventually ships are independent.

## REQ-SELF-002 — Prove daily use on a real change

During R1, use the local tool to select an actual dotvibe ticket, read its requirement and write a dated note. Then use an isolated worktree to implement one small change, record a commit referencing both the ticket and the spec, run a linked test and submit the exact candidate for human review. Keep a reproducible procedure and the decision. A synthetic exercise may help develop the feature. Only a change to dotvibe qualifies for the release check.

Both DV-039 and DV-026 are mandatory P0 acceptance paths. A scripted exchange or a sample Git repository cannot close them. Start with DV-025. Open DV-026 for the manual worktree path. A contributor may keep observations from an abandoned experiment, propose a child specification, or prepare selected changes for the standard review path.

## REQ-SELF-003 — Exercise the feature before each release

Each release record includes the outcome, expected deliverables and a self-use scenario. Before publication, record the exact ticket IDs, repository and knowledge revisions, test runs, unresolved issues and human decision. Every exception requires an explicit reason. A missing result remains pending.

| Release | Required demonstration on dotvibe |
|---|---|
| R1 | Build a real dotvibe change. Revise an answer, resume after restart, try two prototypes, abandon one and integrate only the reviewed change from the other. Fail a test, fix it, rerun and approve the exact commit. |
| R2 | Have two contributors join dotvibe from different machines. Hand off a real ticket, reject a stale write and an unauthorized approval, then let a different authorized reviewer approve the current commit. |
| R3 | Freeze a dotvibe candidate, change a revision and block deployment on stale tests. Resolve a cross-project dependency, rerun affected tests, approve, deploy once and export the evidence. |
| R4 | Run isolated experiments on dotvibe. Compare each with the current workflow and record value, failure modes, cost and a go, revise or stop decision. No feature is promised. |

When a feature is unavailable, document the manual step and assign a follow-up ticket. The required demonstration stays open until the feature works.

## REQ-SELF-004 — Preserve the evidence boundary

Isolate examples under `.vibe/examples/` and the sample Git repository. The reader labels simulations and keeps sample runs out of the product release counts. The project health check may establish that references resolve. Product acceptance also needs the right revision, environment, test result and any required human decision.

The [release scope](roadmap.md) lists the proposed work. [Traceability](traceability.md) defines the Git and test links.
