---
schema_version: 1
id: DV-320
title: Trace requirements through architecture and native test comments with grep
kind: task
type: feature
parent: null
depends_on:
- DV-319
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
  work_branch: dotvibe/DV-320
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
requirements:
- REQ-TRC-004
- REQ-TRC-005
- DV-SDD-02
tests:
- MT-TRC-003
- AT-05
deliverable: Bracketed discovery references and explicit native test annotations.
agentic_tests:
- AG-320
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Trace requirements through architecture and native test comments with grep

## Acceptance criteria

- Preserve stable IDs. Emit literal [SPEC-…] and [REQ-…] markers in discovery drafts and repeat them in the corresponding architecture sections. Keep legacy definitions readable.
- A reviewer can put the same pair into a native test as a comment in its own language. Repeat a reference in several tests or link several requirements to one test. Reapplying a pair must leave the file unchanged.
- Verify with fixed-string grep across the three sources. Keep analysis read-only for native files. An explicit selection may add a comment. A marker establishes neither a passing test nor approval.
