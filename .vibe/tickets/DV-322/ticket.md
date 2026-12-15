---
schema_version: 1
id: DV-322
title: Rebuild a project inventory from evidence with a selected reasoning effort
kind: task
type: feature
parent: null
depends_on:
- DV-321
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
  work_branch: dotvibe/DV-322
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
requirements:
- REQ-TRC-005
- DV-SDD-01
tests:
- MT-TRC-003
- AT-05
deliverable: A fresh, measurable discovery pass with source references and independent
  synthesis.
agentic_tests:
- AG-322
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Rebuild a project inventory from evidence with a selected reasoning effort

## Acceptance criteria

- Use distinct instructions for code reading and synthesis. Investigate observable rules, boundaries, cross-component contracts and native assertions. Cite current source locations. Preserve uncertainty and existing IDs.
- Allow a selected reasoning effort. Carry it through reading, synthesis and resume without silent substitution.
- Measure distinct candidates and in-range source citations, calls and provider time. Keep summary text from generating additional draft requirements. Report limitations separately from any test verdict.
- Repeating the analysis starts fresh and preserves the previous worktree. No automatic test edits, adoption or approval.
