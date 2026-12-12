---
schema_version: 1
id: DV-266
title: Migrate knowledge and attach two repositories
kind: task
type: feature
parent: DV-022
depends_on:
- DV-015
- DV-019
target_version: VER-003
priority: P2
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
- SPEC-DV-001
requirements:
- DV-STORE-04
tests:
- MT-STORE-004
deliverable: 'Reproducible evidence: Pre-migration and post-migration ID sets and source map.'
agentic_tests:
- AG-266
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Migrate knowledge and attach two repositories

Migrate a fixture from Embedded to External Git, attach a second repository and repeat discovery.

## Acceptance criteria

Ticket and requirement IDs remain stable. Repositories retain separate revisions. No duplicate project or implicit submodule appears.

## Evidence to retain

Pre-migration and post-migration ID sets and source map.
