---
id: SPEC-UI-001
parent: SPEC-DV-001
title: Project viewer
revision: 5
locale: en-US
status: draft
---

# dotvibe project viewer

Design 0.7 · December 12, 2026 · Draft · DV-UI, DV-TKT, DV-FLOW, DV-AGT

## 1. Navigation

The sidebar opens Backlog, Kanban, Planning, Releases, Specs, Architecture, Traceability, Agents, and Settings. Keep the project switcher and **+ Task** accessible. The header shows the selected worker, GitHub sync status, and unanswered blocking questions. Timestamp remote data and flag sessions that the current machine cannot observe.

Write the interface and documentation in US English. Follow the [localization plan](localization.md) for message keys, formatting, and future translations. The project’s [own release plan](self-hosting.md) uses the same screens as any other project.

## 2. Backlog, Kanban, and ticket creation

### Backlog

Show **Immediate** first, followed by version groups and **Unscheduled** in the order the team chooses. Drag a group or a ticket, or move it with keyboard controls. Show the next eligible ticket and explain skipped items. In a filtered view, disable reordering until the full group is visible. Moving a ticket to another version leaves its Git destination unchanged.

**Immediate** takes precedence over P0. Keep the ticket’s ordinary priority and place in its group. Show the version on the urgent card and hide its duplicate in the regular list. Restore its rank when the user clears the override. An urgent item cannot interrupt an active run or skip a dependency, review, or event. See [backlog rules](backlog.md).

**My tickets** shows tickets assigned to the current identity, including prototypes without PRs. Use the linked GitHub account when GitHub owns assignment. Otherwise use the configured local reference. Prompt for missing identity and flag stale data. Offer **All** and **Unassigned**. Filtering is personal and leaves the shared order and worker selection unchanged. Built-in account, role, and permission administration is required in R2.

### Kanban

Derive columns from the active workflow. Combine assignment filters with target version, epic, priority, type, stage, status, target branch, worker, pending review, errors, and text search. Show each card’s ID, title, priority, stage, status, agent, model, worker, PR, and last activity. Provide drag and drop and equivalent keyboard actions. If the engine rejects a transition, show the unmet condition and how to resolve it.

### New work

**+ Task** accepts a title, description or prompt, type, priority (P0 through P3), source repository, remote and target branch, workflow, assignee, target version, epic, and dependencies. Show available remote branches. Accept text, images, documents, and video through a picker or drag and drop. Reuse an existing worktree or PR if creation is retried. In External Git mode the knowledge PR may precede the code PR.

**+ Prototype** opens the [manual workflow](prototyping.md). Ask for a title, repository, and starting branch. The version is optional. Show the ticket, isolated directory, branch, and starting commit. Offer **Open folder** and **Copy path**. Starting an experiment leaves agents idle and creates no PR. A developer can propose a spec independently of the code, abandon the trial while retaining its history, reopen it, or prepare selected changes for integration. Review any affected checks before returning to the regular workflow. Keep deletion of files and branches separate from closing a ticket.

## 3. Ticket conversation

The header identifies the ticket, priority, stage, status, source repository, remote target, PR, and worker. The main pane holds the conversation. The context pane holds the linked specs, design, tests, acceptance criteria, branch, commits, artifacts, stage history, diff, checks, reviews, and session details.

For example, DV-042 is a P1 PDF export ticket targeting `origin/release/2.1`. Its status is `waiting_input` in Test. PR #87 is open on a Linux worker.

| Author | Conversation | Evidence |
|---|---|---|
| Developer | Add PDF export using the attached example. | example.pdf, screenshot.png |
| Spec agent | Should the first version use A4 or Letter? | Blocking question |
| Developer | Use A4 for the first version. | Answer linked to the question |
| Development agent | Implemented A4 export. | Commit link |
| Test agent | Case 4 failed. Should a wide table wrap or continue on a second page? | test.xml, repro.mp4, open question |

