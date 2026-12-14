---
schema_version: 1
id: DV-299
title: Manage project-wide provider access from Agents
kind: task
type: feature
parent: null
depends_on:
- DV-297
- DV-298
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
  work_branch: dotvibe/DV-299
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
requirements:
- DV-AGT-01
- DV-NFR-04
- REQ-AGP-002
tests:
- AT-07
- AT-11
- MT-AGP-002
deliverable: Authorize the configured providers once in Agents and start each ticket explicitly.
agentic_tests:
- AG-299
execution: implement
---

# Manage project-wide provider access from Agents

Authorize the configured providers once in Agents and start each ticket explicitly.

A worker-local decision covers matching profiles on this project. The project owner requested this change after repeating the same review on two tickets.

## Acceptance criteria

No turn starts on configuration, authorization or ticket creation. Two tickets can start independently under one decision. Revocation prevents future calls. Claude login issues allow Codex authors to start.

## Functional check

- Open an unapproved ticket and follow its link to Agents.
- Inspect the providers and authorize project access, then return to the ticket and start the discussion.
- Start a second matching ticket without another permission prompt. Restart the worker and revoke access in Agents. Verify that new calls are blocked.

Retain evidence as specified by [AG-299](../../tests/agentic/AG-299.yaml).
