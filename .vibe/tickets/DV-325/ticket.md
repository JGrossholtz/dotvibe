---
schema_version: 1
id: DV-325
title: Save the project analyst model and reasoning effort
kind: task
type: feature
parent: null
depends_on:
- DV-322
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
  work_branch: dotvibe/DV-325
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-INIT-03
- DV-SDD-01
tests:
- AT-01
- AT-05
deliverable: Project-local analyst defaults in Configuration.
agentic_tests:
- AG-325
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Save the project analyst model and reasoning effort

- The local owner selects and saves a Codex model and reasoning effort in Configuration. Validate against the connected model catalog and worker allowlist.
- Reload and review a new analysis with the saved defaults. Saving settings starts no analysis and leaves previous worktrees and checkpoints intact.
- Allow the owner to enable models from the connected Codex catalog even if another model is already enabled.
