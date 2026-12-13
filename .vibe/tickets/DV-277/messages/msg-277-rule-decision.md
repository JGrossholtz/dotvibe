---
id: msg-277-rule-decision
ticket: DV-277
author: agent:codex
kind: decision
stage: spec
at: '2026-12-13T11:35:23Z'
run_id: null
decision_by: human:project-owner
decision_scope: prepare_specification_revision
proposal_commit: 8264af54b3d39ed7542a9bf92fc9c5394da0ad19
spec_revisions:
  SPEC-DV-001: 5
  SPEC-UI-001: 5
workflow_revisions: [standard-sdd@4]
---

The project owner explicitly selected the guarded return in the project conversation. Prepare a revision based on [the proposal](../ticket.md) at `8264af54b3d39ed7542a9bf92fc9c5394da0ad19`. A person may return from Merge to Fix after an approval expires only when prior effects have been reconciled and there is no uncertain write. Require fresh checks, independent review and a new human decision before a later integration request.

This decision covers drafting only. Preserve the active requirements, workflow, existing ticket pins and earlier test records. No activation, migration, implementation approval, integration or release is authorized.
