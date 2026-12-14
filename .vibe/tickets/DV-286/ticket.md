---
schema_version: 1
id: DV-286
title: Show the verified local decision beside each print Spec revision
kind: task
type: bug
parent: null
depends_on:
- DV-285
- DV-237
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
  work_branch: dotvibe/DV-286
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-DOC-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-DOC-001: 2
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-03
- DV-UI-02
- REQ-DOC-002
- REQ-DOC-003
- REQ-TRC-002
tests:
- AT-06
- AT-12
- MT-DOC-001
- MT-DOC-002
- UT-TRC-001
deliverable: A person can open the exact ticket decision behind an integrated print specification without
  confusing it with release approval.
agentic_tests:
- AG-286
execution: implement
---

# Show the verified local decision beside each print Spec revision

A person can open the exact ticket decision behind an integrated print specification without confusing it with release approval.

In the two-tab A4 and 13 mm exercise on 0261384bc46e, Specs displayed the new document but History still said “No approval recorded.” That label reads only a Markdown header. The [fixed route](../DV-280/route.md) records the local decision with the ticket. Apply REQ-DOC-002 to the history comparison in this scoped viewer. Keep the candidate status, original document, release policies and ordinary reader intact.

## Acceptance criteria

The print owner can see which local Spec decision produced either side of a comparison and can open that ticket. A link requires the exact Git commit, document content and verified local decision. A seed, unverified record or matching revision number alone never establishes approval. Reading cannot write a decision, deliver a change or grant access to another viewer.

## Functional check

- Open the original history in an owner tab. Use synthetic controls in the disposable print project to change a size and margin. Check the original history before local integration. After local integration inspect the current and earlier entries by spec and requirement ID. Verify the decision time, actor, exact commit and ticket against the actual saved decision. Keep the candidate status.
- Inspect the linked ticket and its Spec commit at desktop and mobile widths. Check Escape, history selection and unchanged Git refs. Restart the worker and confirm the same link. A second local delivery and change may be used in the fixture to check both sides of a comparison.
- Check an ordinary tab without print control. A copied trailer, same-number revision, pending action or inconsistent local evidence must never confer a verified decision. Compare refs before and after each read. Exercise any changed data only inside a disposable copy.

Retain the observations listed in [AG-286](../../tests/agentic/AG-286.yaml).
