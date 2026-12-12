# dotvibe system architecture

Design 0.4 · December 12, 2026 · Proposed architecture

## 1. Overview

Each developer machine runs a daemon that serves the local viewer and launches agents. A machine that can run assigned work is a **worker**. Git stores durable project records. Teams can share them through GitHub. One developer can work locally without a hosted service.

A future web or mobile viewer can read published state from GitHub. An optional relay can carry authorized live events and commands. The canonical project files stay in the knowledge root.

See the [flow diagrams](flows.md) and [component catalog](catalog.md).

## 2. Components

| Component | Responsibility | Main interfaces |
|---|---|---|
| CLI and setup | Initialize, join, diagnose and start projects. Expose commands to people and agents. | OS, daemon API |
| Viewer | Show backlog, Kanban, conversations, documentation and settings. Edit workflows. | Local HTTP API and event stream |
| Daemon API | Authenticate clients, check commands and publish events. | Viewer, CLI, optional future MCP adapter |
| Project manager | Bind source and knowledge roots, storage modes and configuration. | Storage, workspace manager |
| Knowledge store | Read and write tickets, messages, documents, prompts and manifests. | Filesystem, Git, local transactions |
| Workflow engine | Evaluate stage transitions, release rules, gates and results against the pinned workflow. | Tickets, scheduler, GitHub |
| Scheduler and worker manager | Discover capabilities, order eligible work and limit local concurrency. | Runtime store, runners |
| Workspace manager | Manage clones, remote bases, branches, worktrees, isolation and cleanup. | Git CLI |
| Context builder | Select relevant documents, instructions and ticket history for the run. | Knowledge store, runners |
| Agent runner | Adapt headless CLIs and interactive sessions. Normalize events and apply restrictions. | Local processes, optional SDK |
| GitHub adapter | Synchronize branches, pull requests, assignees, reviews, checks and statuses. | GitHub API, Git |
| Artifact manager | Ingest, hash, retain, serve and purge files outside Git. Store manifest entries. | Knowledge store, optional external storage |
| Runtime store | Persist local sessions, logs, run IDs, checkpoints, locks and cache. | Proposed local SQLite database |
| Optional future relay | Handle presence, authorized commands and remote event streams. | Outbound worker connection |

The proposed stack uses TypeScript, Node.js, React, Vite, HTTP with WebSocket or server-sent events, the Git CLI, Octokit or `gh`, and SQLite. A cross-platform npm package would bundle the viewer with the daemon. The proposed executable is `dotvibe`. Verify naming before publication and consider `vibe` as a short alias.

## 3. Project records

Paths below are relative to the knowledge root, normally `.vibe/` in Embedded and External Git modes.

| Path | Contents |
|---|---|
| `project.yaml`, `workflow.yaml`, `ticket-types.yaml` | Project settings, workflow and type routing |
| `workflows/prototype.yaml` | Manual prototype stages and integration handoff |
| `translations/<locale>/specs/<id>.md` | Future translations linked to English source revisions |
| `planning/backlog.yaml` | Shared version order, numeric ticket ranks and ordered Immediate queue |
| `releases/<id>.yaml` | Editable release plan and deliverables |
| `releases/<id>/manifest.yaml` | Immutable published release record |
| `trace/commits/<repo>/<oid>.yaml` | Optional mappings for integrated commits and trace corrections |
| `AGENTS.md` | Global project instructions |
| `agents/experts/` | Specialist instructions and reviewed knowledge notes, separate from private runner state |
| `agents/index.yaml` | Named runner profiles. Agents can be reused across multiple stages. |
| `agents/*.agent.md` | Ticket, workflow, spec, architecture, design, development, test, validation and deployment instructions |
| `docs/specs/`, `docs/arch/`, `docs/detailed_design/` | Product behavior, architecture and detailed design |
| `docs/arch/model/architecture.yaml` | Editable component and interface model |
| `tests/unit/`, `tests/agentic/`, `tests/manual/` | Test definitions and references |
| `tickets/<id>/ticket.md` | Ticket metadata, current stage, links and description |
| `tickets/<id>/messages/<message-id>.md` | One immutable message per file |
| `tickets/<id>/artifacts/manifest.yaml` | Evidence references, hashes and retention dates |
| `templates/` | Reusable document and ticket templates |

A ticket keeps one path across workflow stages. Its front matter records stage changes. Separate message files reduce Git append conflicts. In distributed creation, pair short display numbers with collision-resistant identities such as UUIDs or ULIDs.

The local registry contains `worker.yaml`, `projects.yaml`, cache, `runtime.sqlite`, logs, repositories and workspaces. Use provider authentication and the OS secret store. Keep absolute machine paths local. Shared records refer to logical project and repository IDs.

## 4. Storage modes

| Mode | Source | Knowledge | Coordination |
|---|---|---|---|
| Embedded | Code repository | `.vibe/` in that repository | One branch and PR can contain code, specs and tests. |
| External Git | Independent code repository | `.vibe/` in a second repository | Independent worktrees and linked PRs. No submodule required. |
| External Local | Code repository | User directory with optional local Git | Local tickets stay on the worker. A code PR is still possible. |

In Embedded mode, active tickets may live only on work branches. The viewer combines dotvibe branches, PRs and merged records, including records absent from `main`. In External Git mode, the knowledge branch can start with the ticket. A code PR waits for a meaningful source diff. The daemon resolves both roots and the workflow revision, then gives the agent the allowed paths.

A source target such as `release/2.1` can differ from the default branch. The proposed External Git mapping explicitly identifies the corresponding knowledge branch. Ambiguity blocks setup. Create worktrees from verified, refreshed references. Preserve uncommitted changes in the original checkout.

## 5. Sources of truth

