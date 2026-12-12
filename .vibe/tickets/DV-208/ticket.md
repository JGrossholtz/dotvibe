---
schema_version: 1
id: DV-208
title: Start a local worker and report capabilities
kind: task
type: feature
parent: DV-028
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
  work_branch: dotvibe/DV-208
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-WRK-01
- DV-NFR-01
- DV-NFR-03
tests:
- AT-09
- AT-11
deliverable: 'Reproducible evidence: Listener addresses, capability snapshot and offline status.'
agentic_tests:
- AG-208
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Start a local worker and report capabilities

Start the daemon with a declared test bench, disable network access and restart. Inspect its listening addresses, capabilities and sync indicator.

## Acceptance criteria

Loopback is the default. Local records remain available. Worker identity persists and remote state is stale. No remote success is inferred.

## Evidence to retain

Listener addresses, capability snapshot and offline status.
