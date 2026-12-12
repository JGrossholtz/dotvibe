---
id: SPEC-REL-001
parent: SPEC-PLAN-001
title: Product versions
revision: 2
status: draft
locale: en-US
---

# Product versions

## REQ-REL-001 — Create and manage versions

In **Project → Versions**, create a version with a stable ID, display name, description, and status. The target date, owner, suggested branch, and GitHub milestone are optional. Renaming a version preserves its links. Review affected tickets before canceling a version in preparation. Published versions are read-only. Each project chooses its own numbering scheme.

| Status | Available actions |
|---|---|
| Planned | Add, remove, rank, or defer tickets and set a target date |
| Preparing | Review dependencies outside the version, tests, and scope changes |
| Candidate | Freeze the selection and identify missing checks |
| Published | Inspect what shipped and compare releases |
| Canceled | Review decisions and deferred tickets |

## REQ-REL-002 — Assign tickets to versions

A ticket can have no target version. The proposed model tracks one current `target_version` and any number of actual releases through release manifests. Each deferral records the previous target, author, reason, and date. A version can suggest a branch. Changing the PR base requires a separate decision. Flag incompatibilities for explicit resolution.

An epic can span versions. When splitting it, use its target as each child's default and highlight differences on the epic. A dependency on a later release triggers a warning listing the affected tickets. The team can defer the dependent ticket, move its prerequisite earlier, or correct the dependency. All checks still apply.

## REQ-REL-003 — Prepare a release

The version page lists planned, integrated, blocked, deferred, and shipped tickets. Count executable tasks so an epic and its children never count twice. Filter by spec, block, type, priority, and status. Before publication, compare planned scope with integrated changes, current requirements, and evidence for the candidate. Flag unplanned changes, cross-repository inconsistencies, and tests that need to run again. Changes to the candidate trigger the affected checks again.

## REQ-REL-004 — Record exactly what shipped

A published version links to an immutable manifest listing repositories, exact revisions, shipped tickets, spec and requirement revisions, PRs, results, and approvals. Save the manifest after the revisions it references to avoid Git self-references. Track deployments to each environment as separate events. Publishing never triggers an implicit deployment.

Product version `2.1`, the spec revision, the workflow revision, branch `release/2.1`, and the Git tag each have distinct identities. Tags and external milestones can provide context. The manifest determines the published contents.
