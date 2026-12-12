---
schema_version: 1
id: DV-017
title: Link GitHub Issues before implementation
kind: task
type: feature
parent: null
depends_on:
- DV-206
- DV-207
- DV-208
- DV-253
- DV-254
- DV-255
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-017
tests:
- MT-ROAD-017
deliverable: Issue linking with field-level synchronization
agentic_tests:
- AG-017
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Link GitHub Issues before implementation

Associate an existing issue before the first commit. Specify which system owns each shared field and flag conflicting edits.

## Acceptance criteria

Import the same issue twice, change its assignee, then close it remotely. Verify a single linked ticket, the intended assignee and no automatic publication.
