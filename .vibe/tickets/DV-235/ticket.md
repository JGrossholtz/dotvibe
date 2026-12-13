---
schema_version: 1
id: DV-235
title: Propose documentation changes against a baseline
kind: task
type: feature
parent: DV-033
depends_on:
- DV-233
target_version: VER-001
priority: P1
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-235
  pull_request: null
specs:
- SPEC-DOC-001
- SPEC-DV-001
requirements:
- REQ-DOC-003
- REQ-DOC-004
- DV-SDD-04
tests:
- AT-05
- MT-DOC-002
deliverable: 'Reproducible evidence: Link set, baseline hashes and review result.'
agentic_tests:
- AG-235
spec_revisions:
  SPEC-DOC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Propose documentation changes against a baseline

Link one requirement to a component, ticket and test. Propose a revision, change the baseline elsewhere and try to accept the old proposal.

## Acceptance criteria

Links resolve both ways. An approved baseline changes only through an authorized current diff. Stale proposals require reevaluation.

## Evidence to retain

Link set, baseline hashes and review result.
