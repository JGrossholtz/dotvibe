---
schema_version: 1
id: DV-339
title: Read reviewed project tests and code during consolidation
kind: task
type: feature
parent: null
depends_on:
- DV-327
- DV-338
target_version: VER-001
priority: P1
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-339
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-SDD-02
- DV-SDD-01
- DV-SDD-03
tests:
- AT-05
deliverable: Read reviewed project tests and code during consolidation.
agentic_tests:
- AG-339
execution: implement
---

# Read reviewed project tests and code during consolidation

The owner needs the analyst to consult native tests and other modules when grouping behavior, including when reusing observations. Keep one global ticket for gaps.

## Acceptance criteria

Review the scope before starting. The analyst can find and read eligible committed text across the selected snapshot in every phase. Withhold omitted content unless the owner explicitly reselects its path for one consolidation. Always enforce private content screening. Keep old jobs and observation-only reuse available. Record proposed test evidence separately from results and collect gaps in one draft ticket.

## Functional check

Run an offline discovery, change the checkout and consolidate from the original observations. Ask for the committed test and try excluded files. Check the original revision, evidence, ticket count and unchanged checkout.

See [AG-339](../../tests/agentic/AG-339.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
