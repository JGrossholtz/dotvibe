---
schema_version: 1
id: DV-280
title: Review and commit Spec and Design in the print project
kind: task
type: feature
parent: null
depends_on:
- DV-278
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
  work_branch: dotvibe/DV-280
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
- SPEC-ARC-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
  SPEC-ARC-001: 2
  SPEC-TRC-001: 2
requirements:
- DV-SDD-04
- DV-TKT-04
- DV-FLOW-01
- DV-FLOW-03
- DV-FLOW-06
- REQ-CHAT-001
- REQ-CHAT-005
- REQ-ARC-001
- REQ-ARC-003
- REQ-TRC-001
tests:
- AT-05
- AT-06
- MT-CHAT-005
- MT-CHAT-006
- MT-ARC-001
- UT-TRC-001
deliverable: A person can change paper settings in the conversation, inspect the impact and hand off two reviewed Git revisions.
agentic_tests:
- AG-280
execution: implement
---

# Review and commit Spec and Design in the print project

A person can change paper settings in the conversation, inspect the impact and hand off two reviewed Git revisions.

Follow the [fixed route](../DV-280/route.md) in a dedicated project. Keep the existing workflow on other projects. This preview uses local rule-based agents and real Git. Separate provider verification and release acceptance remain open.

## Acceptance criteria

The ticket reaches Test definition with the reviewed Spec and Design commits on its own branch. Neither appears on the target. Stale input cannot advance it. The local agents and supported inputs are explicit.

## Functional check

- Start a new isolated print project from the CLI. Open its real Kanban in two local tabs. Start the feature, inspect the worktree and compare the pinned route with the original project.
- Ask for A5 and then 10 mm in chat. Post an internal note, submit an ambiguous request and clarify it. Verify the before and after text, IDs and changed files. No note or ambiguity can authorize the old diff.
- Try an outdated approval, then use an automated synthetic owner fixture for the current approval. Inspect the first commit and the Design stage. Repeat the command and check both tabs.
- Edit the proposed block or interface description. Inspect the diagram, technical impact and diff. Test changed workspace refusal, restart and retry. Commit the current Design through the same fixture.
- Verify a linear pair of local commits, their trailers, files and decisions at Test definition. Confirm that existing projects and ordinary links have no new write authority.

Retain the observations listed in [AG-280](../../tests/agentic/AG-280.yaml).
