---
schema_version: 1
id: DV-341
title: Let the analyst explore a reviewed local web app in a disposable browser
kind: task
type: feature
parent: null
depends_on:
- DV-339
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
  work_branch: dotvibe/DV-341
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-SDD-02
- DV-SDD-01
- DV-SDD-03
tests:
- AT-05
deliverable: Let the analyst explore a reviewed local web app in a disposable browser.
agentic_tests:
- AG-341
execution: implement
---

# Let the analyst explore a reviewed local web app in a disposable browser

The owner needs the analyst to start the selected platform, interact with its UI and see what a browser displays. Never connect to live environments or an existing developer browser.

## Acceptance criteria

The owner can opt into a specific web app when reviewing a new analysis or consolidation. Offer controlled browser actions and a screenshot with visible text. Run committed eligible files with a fresh profile and no external network. Reject unselected targets, arbitrary commands and escaping URLs. End all preview processes on cancellation.

## Functional check

Start a synthetic app, fill a field and click a button. Check the rendered result and screenshot through an offline provider fixture. Test disabled access, invalid actions, blocked external traffic and cancellation.

See [AG-341](../../tests/agentic/AG-341.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
