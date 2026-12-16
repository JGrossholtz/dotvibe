---
id: SPEC-WS-001
parent: SPEC-DV-001
title: Ticket workspaces and project discovery
revision: 1
status: draft
locale: en-US
---

# Ticket workspaces and project discovery

The owner selected these defaults for new projects. This specification refines DV-TKT-04, DV-INIT-05, DV-SDD-03 and DV-NFR-02. Existing runs retain their recorded scope until the owner starts a new run.

## REQ-WS-001 — Work in a named checkout

When a ticket leaves Backlog, prepare a dedicated worktree before starting its first agent. Use the ticket title with underscores for spaces. Normalize unsafe characters, disambiguate collisions and preserve the stable ticket identity across retries and title changes. Keep the Git branch name independent. Populate local submodules at the revisions recorded by the parent. Report unavailable source explicitly.

## REQ-WS-002 — Configure the sandbox first

Start project onboarding with the same Sandbox screen available under Agents. Let the owner select directories from the machine PATH and add absolute paths. Store grants locally per project on this worker. Explain the effective permissions before saving. Give each agent the full prepared tree, main Git metadata, project documentation, current ticket materials and a private writable Bubblewrap /tmp. Include the selected command paths in PATH. Keep shared Git metadata read-only and use the worker for commits. A role's write scope and human gates still apply. Keep provider credentials outside the command environment.

## REQ-WS-003 — Give every agent the commit convention

Supply an accessible commit guide by default. Write each commit in the selected project code language. Cover one feature for one reason. Start with a module name, colon, action verb and description within 70 characters total. In separate paragraphs explain why in at most 100 words, then how. Finish with bracketed affected SPEC identifiers, bracketed affected REQ identifiers and a ticket line. Preserve machine-readable IDs across languages.

```text
search: add a specialty filter

Patients need to narrow the results to the care they need.

Filter the result set before pagination and keep the selection in the URL.

[SPEC-0001-SEARCH]
[REQ-0002-SEARCH:FILTER]
ticket: DV-123
```

## REQ-WS-004 — Discover the product from the top down

The initial analyst first maps technical blocks and the main functional requirements using the checkout. For each main requirement identify independently testable child requirements, associated high-level specifications and evidence in source and tests. Extend architecture documentation with UML diagrams, protocols, endpoints, responsibilities and links to the same identifiers. Preserve uncertainty and native tests in place. Keep drafts in the isolated checkout for human review. An empty result must not silently count as a successful consolidation. Expose files from previous steps to the agent in the working directory.
