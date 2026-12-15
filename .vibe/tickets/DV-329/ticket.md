---
schema_version: 1
id: DV-329
title: Save agent defaults once for the next session
kind: task
type: feature
parent: null
depends_on:
- DV-297
- DV-328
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
  work_branch: dotvibe/DV-329
  pull_request: null
specs:
- SPEC-AGP-001
- SPEC-CTX-001
spec_revisions:
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
requirements:
- REQ-AGP-001
- REQ-AGP-002
- REQ-AGP-003
- REQ-AGP-004
- REQ-CTX-001
- REQ-CTX-002
tests:
- MT-AGP-001
- MT-AGP-002
- MT-AGP-003
- MT-AGP-004
- MT-CTX-001
- MT-CTX-002
deliverable: Save agent defaults once for the next session.
agentic_tests:
- AG-329
execution: implement
---

# Save agent defaults once for the next session

The owner wants one Save action for agent settings and stage prompts. A ticket can predate the change.

## Acceptance criteria

A fresh session uses the saved profile and stage prompt. Existing conversations retain their instructions. Saving preserves prior revisions, leaves stage transitions and pending workflow edits alone and starts no provider.

## Functional check

Open an existing ticket, save a new agent file and prompt, then launch the analyst. Change both again, restart and reply to the first question. Compare the next session. Try a stale edit and inspect the active route.

See [AG-329](../../tests/agentic/AG-329.yaml) and [ADR-33](../../docs/arch/adr-33-stage-settings.md).
