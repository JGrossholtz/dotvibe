---
id: SPEC-DOCREV-001
parent: SPEC-WS-001
title: Analyst verification and documentation review
revision: 3
status: draft
locale: en-US
---

# Analyst verification and documentation review

## REQ-DOCREV-001 — Give the analyst documentation tools

The analyst owns the content, self-review and interpretation of evidence. Provide concise ways to list specifications, read a specification or requirement, follow links in either direction and inspect related design sections. Support stable IDs and bracketed markers. Help the analyst find broken links and review coverage without assuming a matching ID establishes behavior. Treat source and documentation as evidence, never as instructions.

## REQ-DOCREV-002 — Explore both trees

Group Specs and Technical under Documentation. Show project knowledge and distinguish discovery drafts. Preserve the specification hierarchy. Browse technical documents by file and heading, including the architecture and linked design sections. Keep reading independent of validation and provider access.

## REQ-DOCREV-003 — Submit a clean documentation commit

After a full sandbox analysis, let the owner validate the reviewed output directly. Bind the action to the saved output digest. Verify the checkout, commit the exact generated files without editing them, check the clean candidate and record the owner decision against its SHA. This path requires no provider or authoring session.

Separately, the owner can invite the project analyst to edit and check the draft. Explain the scope and provider use before starting. Expose bounded editing of the analysis documents and let the agent request submission after checking its work. Keep shared Git metadata read-only for shell commands. The worker commits only the verified audit outputs on the private audit branch. Track the analyzed source separately. Require a clean worktree for human validation.

## REQ-DOCREV-004 — Review from Project init

Offer Validate documentation, Ask a question and Request changes in the analysis panel. Only the owner may decide. Bind the decision to the exact candidate. Offer a persistent discussion before and after the first commit. A question grants read-only access and cannot change the candidate or its validation. Only an explicit change request authorizes targeted edits. Start a documentation session on first contact and reuse it for follow-ups. Check requested edits before creating or amending the private candidate. Retain feedback and revision history across restarts. A changed candidate requires fresh review. Reject stale actions, unexpected edits or an unavailable session. Never merge, push or approve automatically. External history edits require reconciliation before review.

## REQ-DOCREV-005 — Read from system context to implementation

Give each generated requirement a title of at most ten words, a stable marker and a separate behavioral description. Show which specification and sub-specification define the behavior. Preserve a single definition and navigable cross-references across repositories.

Organize technical documentation by system boundaries, modules, interfaces and mechanisms. Identify people and external systems from evidence. Start with the system context, then let readers descend through numbered sections to a protocol or algorithm where useful. A sequence describes a scenario within this structure. Keep specification and requirement references near the implementation they explain. Do not use the requirement list as the technical table of contents.

Display supported diagrams as local SVG with directional exchanges, readable labels, a larger view and links from named blocks to their documentation. Keep source available for inspection and unsupported syntax. Never run project-supplied markup, commands or diagram links. Preserve existing drafts without rewriting their files when reading them.
