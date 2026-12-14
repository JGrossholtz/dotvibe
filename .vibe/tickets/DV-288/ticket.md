---
schema_version: 1
id: DV-288
title: Work a sample ticket with distinct Codex agents from chat to review
kind: task
type: feature
parent: null
depends_on:
- DV-287
- DV-222
- DV-227
- DV-282
target_version: VER-001
priority: P0
stage: dev
status: blocked
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-288
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
- SPEC-AGP-001
- SPEC-CTX-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-AGT-01
- DV-AGT-02
- DV-UI-03
- DV-NFR-05
- REQ-CHAT-001
- REQ-CHAT-002
- REQ-CHAT-003
- REQ-CHAT-004
- REQ-CHAT-005
- REQ-AGP-003
- REQ-CTX-001
- REQ-CTX-002
- REQ-CTX-003
- REQ-TRC-004
tests:
- AT-06
- AT-07
- AT-11
- AT-12
- MT-CHAT-001
- MT-CHAT-002
- MT-CHAT-003
- MT-CHAT-004
- MT-CHAT-005
- MT-CHAT-006
- MT-AGP-003
- MT-CTX-001
- MT-CTX-002
- MT-CTX-003
- MT-TRC-003
deliverable: Discuss a new change with real Codex agents in one ticket, inspect the proposed requirements
  and design, then see the tested implementation and independent verdict.
agentic_tests:
- AG-288
execution: implement
---

# Work a sample ticket with distinct Codex agents from chat to review

Discuss a new change with real Codex agents in one ticket, inspect the proposed requirements and design, then see the tested implementation and independent verdict.

The owner wants real agent work on the [small fixed route](../DV-280/route.md), including a request the offline adapter cannot interpret. Keep the existing practice project offline. Use a fresh project only, a separate local worker and [explicitly limited inputs](../../docs/arch/adr-29-workflow-agents.md). Extend the draft conversation and context requirements for this route. Other repositories and active tickets keep their own policies.

## Acceptance criteria

[DV-292](../DV-292/ticket.md) supersedes the earlier numeric grant after owner feedback. The original cases and evidence remain at their recorded revisions.

A new fictional ticket uses the confirmed models and one discussion grant for the entire ticket. The person can see the current role, interrupt, ask for a different change and inspect a stable diff. Human Spec and Design decisions refer to distinct local commits. An independent test author, developer and fresh reviewer use separate contexts and real provider output. Only passing current evidence can reach the local merge gate. Missing evidence, stale permission or a failed provider cannot select a substitute or trigger an unapproved action.

## Functional check

- Open a new project and compare its agent identities and confirmation with the offline project. Check that opening and internal notes make no provider request. Check a single start and a real request outside the rule vocabulary. Observe the role, verified model, local updates and a resumed reply. Check separate changes and author contexts.
- Compare both explicitly reviewed commits against the diffs. Follow the actual test author, developer and independent reviewer on the sample module. Compare the focused results, candidate and fresh whole-project run to Git. Inspect the proposed code in a separate view. Check target refs and the absence of provider handles or credentials in shared records.
- In a separate isolated control exercise with a test transport, check a changed proposal, missing model, interruption, replay after restart, changed access or provider refusal, an independent finding and renewed evidence. Verify that only authorized synthetic controls in this local control exercise can integrate and deliver. Record simulated and real observations separately.

Retain the observations listed in [AG-288](../../tests/agentic/AG-288.yaml).
