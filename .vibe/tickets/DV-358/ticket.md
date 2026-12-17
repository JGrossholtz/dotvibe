---
schema_version: 1
id: DV-358
title: Explore Specs and Technical with a floating documentation assistant
kind: task
type: feature
parent: null
depends_on:
- DV-357
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-DOCREV-001
spec_revisions:
  SPEC-DOCREV-001: 3
requirements:
- REQ-DOCREV-001
- REQ-DOCREV-002
- REQ-DOCREV-004
tests:
- MT-DOCREV-001
deliverable: A verified reading flow and a scope decision for the documentation assistant.
agentic_tests:
- AG-358
execution: investigate
---

# Explore Specs and Technical with a floating documentation assistant

A reader who encounters an unfamiliar rule or diagram wants to locate related material and ask follow-up questions without losing their place. Today the analyst conversation lives in Project init. Make help available during everyday reading, including after documentation validation.

## Proposed extension to SPEC-DOCREV-001

- Offer a discreet floating button or equivalent collapsible entry point on both Specs and Technical. Keep the document readable and restore focus and scroll position when the conversation closes.
- Use one conversational input. A reader can ask a question in natural language without choosing a mode. Show which document, section and draft or project revision provide context.
- Find and explain related specifications, requirements and technical sections across the project. Cite stable IDs or document headings the reader can look up. Say when evidence is missing.
- Preserve the conversation across both views. Follow-up questions can refer to an earlier answer while the visible reading context changes.
- Opening the assistant sends nothing to a provider. Respect project access settings. Exploration stays read-only and never invalidates an existing approval.

## Scope boundary

Readers navigate manually in the first iteration. Automatic opening, scrolling to a result and highlighting it can wait. A future editing flow could propose a diff for explicit approval. Keep the existing Project init correction and validation flow intact.

## Functional check

From a sign-in requirement, ask “Where is session expiry described?” Then switch to Technical and ask “Which module enforces it?” Verify the references against the documents. Collapse the panel and continue reading at the same position. Repeat with an undocumented behavior and check that the assistant acknowledges the gap.
