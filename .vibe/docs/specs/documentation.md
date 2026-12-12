---
id: SPEC-DOC-001
parent: SPEC-DV-001
title: Hierarchical specifications
revision: 2
status: draft
locale: en-US
---

# Hierarchical specifications

Readers can start from a product goal, find the relevant requirement, and see how a selected version implements it. A spec can describe a feature, a cross-cutting constraint, or a subsystem.

## REQ-DOC-001 — Organize specs without renumbering them

Each spec has a unique `SPEC-…` ID, title, revision, status, and at most one `parent`. A project can have multiple roots. Moving a spec preserves its ID and history and those of all descendants. Recalculate display numbers such as 1, 1.1, and 1.1.1. Reject publication if a spec moves under its own descendant, its parent is missing, or an ID was reused. Archive removed specs that still have links and optionally identify a replacement.

For example, **dotvibe → Ticket planning → Event columns → REQ-EVT-002** follows the functional hierarchy. Use a cross-reference or tag for a separate classification such as reliability.

## REQ-DOC-002 — Read and compare revisions

The explorer shows a collapsible tree, breadcrumbs, the rendered document, and related records. Searching by ID, requirement text, or title opens the matching paragraph. A stable URL contains the ID, revision or product version, and requirement anchor. Offer a raw Markdown view. Compare any two revisions with author, date, and approval decision.

Each atomic requirement has its own ID and one owning spec. Legacy IDs such as `DV-UI-01` remain valid. Moving a requirement preserves its ID. Splitting one archives the original and links it to each successor. Approving a parent never automatically approves its children.

## REQ-DOC-003 — Link related product information

Create each typed relationship once. Both ends show the same link, source, and scope. Flag missing or inaccessible references so readers can identify gaps.

| Source | Relationship | Target |
|---|---|---|
| Spec | Refines, supplements, or constrains | Spec |
| Requirement | Addresses | Cross-cutting concern such as availability or usability |
| Block | Implements | Spec or requirement |
| Interface | Expresses | Requirement or constraint |
| Decision or detailed design | Explains or details | Block, interface, or requirement |
| Ticket | Changes | Spec, requirement, block, or interface |
| Commit | References | Multiple specs, tickets, and requirements |
| Test definition | Verifies | One or more requirements |
| Test run | Provides evidence for | Test, code revision, and documentation revision |
| Published version | Includes | Exact revisions, shipped tickets, and evidence |

The panel distinguishes direct links from links through children. **Include descendants** counts each ticket, commit, and test once by ID. Document hierarchy does not establish execution dependencies.

## REQ-DOC-004 — Revise approved documentation

A ticket records proposed additions, changes, and removals under `changes/` or in its branch diff. Flag proposals that modify the same requirement from a common base before merging. Let readers switch between the approved version and the proposal. An agent documents the change and its impact. A reviewer approves the diff. Preserve the reviewed base, IDs, and historical relationships.
