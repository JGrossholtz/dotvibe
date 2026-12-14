---
schema_version: 1
id: DV-318
title: Inventory existing project assets and Git submodules before setup
kind: task
type: feature
parent: DV-028
depends_on:
- DV-207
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
  work_branch: dotvibe/DV-318
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-INIT-01
- DV-INIT-03
- DV-STORE-02
- DV-SDD-01
- DV-SDD-02
tests:
- AT-01
- AT-02
- AT-05
deliverable: First-run inventory and an optional isolated code-first consistency analysis with native test links and project languages.
agentic_tests:
- AG-318
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Inventory existing project assets and Git submodules before setup

A project may already have specifications, native tests, or architecture documents in any combination. A submodule can be present in Git without a local checkout. The owner needs to know what dotvibe found and what it could not inspect before deciding how to start.

## Proposed refinement of SPEC-DV-001 revision 5

Extend DV-INIT-01 and DV-INIT-03 in the next revision. Preview and first open should report existing materials by category with paths, evidence and coverage limits. Offer to keep or link the originals in place. Allow the owner to supply a missed path, skip any category and continue. Distinguish files that were found from reviewed requirements and successful tests. Never infer that a missing document is a missing feature.

The owner subsequently requested an explicit, separate analysis after discovery. Extend DV-SDD-01 and DV-SDD-02 with draft-only analysis in a separate checkout. The latest direction also adds independent language preferences for conversation and code. See [ADR-35](../../docs/arch/adr-35-project-discovery.md). [DV-270](../DV-270/ticket.md) retains the wider evaluation of documentation recovery. Automatic imports remain out of scope.

## Acceptance criteria

1. Show three independent groups for specifications, tests and architecture. Identify existing dotvibe records separately from candidate external files. For each group distinguish found, none detected in the inspected paths, and not inspected. Show relative paths and explain ambiguous classifications. Never treat a generic README as an approved specification.
2. Use Git's recorded submodule entries and local checkout state. List paths, pinned revisions and whether each checkout is available, missing, modified or at a different revision. Distinguish an empty ordinary directory from a missing checkout. Report inconsistent metadata. Do not initialize, fetch or update submodules, run repository code or contact a provider during discovery.
3. Default to the parent repository. Let the owner explicitly select locally available modules for read-only inspection. Preserve module paths on every result. An unavailable module cannot establish the absence of tests or documents. Do not follow symlinks outside the selected roots.
4. Preview makes no project changes. On confirmation, retain existing documentation and test paths. Record only the selected links in the configured knowledge store. Reopening preserves the selection without duplicates. External storage leaves the source checkout unchanged. An empty inventory does not block creating a first ticket.

5. After a separate access review, a single dedicated analyst reads committed code and compares it with documentation, specifications, architecture and tests. Display the exact branch and worktree before starting. List omissions, progress and draft evidence. Pause and resume without modifying the original checkout or running its tests.
6. Generate reviewable draft requirements, architecture, a consistency report and a sidecar linking tests in place. Create a technical backlog ticket in the isolated checkout for reported test gaps. Never treat findings as established coverage or automatically merge them.
7. Offer the same check in Configuration. Allow independent French and English preferences for agent messages and authored code. Keep the product UI locale separate.

## Verification

Run [AG-318](../../tests/agentic/AG-318.yaml) for the provider-free inventory and the additional offline transport procedure. See test/discovery.test.mjs. A live provider assessment requires separately authorized inputs.
