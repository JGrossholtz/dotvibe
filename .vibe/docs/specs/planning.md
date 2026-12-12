---
id: SPEC-PLAN-001
parent: SPEC-DV-001
title: Ticket planning
revision: 2
status: draft
locale: en-US
---

# Ticket planning

The spec agent can clarify a request and propose a breakdown. The team decides which tasks to create. **Planning** shows which tickets can start and what blocks the rest.

## REQ-PLAN-001 — Define specs from Knowledge

The viewer discovers actions in approved Markdown files under `.vibe/agents/`. **Knowledge → Specifications → Define** opens an interactive session for the project or a child spec without creating a ticket. The agent reads global instructions, relevant documents, and the code it can access. It proposes a diff with stable IDs and links to the affected technical elements. Publishing requires approval.

**Check.** Rejecting the proposal leaves the approved documents and source code unchanged.

## REQ-PLAN-002 — Turn a request into an epic

At the Spec stage, the agent can keep a single task or propose changing its `kind` from `task` to `epic`. The ID, type, attachments, discussion, and requirements stay intact. Each proposed child has a goal, acceptance criteria, a type, and an editable target version that defaults to its parent's target, if any.

**Check.** Once approved, the epic tracks child progress and version differences without launching duplicate work. Deferring a child prevents automatic closure of the original scope.

## REQ-PLAN-003 — Model hierarchy and dependencies separately

`parent` links a ticket to at most one epic. `depends_on` lists prerequisites, including tickets in other epics. Reject unknown references, cycles in either graph, and indirect deadlocks involving a parent waiting for its children. Siblings can run in any order unless dependencies say otherwise.

```mermaid
flowchart TD
    A["DV-043 · API contract"] --> B["DV-044 · Server"]
    A --> C["DV-045 · Client"]
    B --> D["DV-046 · Integration tests"]
    C --> D
```

**Check.** Once the contract is integrated, server and client work can start in parallel. Adding DV-046 as a prerequisite of DV-043 fails and displays the cycle.

## REQ-PLAN-004 — Approve a plan in one operation

The viewer and CLI show the same editable proposal. Before human approval, the engine checks the ticket revision, graphs, workflows, versions, and applicable repository restrictions. It records the parent conversion, children, and links together in the knowledge base. The plan ID prevents duplicate creation on retry. Branch and PR creation can resume independently.

**Check.** A stale ticket revision creates no children. Replaying an approved plan returns the original IDs.

## REQ-PLAN-005 — Select a workflow by ticket type

The type registry maps each `type` to a default workflow. The form shows the selected workflow and the ticket pins its revision. Changing type midstream requires an explicit migration. An `event` column can filter by `target_version` independently of the Git target branch.

**Check.** A bug goes through Reproduction and a feature through Design. An event targeting `VER-210` leaves other versions waiting.

## REQ-PLAN-006 — Isolate work and verify prerequisites

Each coding task gets a dedicated branch and worktree on demand. Successive agents reuse them. In External Git mode, the daemon prepares a second worktree for documentation. Before starting, it refreshes the remote target and verifies that it contains each prerequisite's integrated commit. For documentation prerequisites, it checks the approved revision. A partial merge or incompatible branch blocks the task.

**Check.** DV-044 and DV-045 use separate directories. DV-046 waits for both merges and starts from a base containing both. Cleanup preserves uncommitted changes.