The composer offers **Attach**, text entry, **Send**, and future dictation. Session controls include **Open Claude Code**, **Open Codex**, **Take over**, and a menu of allowed actions.

Record meaningful messages and events in the thread. Keep raw logs and token streams in a separate view. Each message records author (human, agent, or system), role, timestamp, stage, run, Markdown body, references, and attachments. Show transitions, failures, and approvals. A correction adds a revision or reply and preserves the earlier text.

A blocking question records its ID, optional recipient, text, and expected answer. Link each answer to its question. If the answer affects an approved requirement, propose a reviewable spec diff.

Display images inline, preview video when supported, show text previews, and offer explicit actions to open or download documents. Link files by ID and hash. Explain when the active model needs a summary, extracted frames, or a transcript to process an attachment.

## 4. Working with agents

| Action | Behavior |
|---|---|
| Open a project agent | Choose Claude Code or Codex and a supported model. Open a native interactive session with dotvibe instructions and commands. Ask it to add a review stage, improve test instructions, or create a ticket. |
| Take over | Pause or stop the automated run, verify the workspace has no active writer, preserve changes, and launch the interactive session in the reserved worktree. Link messages and results to the ticket. |
| Return to workflow | Close the interactive session, inspect the workspace, record the outcome, then resume automation or request an allowed transition. Maintain one writer at a time. |
| Native runner permission prompts, exploratory | Adapt the runner’s two-way protocol to show permission requests and send structured prompts. Flag events that native sessions cannot expose. Use the dotvibe CLI to preserve ticket messages. |

## 5. Workflow editor

Select a stage to edit its role, optional **Agent** and **Session** separately. Offer **None** for manual work. List the compatible [reusable profiles](agent-profiles.md) and show other stages using each profile. The [session policy](context.md) determines whether a compatible conversation can continue. Show a preview before changing the shared profile or publishing a workflow revision.

The workflow opens on an editable graph with a stage and transition inspector. Outcomes determine execution order. Each movement updates only the layout. The [standard example](../../workflow.yaml) uses explicit exits and two different terminal resolutions.

## REQ-GRAPH-001 — Create and position stages

Add an independent stage or insert one on an arrow. Insertion retains the original outcome and connects the new stage to the previous destination with its own completion exit. Keep stable IDs when names or positions change. Support manual tasks, agent-assisted work, autonomous work, human gates, actions, events and end points. Provide keyboard equivalents to drag, zoom and pan. A single stage is the entry point.

## REQ-GRAPH-002 — Name the exits

Each directed edge has a source, an outcome unique within the source and one destination. Draw it from the plus on a card or use the inspector. Click an arrow or label to rename, redirect or remove it. Different outcomes can lead to the same destination. Label each path in text, including returns and abandonment. Execution requires an explicit matching outcome. Unknown outcomes pause execution. Never interpret text labels as executable predicates.

## REQ-GRAPH-003 — Model returns and abandonment

A return creates a new visit. Retain the previous decision and invalidate affected evidence. Preserve a compatible implementation session for corrections. Enforce per-stage visit and total transition limits. A loop without a path to an end blocks activation. Pause at the limit for human intervention. Revisiting a stage never undoes external changes automatically.

**Abandoned** and **Done** are distinct terminal resolutions. Abandonment requires an attributed reason in the product and preserves the thread and worktree. It cannot satisfy a delivery dependency. The simulation demonstrates only the route and resolution.

## REQ-GRAPH-004 — Review structural changes

Before deleting a stage, show all incoming and outgoing arrows that will disappear. Do not silently reconnect its neighbors. Require a valid start, unique IDs, valid endpoints, reachability from the start, at least one reachable completion, and routes to an end. Preserve undo and redo for changes to stages, arrows and layout. Draft export may preserve unresolved issues. Activation requires all structural, approval and execution checks.

## REQ-GRAPH-005 — Test a route before publication

