---
schema_version: 1
id: DV-295
title: Keep ticket context beside the current stage and conversation
kind: task
type: feature
parent: null
depends_on:
- DV-287
- DV-293
- DV-294
- DV-235
- DV-237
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
  work_branch: dotvibe/DV-295
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
- SPEC-ARC-001
- SPEC-DOC-001
- SPEC-ART-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
  SPEC-ARC-001: 2
  SPEC-DOC-001: 2
  SPEC-ART-001: 2
  SPEC-TRC-001: 2
requirements:
- DV-TKT-01
- DV-TKT-02
- DV-TKT-03
- DV-FLOW-06
- DV-UI-01
- DV-UI-02
- DV-UI-03
- REQ-CHAT-001
- REQ-CHAT-005
- REQ-ARC-001
- REQ-ARC-003
- REQ-DOC-002
- REQ-DOC-003
- REQ-ART-003
- REQ-TRC-002
tests:
- AT-03
- AT-04
- AT-06
- AT-12
- MT-CHAT-001
- MT-CHAT-005
- MT-ARC-001
- MT-DOC-002
- MT-DOC-001
- MT-ART-002
- UT-TRC-001
deliverable: A person can check the original request, review the linked work and talk to the current agent
  side by side without losing the ticket or a draft.
agentic_tests:
- AG-295
execution: implement
---

# Keep ticket context beside the current stage and conversation

A person can check the original request, review the linked work and talk to the current agent side by side without losing the ticket or a draft.

Apply the [ticket layout](layout.md) to Print Studio and the ordinary project viewer. Keep proposal, revision and evidence inspection separate. Preserve the existing permission checks and behavior of approvals, chat, prototype controls and the deployment plan.

## Acceptance criteria

A wide, resizable browser shows the request, linked specifications and architecture, branch, target release, validation evidence and commit list on the left. The right side opens on the stage name and position, current agent feedback, chat and eligible actions. Links reveal the actual related content and diffs without losing the conversation. Show only evidence supported by project records. Maintain usable keyboard and narrow screen access.

## Functional check

- In an offline print project, inspect a newly created ticket and move it through Spec and Design. Change the proposed settings. Review linked content and actual diffs. Compare the stage indicator against the project route, including the return path. Check updates, reopening and retained drafts.
- Open a tested result at Human validation and use the evidence link. Inspect the report, original and revised images, and a commit from the left. Ask the developer a question on the right. Try desktop and phone layouts with a real browser, including focus recovery. A networkless transport can establish activity and chat handling only.
- Check a regular fixture with an authored request and links to specifications, architecture and commits. Open the linked records, files or diffs. Verify an incomplete or unlinked ticket, a different workflow, narrow screens and an ordinary reply. Verify permissions, no unrequested changes and usable controls.

Retain evidence as specified by [AG-295](../../tests/agentic/AG-295.yaml).
