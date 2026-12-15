---
schema_version: 1
id: DV-323
title: Gate deployment on manually run post-merge global tests
kind: task
type: feature
parent: null
depends_on:
- DV-319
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
  work_branch: dotvibe/DV-323
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-FLOW-01
- DV-FLOW-06
tests:
- AT-06
deliverable: A reviewable route with a manual global test checkpoint after integration.
agentic_tests:
- AG-323
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Gate deployment on manually run post-merge global tests

The owner requested Global tests after Merge and a manual launch. Preserve prior reviewed routes. The optional post-merge route requires a human to run the suite on the integrated revision and record passing evidence before Deploy. If the suite fails, record the failure and keep the ticket at Global tests. The checkpoint must never roll back an integrated ref or trigger a deployment.
