---
schema_version: 1
id: DV-303
title: Populate agent model pickers from the configured providers
kind: task
type: feature
parent: null
depends_on:
- DV-222
- DV-298
- DV-301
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
  work_branch: dotvibe/DV-303
  pull_request: null
specs:
- SPEC-AGP-001
spec_revisions:
  SPEC-AGP-001: 2
requirements:
- REQ-AGP-002
tests:
- MT-AGP-002
deliverable: Show visible models from Codex and Claude Code and their reported reasoning efforts in Agents.
agentic_tests:
- AG-303
execution: implement
---

# Populate agent model pickers from the configured providers

Show visible models from Codex and Claude Code and their reported reasoning efforts in Agents.

Discover through the existing isolated CLI transports before sending any user input. Worker model policy and project access remain separate from discovery.

## Acceptance criteria

The picker includes the reported models and matching effort options, identifies choices that need worker permission, preserves saved choices across reload, and explains unavailable discovery.

## Functional check

- Compare each provider's reported choices and model-specific efforts with the Agents picker.
- Save a discovered model, reload Agents, and verify that listing and editing have sent no inference turns.
- Open the offline practice project and verify that the local example remains usable.

Retain evidence as specified by [AG-303](../../tests/agentic/AG-303.yaml).
