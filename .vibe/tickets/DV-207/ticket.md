---
schema_version: 1
id: DV-207
title: Resolve embedded and external knowledge paths
kind: task
type: feature
parent: DV-028
depends_on:
- DV-206
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-207
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-STORE-01
- DV-STORE-02
- DV-STORE-03
tests:
- AT-02
deliverable: 'Reproducible evidence: Path map with placeholders, parsed records and git status per mode.'
agentic_tests:
- AG-207
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Resolve embedded and external knowledge paths

Initialize three equivalent fixtures in Embedded, External Git and External Local modes. Restart offline and read their tickets directly.

## Acceptance criteria

All three expose equivalent IDs. Neither external mode changes source status or requires a submodule. Markdown and YAML remain readable independently.

## Evidence to retain

Path map with placeholders, parsed records and git status per mode.
