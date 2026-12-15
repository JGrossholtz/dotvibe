---
schema_version: 1
id: DV-337
title: Edit the project analyst role and phase instructions
kind: task
type: feature
parent: null
depends_on:
- DV-334
- DV-335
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
  work_branch: dotvibe/DV-337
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
deliverable: Edit the project analyst role and phase instructions.
agentic_tests:
- AG-337
execution: implement
---

# Edit the project analyst role and phase instructions

The owner tried to edit Consolidation in Project init. The phase tabs showed read-only combined prompts with no way to change the grouping instructions or the analyst role.

## Acceptance criteria

Edit the shared role and each phase separately, preview the combined text and restore the active section. An owner save updates the next analysis or consolidation only. Keep the report format, evidence boundary, language and history controls, historical prompts and paused checkpoints intact. Saving starts no run.

## Functional check

Edit multiple tabs and preview consolidation. Save, reload and cancel a reset. Verify owner checks and stale saves. Compare offline calls for a paused analysis and a new consolidation.

See [AG-337](../../tests/agentic/AG-337.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
