---
id: SPEC-ARC-001
parent: SPEC-DOC-001
title: Blocks and interfaces
revision: 2
status: draft
locale: en-US
---

# Blocks and interfaces

Which component owns this feature? What does it communicate with? What could break if the contract changes? The architecture map and written descriptions answer these questions using the same model.

## REQ-ARC-001 — Map the software

Show the main blocks, external systems, and directed interactions. Each block has a stable ID, name, responsibility, description, documentation links, code references, and an optional parent. The hierarchy cannot contain cycles. Interactions can cross branches of the hierarchy.

For example, an embedded application might include monitoring, data acquisition, and transport. A sensor driver inside the acquisition block could expose an I²C interface. Blocks require neither a web service nor a dedicated repository.

## REQ-ARC-002 — Explore nested blocks

Select a block to open its details and highlight incoming and outgoing interactions. **Explore** opens its children. Breadcrumbs preserve the return path, version, and filters. When a block collapses, show its children's external links on the visible ancestor. Expand the block to reveal internal interfaces. When several interfaces share a line, show a count that opens the full list.

Box positions belong to the view. Moving a box leaves its parent and contracts unchanged. List mode offers equivalent keyboard navigation. Every description remains readable outside the diagram and the viewer.

## REQ-ARC-003 — Describe interface contracts

Record the interface ID, endpoints, initiator, direction, protocol or mechanism, contract version, operations, and exchanged formats. Explain prerequisites, errors, timeouts, recovery, compatibility, access constraints, and contract tests. Draw the arrow from the initiator to its counterpart. Include the response in the same contract. For notifications, start the arrow at the sender.

Support HTTP APIs, events, local functions, command lines, files, and embedded protocols. Link to existing definitions such as OpenAPI, Protobuf, JSON Schema, or C headers at a specific revision. When available, those definitions govern the technical format. The accompanying text explains intent and constraints.

## REQ-ARC-004 — Check documentation completeness

The **Documentation gaps** report flags blocks lacking a responsibility or description, invalid interface endpoints, contracts missing a schema or documented format, unlinked specs, broken references, missing tests, and revision mismatches. Each row opens the affected record. Authors can mark fields as inapplicable with a reason. Distinguish missing, exempt, proposed, and approved information.

For an incompatible interface change, list direct consumers, linked requirements, active tickets, and tests to rerun. Identify inferred downstream effects as leads for review. Structural checks cannot establish whether the text accurately describes the software binary.

## REQ-ARC-005 — Keep documentation current

From a record, ask an agent to draft a description, import a signature, compare against code, or prepare an impact ticket. Each proposal cites its sources, repository, and observed revision. The diff distinguishes additions, removals, and changes. Reviewers approve changes before they enter the reference documentation.

Diagram rendering, reference checks, and navigation work without agents. Compare two versions by stable ID to identify added, removed, moved, or modified blocks and interfaces.
