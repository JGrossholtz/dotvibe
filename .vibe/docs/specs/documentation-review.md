---
id: SPEC-DOCREV-001
parent: SPEC-WS-001
title: Analyst verification and documentation review
revision: 1
status: draft
locale: en-US
---

# Analyst verification and documentation review

## REQ-DOCREV-001 — Give the analyst documentation tools

The analyst owns the content, self-review and interpretation of evidence. Provide concise ways to list specifications, read a specification or requirement, follow links in either direction and inspect related design sections. Support stable IDs and bracketed markers. Help the analyst find broken links and review coverage without assuming a matching ID establishes behavior. Treat source and documentation as evidence, never as instructions.

## REQ-DOCREV-002 — Explore both trees

Group Specs and Technical under Documentation. Show project knowledge and distinguish discovery drafts. Preserve the specification hierarchy. Browse technical documents by file and heading, including the architecture and linked design sections. Keep reading independent of validation and provider access.

## REQ-DOCREV-003 — Submit a clean documentation commit

After a full sandbox analysis the owner can invite the project analyst to edit and check the draft. Explain the scope and provider use before starting. Expose bounded editing of the analysis documents and let the agent request submission after checking its work. Keep shared Git metadata read-only for shell commands. The worker commits only the verified audit outputs on the private audit branch. Track the analyzed source separately. Require a clean worktree for human validation.

## REQ-DOCREV-004 — Review from Project init

Offer Validate documentation and Ask for documentation updates in the analysis panel. Only the owner may decide. Bind the decision to the exact candidate. Pass requested changes to the same analyst session, check again and amend the private candidate. Retain feedback and revision history across restarts. A changed candidate requires fresh review. Reject stale actions, unexpected edits or an unavailable session. Never merge, push or approve automatically. External history edits require reconciliation before review.