| Data | Authority |
|---|---|
| Specs, architecture, detailed design, tests and instructions | Knowledge repository or local directory |
| Ticket, stage, business events and results | Ticket Markdown, messages and referenced artifacts |
| Plan and backlog order | Release files, ticket target versions and shared backlog order |
| Remote branches, PRs, reviews and checks | GitHub and verified Git refs |
| Human assignees | The designated linked GitHub record when configured. Otherwise the ticket's stable `assignees` references. |
| Worker identity and capabilities | Local `worker.yaml` and capability checks |
| Active runs, process state, logs and local locks | Local runtime with optional remote projection |
| Last published agent state | Timestamped checkpoint and GitHub status or check when enabled |
| Authority to execute | Explicit worker selection in the first collaborative release. Distributed coordination remains an open design question. |

Use conditional polling, rate-limit backoff and visible timestamps for stale records. Keep process-level events local. At a handoff, publish a durable checkpoint before another worker can start. The adapter can use a commit status first and support check runs where the GitHub App has the required access.

**My tickets** compares the current stable identity with the authoritative assignee list. Show missing identity or stale sync explicitly. A local reference such as `local:julien` supports personal filtering before a PR exists. This reference grants no access. Native user accounts, teams, roles, delegation and permission administration are required in R2. Existing OS, repository, runner and human review controls apply from the start.

## 6. Scheduling and concurrency

Each machine enforces a local mutex. The scheduler checks the explicit worker, resources, dependencies, stage and required evidence. When a slot opens it scans the **Immediate** queue, then groups in `version_order` and tickets by rank. Skip blocked work with a reason. Keep the current run active. A personal filter changes only the display. Manual prototypes and tracking epics never start automatically.

A human assignee owns the task. The independently selected worker runs it. Neither a Git branch nor an assignee provides a distributed lock. Two workers changing the assignment concurrently can still race. Require an explicit transfer, a published checkpoint and confirmation that the old run stopped. Refresh remote heads before pushing and reject divergence.

Future options include atomic Git ref updates with expected values or a scheduler using self-hosted GitHub Actions runners. Validate acquisition, release, expiration, network partitions and fencing. An expired lease alone cannot prevent an old worker from publishing. Control push credentials accordingly. Always recheck relevant revisions, reviews and checks before merge or deployment.

## 7. Pull requests and spec-driven development

Embedded changes can keep code, specs, tests and evidence references in one PR. External Git links two PRs and records both approved commit IDs. Cross-repository merges have no shared transaction. A proposed sequence approves both heads, merges code with deployment held, merges knowledge, reconciles the integrated commits, then permits deployment. Confirm that existing CI actually honors that hold. If one side fails, expose `merge_pending`, resume without repeating successful work and renew review after relevant changes.

Provisioning a ticket, branch, worktree and PR takes several recoverable steps. Assign a correlation ID to each resource. Record `provisioning_failed` on error, discover previously created resources on retry and avoid artificial commits solely to open a draft PR.

The [manual prototype](../specs/prototyping.md) starts without a PR or automatic agent. A developer can propose a spec independently of the code, abandon the trial while retaining its worktree, or prepare selected changes for integration. Only a reviewed candidate that meets the applicable checks can merge. A release manifest establishes delivery.

## 8. Execution and access boundaries

The initial runner candidates are `codex exec --json` and `claude -p --output-format stream-json --verbose`. Doctor must verify the installed options and capabilities, including resume, image input, approvals and event streaming. Configure tool, directory and sandbox limits explicitly. Avoid unrestricted access by default. Interactive work opens the native session in the project or ticket context. Future adapters may use Codex App Server or the Claude Agent SDK. T3 is optional.

Agent instructions describe a task. The daemon, runner and OS enforce access. Reject a run when the selected runner cannot enforce its policy. Require review before executing new workflow scripts or agent definitions from an untrusted branch. Give agents relevant documents, the ticket and their assignment. Keep secrets and human approval authority separate.

The [context policy](../specs/context.md) separates workflow stages from agent sessions. Resume a compatible implementation session when returning from a failed test. Give independent review a fresh, restricted context. Store a durable handoff at stage boundaries and keep runner handles private to the worker.

The [artifact manager](../specs/artifacts.md) retains files outside Git on the worker until a configured deadline. Results refer to evidence by ID. The viewer and agents share one access check. Remote publication requires explicit scope and duration. Execution logs stay private.

## 9. Remote access and localization

The same frontend can run locally or on a server using a versioned event protocol. A future relay would use TLS, authenticated identities, outbound worker connections, project and ticket scopes, and payload filtering. Mobile clients can read published state from GitHub. Live views require a reachable worker. Git synchronization continues during a relay outage.

US English (`en-US`) is the source language. Stable message keys select UI strings. Translations record their source document ID and revision. Missing, unapproved or stale document translations fall back to the current source, with an explicit notice. Local formatting never changes machine-readable timestamps, IDs, event names or workflow decisions.

## 10. Knowledge and project management

The [catalog](catalog.md) groups the system into four top-level blocks. The API exposes separate trees for specs, components and tickets, plus cross-links. Ticket dependencies form a directed acyclic graph. Component communications may form cycles. All views share the same project and revision context.

Release management separates the editable plan from the published manifest. A scheduler produces event occurrences, the workflow engine decides transitions and the runner carries out reserved actions. The index can reconstruct links and evidence from documents, Git references and reports. Recover in-flight commands and locks from a separate operational journal. If the journal is lost, reconcile before retrying.

[Contracts, data model and recovery rules](../detailed_design/integration.md)

## Worktree continuity and experts

The [context registry](../detailed_design/context-registry.md) maps stable project conversations to verified worker-local sessions. Expert requests use a separate read-only context. The caller retains its worktree and conversation.
