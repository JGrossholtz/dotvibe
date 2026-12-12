---
schema_version: 1
id: DV-264
title: Block release on missing or obsolete evidence
kind: task
type: feature
parent: DV-032
depends_on:
- DV-263
- DV-272
- DV-273
- DV-274
- DV-275
target_version: VER-003
priority: P2
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-REL-001
- SPEC-EVT-001
requirements:
- REQ-REL-003
- REQ-EVT-001
tests:
- MT-REL-002
- UT-EVT-001
- MT-EVT-003
deliverable: 'Reproducible evidence: Candidate hashes, configuration verdicts and blocker list.'
agentic_tests:
- AG-264
spec_revisions:
  SPEC-REL-001: 2
  SPEC-EVT-001: 2
execution: implement
---

# Block release on missing or obsolete evidence

Freeze a test candidate with one missing configuration. Complete it, change one contract revision and inspect readiness again.

## Acceptance criteria

Both the missing and stale states block release. After fresh evidence only the intended candidate can reach review.

## Evidence to retain

Candidate hashes, configuration verdicts and blocker list.
