---
schema_version: 1
id: DV-324
title: Authorize post-merge global tests with one human decision
kind: task
type: feature
parent: null
depends_on:
- DV-323
target_version: VER-001
priority: P1
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-324
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-FLOW-01
- DV-FLOW-02
- DV-FLOW-05
tests:
- AT-06
deliverable: One approval to start a project-defined global suite and one shared agent
  profile for test follow-up and deployment preparation.
agentic_tests:
- AG-324
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Authorize post-merge global tests with one human decision

## Acceptance criteria

- After Merge, the ticket awaits one explicit human decision to enter Global tests. Approval queues the project-defined suite on the exact integrated revision. The operator does not have to run a terminal command, give another launch approval or record the verdict by hand.
- Reuse one Codex Sol profile with medium reasoning for Global tests and Deploy. The worker executes only the approved project test action. The agent reports the recorded result and prepares the deployment checklist. Actual staging or production deployment in Koolookoo is performed by a human.
- A completed run binds its verdict and evidence to the integrated revision and visit. Failed, interrupted, stale or incomplete results keep Deploy unavailable. Prevent duplicate execution if the approval request is replayed.
- Support the project suite's dependency, subprocess, writable report and local emulator needs in a dedicated environment. Use the reviewed source and project-defined command without allowing agent-generated shell commands. Preserve existing workflow snapshots and discovery runs.

## Increments

1. A disposable project demonstrates the entry decision, a single local test launch and a revision-bound result. Exercise success, failure and retry.
2. The same Sol profile summarizes the recorded test results and prepares human deployment. Exercise model availability, access and the boundary between test execution and deployment.
