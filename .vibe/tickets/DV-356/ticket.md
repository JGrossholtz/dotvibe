---
schema_version: 1
id: DV-356
title: Open module summaries and detailed design together
kind: task
type: feature
parent: null
depends_on:
- DV-355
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
  work_branch: dotvibe/DV-356
  pull_request: null
specs:
- SPEC-DOCREV-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOCREV-001: 2
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-DOCREV-002
- REQ-DOCREV-005
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-DOCREV-001
- MT-DOCREV-002
- MT-TRC-003
- AT-05
- AT-01
deliverable: Open module summaries and detailed design together.
agentic_tests:
- AG-356
execution: implement
---

# Open module summaries and detailed design together

Discovery can name a module in both its overview and detail reports. Following the diagram currently hides the detailed sections behind another identically named chapter.

## Acceptance criteria

New drafts combine matching second-level module chapters under the first heading. Older draft views do the same without altering files. Keep subsections, diagrams, citations, original Markdown access and unrelated chapters intact.

## Functional check

Analyze a fixture with a module in the overview and detail reports. Open its diagram block and read both the summary and mechanism. Compare a previously completed draft with its original raw source.

See [AG-356](../../tests/agentic/AG-356.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
