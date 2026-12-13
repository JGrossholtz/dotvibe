---
schema_version: 1
id: DV-281
title: Define and run focused tests before committing development
kind: task
type: feature
parent: null
depends_on:
- DV-280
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
  work_branch: dotvibe/DV-281
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CTX-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CTX-001: 3
  SPEC-TRC-001: 2
requirements:
- DV-SDD-02
- DV-FLOW-03
- DV-NFR-05
- REQ-CTX-001
- REQ-CTX-003
- REQ-TRC-001
- REQ-TRC-004
tests:
- AT-05
- AT-06
- AT-11
- MT-CTX-001
- MT-CTX-003
- UT-TRC-001
- MT-TRC-003
deliverable: The ticket shows which tests changed, why they failed on the old code and what passed before the developer committed.
agentic_tests:
- AG-281
execution: implement
---

# Define and run focused tests before committing development

The ticket shows which tests changed, why they failed on the old code and what passed before the developer committed.

Follow the [fixed route](../DV-280/route.md) in a dedicated project. Keep the existing workflow on other projects. This preview uses local rule-based agents and real Git. Separate provider verification and release acceptance remain open.

## Acceptance criteria

Distinct roles produce test and code commits in order. A precommit focused failure blocks the code commit. The resulting evidence identifies the tested tree and candidate. Review receives the change and relevant evidence.

## Functional check

- Start the print exercise and use synthetic owner controls to supply the two reviewed commits. Inspect Test definition and Development without manually moving the ticket.
- Compare both inputs, the test author context and the developer context. Inspect unit, integration and system test changes committed before implementation and verify the initial failure.
- Verify that only focused checks run before the implementation commit. Compare the tested tree with that commit and independently rerun the tests.
- Exercise an inconsistent test. Require a separate test-only commit, an explanation in the ticket and a passing rerun without weakening the approved rule. Challenge missing or stale inputs.

Retain the observations listed in [AG-281](../../tests/agentic/AG-281.yaml).
