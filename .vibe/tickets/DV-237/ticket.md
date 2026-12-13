---
schema_version: 1
id: DV-237
title: Index ticket and requirement commit trailers
kind: task
type: feature
parent: DV-031
depends_on:
- DV-207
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
  work_branch: dotvibe/DV-237
  pull_request: null
specs:
- SPEC-TRC-001
requirements:
- REQ-TRC-001
- REQ-TRC-002
tests:
- UT-TRC-001
deliverable: 'Reproducible evidence: Commit message and reverse index.'
agentic_tests:
- AG-237
spec_revisions:
  SPEC-TRC-001: 2
execution: implement
---

# Index ticket and requirement commit trailers

Create one synthetic commit with two ticket trailers, two specs, a repeated reference and a requirement. Inspect all reverse links.

## Acceptance criteria

The commit appears once per referenced object with the correct repository and full SHA. No unasserted requirement link is inferred.

## Evidence to retain

Commit message and reverse index.
