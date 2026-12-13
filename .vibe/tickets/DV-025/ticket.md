---
schema_version: 1
id: DV-025
title: Run the project from its own files
kind: task
type: feature
parent: null
depends_on: []
target_version: VER-001
priority: P0
stage: validation
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-025
  pull_request: null
specs:
- SPEC-SELF-001
requirements:
- REQ-SELF-001
- REQ-SELF-002
- REQ-SELF-004
tests:
- MT-LOT-001
- MT-SELF-001
- MT-SELF-002
- MT-SELF-003
deliverable: Project reader, reference checker and ticket log
agentic_tests:
- AG-025
spec_revisions:
  SPEC-SELF-001: 2
execution: review
---

# Run the project from its own files

Load the real dotvibe plan, validate it, rebuild the reader and record an attributed note on this ticket.

## Acceptance criteria

Rebuild from a clean copy. Find DV-025 through R1, open its spec, add a note and confirm the same ID and note after rebuilding. Follow the remaining R1 demonstration on a change to dotvibe.

## Current scope

Only the project reader, linked files and local note command are submitted for review. The end-to-end release demonstration belongs to R1 and is still open.
