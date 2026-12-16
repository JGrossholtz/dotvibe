---
schema_version: 1
id: DV-355
title: Share documentation conventions and examples across agents
kind: task
type: feature
parent: null
depends_on:
- DV-354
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
  work_branch: dotvibe/DV-355
  pull_request: null
specs:
- SPEC-DOCREV-001
- SPEC-WS-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOCREV-001: 2
  SPEC-WS-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-WS-004
- REQ-DOCREV-001
- REQ-DOCREV-005
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-003
- MT-DOCREV-001
- MT-DOCREV-002
- MT-TRC-003
- AT-05
- AT-01
deliverable: Share documentation conventions and examples across agents.
agentic_tests:
- AG-355
execution: implement
---

# Share documentation conventions and examples across agents

Keep project documentation consistent from the first analysis through ticket changes and review. Use a fictional worked example so the guidance is portable.

## Acceptance criteria

A fresh project contains the shared guide. The analyst, documentation editor, ticket roles and reviewer receive the same conventions and example. Existing analyses retain pinned prompts. Examples confer no permissions and supply no project evidence.

## Functional check

Initialize a disposable project. Compare the guide with the Project init preview and offline requests for discovery, revision and a ticket. Check titles, links, module boundaries and alternate outcomes. Reopen an older analysis and compare pinned prompts.

See [AG-355](../../tests/agentic/AG-355.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