Simulate one ticket from the start by choosing an outcome at each step. Display the current visit, history and final resolution or limit. Never launch an agent, invoke a command, approve a gate or write to Git during simulation. Keep the draft and layout together for JSON round trips. Published revisions and running tickets remain unchanged.

### Full product settings

The inspector edits the stable ID, name, description, color, mode, provider, runner, model, supported reasoning effort, instruction files, required capabilities, tool access, work-in-progress limit, timeout, retries, entry and exit actions, exit criteria, and destinations for success, failure, blocking, and rejection. An Event box includes its trigger, time zone, filters, and manual action policy.

Users can add, delete, duplicate, or reorder stages, connect them, edit YAML, or ask an agent for a change. Check for unique IDs, one entry point, valid destinations, reachable completion, bounded loops, required gates, and valid agent references. Warn if no worker has a needed capability. Save a draft, compare the YAML diff, and publish after approval. Keep active tickets on their pinned revision until explicit migration.

## 6. Settings

| Screen | Controls |
|---|---|
| Workflow | Canvas, inspector, YAML, templates, history, and diff |
| Doctor | Git, Node.js, CLI versions, GitHub authentication, repository and branch access, runners, capabilities, and permissions. Confirm fixes and redact secrets from diagnostic exports. |
| Repositories | Storage mode, source and knowledge repositories, remotes, default and target branches, GitHub connection, and access checks |
| Paths | Clones, worktrees, documentation, artifacts, runtime data, logs, executables, read and write tests, and sandbox boundary checks |
| AGENTS.md | Markdown and front matter, agent role, context preview, diff, runner, model, and tool restrictions |
| Worker | Name, ID, detected or declared capabilities, available agents, concurrency limit, and allowed projects |
| Artifacts | Local storage root, retention by purpose, remaining space, alerts, and temporary sharing |
| Integrations | Authentication through official tools, status, GitHub access, artifact sharing policy, and a future relay |

Save shared settings in the knowledge root and machine settings locally. Keep secrets out of Git and hide their values in the viewer. Publish shared Git changes under repository policy.

## 7. Dictation

The microphone fills the message composer with editable text. Users can review, cancel, send, or switch back to the keyboard. Voice conversations with an agent are a separate feature. Avoid reliance on undocumented desktop dictation APIs. See [architecture decisions](../arch/decisions.md) for local and opt-in remote speech recognition options.

## 8. Connected views

| Start | Action | Result |
|---|---|---|
| Releases | Create 2.1, assign tickets, and inspect Friday’s window. | Inspect eligible and blocked tickets, open a blocker, and return to the same selection. |
| Workflow | Add an Event stage and choose a rule, time zone, filter, and authorized trigger. | Preview the next three occurrences when recurring. Review the exact scope of a manual trigger before firing it. |
| Specs | Search for a requirement and select an aspect. | Read the text, breadcrumb, and direct links. Optionally include related child specs. |
| Architecture | Open the daemon and select IF-04. | Read the contract, both endpoints, requirements, and tests. The diagram and list lead to the same records. |
| Traceability | Open the commit shared by DV-042 and DV-043. | View both tickets and specs, read a procedure or report, confirm the tested revision, and return to the commit. |
| Documentation gaps | Choose a missing or outdated item. | Open the affected field, edit it, or ask an agent for a diff. |

The review panel shows test evidence, time until expiration, available actions, and the reason a file is unavailable. Block the affected approval while required evidence is inaccessible. See [artifacts](artifacts.md).

The bundled previews illustrate selected interactions. Full release editing, project file editing, and agent orchestration remain product requirements.

## Ticket discussion

Open the [live clarification example](../../../dotvibe.html#dialogue). Show the unanswered question, a reply composer, an ordinary comment action and a draft of the acceptance criteria. Preserve typed text on updates from other clients. Distinguish local saving, waiting on the agent and waiting for a person. See [SPEC-CHAT-001](dialogue.md).
