---
schema_version: 1
id: DV-229
title: Bind a logical conversation to a worktree
kind: task
type: feature
parent: DV-035
depends_on:
- DV-212
- DV-201
target_version: VER-001
priority: P1
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-WTC-001
requirements:
- REQ-WTC-001
- REQ-WTC-002
tests:
- MT-WTC-001
- MT-WTC-002
deliverable: 'Reproducible evidence: Redacted binding comparison and refusal reason.'
agentic_tests:
- AG-229
spec_revisions:
  SPEC-WTC-001: 1
execution: implement
---

# Bind a logical conversation to a worktree

Open two worktrees for different tickets on the same commit, then try the first binding in the second tree.

## Acceptance criteria

The logical IDs differ. The wrong binding is refused even when path suffix and SHA match. Native handles stay private.

## Evidence to retain

Redacted binding comparison and refusal reason.
