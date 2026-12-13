---
schema_version: 1
id: DV-283
title: Deliver the exact reviewed print candidate to a local destination
kind: task
type: feature
parent: null
depends_on:
- DV-282
target_version: VER-001
priority: P0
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
  work_branch: dotvibe/DV-283
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-05
- REQ-TRC-001
- REQ-TRC-003
- REQ-TRC-004
tests:
- AT-06
- AT-11
- UT-TRC-001
- MT-TRC-002
- MT-TRC-003
deliverable: A person can inspect the complete change, integrate it locally and separately authorize a push to a private Git destination.
agentic_tests:
- AG-283
execution: implement
---

# Deliver the exact reviewed print candidate to a local destination

A person can inspect the complete change, integrate it locally and separately authorize a push to a private Git destination.

Follow the [fixed route](../DV-280/route.md) in a dedicated project. Keep the existing workflow on other projects. This preview uses local rule-based agents and real Git. Separate provider verification and release acceptance remain open.

## Acceptance criteria

Merge and Deploy have separate explicit local decisions. A verified fast-forward precedes one local Git push. Done requires verified delivery. Uncertain effects remain visible for reconciliation. No approval or deployment of dotvibe itself occurs.

## Functional check

- Run the complete print change in the local Kanban. Check the stage history, final preview, reviewed candidate, focused and global results. Verify the target and destination have not moved.
- Exercise the two distinct human controls with synthetic owner automation. Compare the exact target before and after fast-forward. Check that the bare destination still waits for Deploy.
- Challenge stale targets, changed files, missing evidence, duplicate confirmations and restart. Verify that only the exact authorized candidate can be pushed to the fixed local destination.
- Verify the destination ref independently, reopen the finished ticket and start another one. Confirm a fresh context and the new baseline. Check that no existing user project, network remote or release changed.

Retain the observations listed in [AG-283](../../tests/agentic/AG-283.yaml).
