---
id: SPEC-TRC-001
parent: SPEC-DOC-001
title: Commits and test evidence
revision: 2
status: draft
locale: en-US
---

# Commits and test evidence

**For version 2.1, which change implemented this rule, and which test verified it?**

## REQ-TRC-001 — Link a commit to multiple tickets and specs

A commit can contain multiple `Spec`, `Ticket`, and `Requirement` trailers together. Each line links the commit to one object. Keep every distinct value. Sharing a commit does not imply a relationship between every listed ticket and every listed spec.

```text
feat(release): filter tickets when an event fires

Spec: SPEC-EVT-001
Spec: SPEC-REL-001
Ticket: DV-042
Ticket: DV-043
Requirement: REQ-EVT-002
Requirement: REQ-REL-002
```

Developers can commit changes outside dotvibe. The suggested policy flags missing references on functional changes and checks them at PR review. Strict mode can require at least one ticket and one spec before merging. Projects can exempt editorial fixes or imports with a recorded reason.

## REQ-TRC-002 — Navigate in both directions

Identify each commit by repository and full Git object ID. Show its summary, author, date, files, diff or URL, PR, tickets, specs, and requirements. Every linked record leads back to the commit. Show whether each link came from the commit message, manual confirmation, or a PR suggestion. Suggestions require confirmation. Count a commit only once across a parent and its children.

Teams can record links in `.vibe/trace/commits/<repo>/<oid>.yaml` with source, author, reason, and target IDs. This supports indexing existing history without rewriting the source repository.

## REQ-TRC-003 — Distinguish development, integration, and release

For a squash merge, combine references in the final commit message when allowed. Otherwise, record a mapping in the knowledge base. Keep original IDs, the PR, and the resulting commit. Rebases and backports create new commit IDs. Flag ambiguous mappings for review. A revert preserves history and triggers a coverage review. A commit in the history alone cannot prove that a feature is active.

## REQ-TRC-004 — Read test definitions and results

From a requirement, open a test's definition, prerequisites, steps or native source path, and results by version. A result identifies the test and revision, run, environment, person or worker, repository, tested commit, knowledge revision, timestamp, outcome, and supporting evidence. One test can cover multiple requirements. Unit, agentic, and manual tests remain readable without rerunning them.

## REQ-TRC-005 — Explain coverage and validation

Show separate counts for requirements linked to code, covered by at least one test, and validated. Validation requires all mandatory checks to pass on the expected revisions and all required approvals to remain valid. Label an empty test set **No tests** unless an approved exemption applies. Show exemptions separately. Distinguish a current failure, stale result, missing evidence, and a test that has never run.

Changes to code, a requirement, its contract, or the test mark affected results **Rerun required**. By default, a revision mismatch makes evidence stale. Any future equivalence policy must record its justification. Roll up unique active requirements at each parent. Show the numerator, denominator, exceptions, and blockers behind each calculation.
