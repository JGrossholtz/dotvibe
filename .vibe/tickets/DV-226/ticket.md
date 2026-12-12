---
schema_version: 1
id: DV-226
title: Publish a question and saved replies immediately
kind: task
type: feature
parent: DV-039
depends_on:
- DV-210
- DV-208
target_version: VER-001
priority: P0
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
  work_branch: dotvibe/DV-226
  pull_request: null
specs:
- SPEC-CHAT-001
- SPEC-DV-001
requirements:
- REQ-CHAT-001
- REQ-CHAT-002
- DV-TKT-07
tests:
- AT-04
- MT-CHAT-001
- MT-CHAT-002
deliverable: 'Reproducible evidence: Sequence IDs, raw delivery timings, p95 and count of runner turns.'
agentic_tests:
- AG-226
spec_revisions:
  SPEC-CHAT-001: 1
  SPEC-DV-001: 5
execution: implement
---

# Publish a question and saved replies immediately

Open two local viewers with Git offline. Ask a blocking question, post a plain note, then answer. Sample 100 local message deliveries using a monotonic clock.

## Acceptance criteria

The card stays in Spec. Both viewers see saved text before any model result. Notes do not wake the runner. Report p95 against the 250 ms design target separately from provider time.

## Evidence to retain

Sequence IDs, raw delivery timings, p95 and count of runner turns.
