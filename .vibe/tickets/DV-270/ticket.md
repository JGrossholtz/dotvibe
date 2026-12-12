---
schema_version: 1
id: DV-270
title: Evaluate brownfield documentation drafts
kind: task
type: feature
parent: DV-106
depends_on:
- DV-235
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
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
- SPEC-DV-001
requirements:
- DV-INIT-05
tests:
- MT-LOT-046
deliverable: 'Reproducible evidence: Proposed diff, source references and before and after hashes.'
agentic_tests:
- AG-270
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Evaluate brownfield documentation drafts

Point the importer at a disposable repository with a reviewed interface and missing narrative. Reject the generated update.

## Acceptance criteria

The draft cites sources and shows uncertainty. The existing baseline stays byte-identical until explicit approval.

## Evidence to retain

Proposed diff, source references and before and after hashes.
