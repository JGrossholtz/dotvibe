---
schema_version: 1
id: DV-036
title: Ask an expert from a ticket
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-002
priority: P1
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
- SPEC-EXP-001
requirements:
- REQ-EXP-001
- REQ-EXP-002
- REQ-EXP-003
tests:
- MT-EXP-001
- MT-EXP-002
deliverable: Expert directory, consultation command and cited ticket reply
children:
- DV-256
- DV-257
agentic_tests:
- AG-256
- AG-257
spec_revisions:
  SPEC-EXP-001: 1
execution: track
---

# Ask an expert from a ticket

Let developers and agents consult a specialist by component, interface or skill. Start with one local read-only request from the CLI or viewer.

## Acceptance criteria

Find the Git expert through two components. Ask about a dirty checkout. Return revision-specific sources or an explicit limitation, retain the caller session and reject nested requests.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
