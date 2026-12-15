---
schema_version: 1
id: DV-340
title: Read focused discovery documents per subproject
kind: task
type: feature
parent: null
depends_on:
- DV-336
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
  work_branch: dotvibe/DV-340
  pull_request: null
specs:
- SPEC-DOC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-DOC-001
- REQ-DOC-002
- DV-SDD-02
- DV-SDD-01
- DV-SDD-03
tests:
- MT-DOC-001
- AT-05
deliverable: Read focused discovery documents per subproject.
agentic_tests:
- AG-340
execution: implement
---

# Read focused discovery documents per subproject

The owner wants later agents to open just the relevant document in a multi-repository project and follow shared outcomes without duplicate definitions.

## Acceptance criteria

Create child specification documents for selected Git modules and root packages. Keep shared outcomes at the root and reference them from the relevant children. Preserve markers, the original project and old drafts. Make each document discoverable in Specs.

## Functional check

Run an offline discovery on two modules with local and shared outcomes. Follow the links from the index, check the tree and unique definitions, then verify the draft API and an old single document.

See [AG-340](../../tests/agentic/AG-340.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
