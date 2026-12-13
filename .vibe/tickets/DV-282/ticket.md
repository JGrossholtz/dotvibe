---
schema_version: 1
id: DV-282
title: Return independent findings and global failures to the right agent
kind: task
type: feature
parent: null
depends_on:
- DV-281
target_version: VER-001
priority: P0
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
  work_branch: dotvibe/DV-282
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
- SPEC-CTX-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-05
- REQ-AGP-003
- REQ-CTX-001
- REQ-CTX-002
- REQ-CTX-003
- REQ-TRC-004
tests:
- AT-06
- AT-11
- MT-AGP-003
- MT-CTX-001
- MT-CTX-002
- MT-CTX-003
- MT-TRC-003
deliverable: Independent review routes concrete findings to the responsible roles. A global regression reopens development and invalidates the old verdict.
agentic_tests:
- AG-282
execution: implement
---

# Return independent findings and global failures to the right agent

Independent review routes concrete findings to the responsible roles. A global regression reopens development and invalidates the old verdict.

Follow the [fixed route](../DV-280/route.md) in a dedicated project. Keep the existing workflow on other projects. This preview uses local rule-based agents and real Git. Separate provider verification and release acceptance remain open.

## Acceptance criteria

A fresh read-only reviewer considers code, architecture, test coverage and verified evidence. Compatible authors resume with the finding. Only a reviewed candidate passing the whole sample suite may reach Merge. An unsafe or exhausted loop waits for intervention.

## Functional check

- Exercise a clean print change and reproducible defects in design, test coverage and implementation. Compare reviewer input with the candidate and check the isolation boundary.
- Check the destination, finding and role continuity after each return. Design needs another human decision. Prior approvals, scoped checks and reviews only count for the applicable content.
- Exercise a regression missed by focused tests. Inspect the failure, resumed developer, new candidate, fresh review and complete green rerun. No automatic merge may occur.
- Challenge a dirty workspace and the correction budget. Inspect pause, restart and recovered evidence without duplicate writes or borrowed context.

Retain the observations listed in [AG-282](../../tests/agentic/AG-282.yaml).
