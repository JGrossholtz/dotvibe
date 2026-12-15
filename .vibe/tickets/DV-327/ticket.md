---
schema_version: 1
id: DV-327
title: Let ticket agents inspect project sources and draft specification edits
kind: task
type: feature
parent: null
depends_on:
- DV-278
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
  work_branch: dotvibe/DV-327
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-SDD-03
- DV-SDD-04
tests:
- AT-05
deliverable: A product analyst with project search and owner-reviewed Git edits.
agentic_tests:
- AG-327
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Let ticket agents inspect project sources and draft specification edits

The owner wants every project agent to read the project and the Spec analyst to edit specifications. Use the revised product management prompt. Preserve human approval, session isolation and reviewer independence.

- New projects receive the product prompt, including impact analysis, clarification, epic planning and bug triage. The initial request includes the ticket type.
- Ticket agents can list, search and read project text on demand, including pinned local submodules and requirements outside the initial selection. Keep private data, native credentials and unrelated checkouts outside the grant.
- The analyst may create and revise specification Markdown. Show the exact proposed changes and bind the human decision to that proposal. Commit only approved changes to the ticket branch. A bug with an existing requirement can proceed without a document edit.
- Exercise the boundary with an offline provider fixture and verify the source checkout is unchanged.
