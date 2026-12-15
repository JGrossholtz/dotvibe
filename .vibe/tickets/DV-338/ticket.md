---
schema_version: 1
id: DV-338
title: Keep saved analyst instructions visible on immediate reopen
kind: task
type: bug
parent: null
depends_on:
- DV-337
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
  work_branch: dotvibe/DV-338
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-AGT-01
- DV-SDD-01
- DV-INIT-03
tests:
- AT-07
- AT-05
- AT-01
deliverable: Keep saved analyst instructions visible on immediate reopen.
agentic_tests:
- AG-338
execution: implement
---

# Keep saved analyst instructions visible on immediate reopen

After saving analyst instructions the owner reopened the dialog and saw the original text. A second save could overwrite the first edit.

## Acceptance criteria

Without refreshing the page, reopen the saved role and phase, verify the full preview, then update another section. All saved edits must survive reload. Leave pending scope edits and past run instructions alone. Do not start an analysis.

## Functional check

Edit the shared role and consolidation together. Immediately reopen and verify both. Change only the project brief and save again. Reload and verify all three sections and the absence of provider calls.

See [AG-338](../../tests/agentic/AG-338.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
