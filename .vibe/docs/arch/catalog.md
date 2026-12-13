# ARCH-DV-001 · Architecture catalog

This design snapshot follows the [editable block model](model/architecture.yaml). Each arrow points from the caller to the receiver. Proposed paths describe the target software. The bootstrap tools live under `tools/` and `demo/`.

## Project boundary

```mermaid
flowchart TD
    UI["Viewer and CLI"] -->|"IF-01, IF-07, IF-08 · HTTP"| D["Local daemon"]
    D -->|"IF-02 · Git and HTTPS"| G["Git and GitHub"]
    D -->|"IF-03 · Processes"| A["Agents and tools"]
```

## Inside the daemon

```mermaid
flowchart TD
    UI["Viewer and CLI"] -->|"IF-01, IF-07, IF-08"| API["Local API"]
    API -->|"IF-04 · Event window"| M["Workflow engine"]
    M -->|"IF-05 · Evidence"| T["Knowledge index"]
    M -->|"IF-06 · Reserved work"| R["Local runner"]
    T -->|"IF-02"| G["Git and GitHub"]
    R -->|"IF-03"| A["Agents and tools"]
```

## Components

### BLK-UI · Viewer and CLI

Both clients read the same records. The viewer shows diagrams, conversations, evidence and a personal view of the shared backlog. People and agents submit commands through the same verified interface. US English is the source language for labels and documentation.

| Property | Value |
|---|---|
| Parent | Project |
| Proposed location | apps/viewer, apps/cli |
| Aspects | Usability, Accessibility, Localization |
| Contracts | IF-01, IF-07, IF-08 |
| Specifications | [SPEC-UI-001](../specs/viewer.md) · [SPEC-DOC-001](../specs/documentation.md) · [SPEC-BLG-001](../specs/backlog.md) · [SPEC-I18N-001](../specs/localization.md) · [SPEC-ROAD-001](../specs/roadmap.md) · [SPEC-AGP-001](../specs/agent-profiles.md) · [SPEC-CHAT-001](../specs/dialogue.md) |
| Requirements | DV-UI-02, REQ-DOC-002, REQ-DOC-003, REQ-DOC-004, REQ-BLG-001, REQ-BLG-004, REQ-I18N-001, REQ-I18N-002, REQ-ROAD-002, REQ-AGP-001, REQ-AGP-002, REQ-CHAT-001, REQ-CHAT-005 |

### BLK-CORE · Local daemon

Each machine runs a daemon that prepares workspaces, applies project rules and executes local commands. Four internal blocks handle requests, workflow decisions, evidence and execution.

| Property | Value |
|---|---|
| Parent | Project |
| Proposed location | apps/daemon |
| Aspects | Concurrency, Recovery |
| Contracts | IF-01, IF-02, IF-03, IF-04, IF-05, IF-06, IF-07, IF-08 |
| Specifications | [SPEC-DV-001](../specs/product.md) · [SPEC-PLAN-001](../specs/planning.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-SELF-001](../specs/self-hosting.md) |
| Requirements | DV-WRK-02, REQ-PLAN-006, REQ-PROTO-001, REQ-SELF-001 |

### BLK-GIT · Git and GitHub

Git tracks software and document revisions. The GitHub adapter reads pull requests, assignees, reviews and checks. External Local keeps project knowledge on the computer. During outages the viewer shows when it last refreshed the data.

| Property | Value |
|---|---|
| Parent | Project |
| Proposed location | External dependency |
| Aspects | Integrity, History |
| Contracts | IF-02 |
| Specifications | [SPEC-TRC-001](../specs/traceability.md) · [SPEC-REL-001](../specs/versions.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-WTC-001](../specs/worktree-context.md) |
| Requirements | REQ-TRC-003, REQ-REL-004, REQ-PROTO-006, REQ-WTC-001, REQ-WTC-002 |

### BLK-AGENT · Agents and tools

Codex, Claude Code or a script runs with the access granted for the task and returns observations and artifacts. The workflow engine validates transitions. A developer can explicitly request an interactive session during a manual prototype.

| Property | Value |
|---|---|
| Parent | Project |
| Proposed location | External processes |
| Aspects | Isolation, Access |
| Contracts | IF-03 |
| Specifications | [SPEC-DV-001](../specs/product.md) · [SPEC-PLAN-001](../specs/planning.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-EXP-001](../specs/experts.md) |
| Requirements | DV-AGT-01, REQ-PLAN-006, REQ-PROTO-003, REQ-EXP-001, REQ-EXP-002, REQ-EXP-003, REQ-EXP-004 |

### BLK-API · Local API

A common entry point verifies the caller, project scope and expected revision. It returns actionable errors to the viewer and agent tools. Scheduled commands carry a separate identity.

| Property | Value |
|---|---|
| Parent | BLK-CORE |
| Proposed location | apps/daemon/api |
| Aspects | Access, Accessibility |
| Contracts | IF-01, IF-04, IF-07, IF-08 |
| Specifications | [SPEC-DV-001](../specs/product.md) · [SPEC-UI-001](../specs/viewer.md) · [SPEC-EVT-001](../specs/events.md) · [SPEC-BLG-001](../specs/backlog.md) · [SPEC-EXP-001](../specs/experts.md) · [SPEC-CHAT-001](../specs/dialogue.md) |
| Requirements | REQ-EVT-003, DV-NFR-03, REQ-BLG-004, REQ-EXP-002, REQ-EXP-003, REQ-CHAT-002, REQ-CHAT-003 |

### BLK-WF · Workflow engine

The engine evaluates dependencies, time windows, target releases, backlog order and evidence. It records why it skipped a ticket, reserves eligible work and starts only the actions in the pinned workflow. Manual prototypes require an explicit decision.

| Property | Value |
|---|---|
| Parent | BLK-CORE |
| Proposed location | packages/workflow |
| Aspects | Concurrency, Scheduling |
| Contracts | IF-04, IF-05, IF-06 |
| Specifications | [SPEC-EVT-001](../specs/events.md) · [SPEC-REL-001](../specs/versions.md) · [SPEC-PLAN-001](../specs/planning.md) · [SPEC-BLG-001](../specs/backlog.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-AGP-001](../specs/agent-profiles.md) |
| Requirements | REQ-EVT-002, REQ-EVT-005, REQ-REL-002, REQ-PLAN-003, REQ-BLG-002, REQ-BLG-003, REQ-BLG-005, REQ-BLG-006, REQ-PROTO-006, REQ-AGP-003, REQ-AGP-004 |

### BLK-TRACE · Document index

The index resolves IDs, stores links in both directions and reconstructs views for each release. It distinguishes current records from historical revisions, proposed changes and stale data. Translations refer to the same source IDs and record the source revision.

| Property | Value |
|---|---|
| Parent | BLK-CORE |
| Proposed location | packages/traceability |
| Aspects | Integrity, Freshness, Localization |
| Contracts | IF-02, IF-05 |
| Specifications | [SPEC-DOC-001](../specs/documentation.md) · [SPEC-TRC-001](../specs/traceability.md) · [SPEC-ARC-001](../specs/architecture-view.md) · [SPEC-I18N-001](../specs/localization.md) · [SPEC-PROTO-001](../specs/prototyping.md) |
| Requirements | REQ-DOC-003, REQ-DOC-004, REQ-TRC-001, REQ-TRC-004, REQ-ARC-003, REQ-I18N-002, REQ-I18N-003, REQ-PROTO-004 |

### BLK-RUN · Local runner

The runner selects a worktree, gathers context and starts authorized processes for reserved work. It collects media before cleanup and oversees local cache access and expiration. A prototype keeps its worktree until the developer explicitly requests cleanup.

| Property | Value |
|---|---|
| Parent | BLK-CORE |
| Proposed location | packages/runner |
| Aspects | Isolation, Recovery |
| Contracts | IF-03, IF-06 |
| Specifications | [SPEC-PLAN-001](../specs/planning.md) · [SPEC-EVT-001](../specs/events.md) · [SPEC-ART-001](../specs/artifacts.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-CTX-001](../specs/context.md) · [SPEC-WTC-001](../specs/worktree-context.md) · [SPEC-EXP-001](../specs/experts.md) · [SPEC-CHAT-001](../specs/dialogue.md) |
| Requirements | REQ-PLAN-006, REQ-EVT-005, REQ-ART-002, REQ-PROTO-002, REQ-PROTO-005, REQ-CTX-001, REQ-CTX-002, REQ-CTX-003, REQ-WTC-001, REQ-WTC-002, REQ-WTC-003, REQ-EXP-002, REQ-EXP-005, REQ-CHAT-004 |

## Interfaces

See the [integration contract](../detailed_design/integration.md), [session policy](../detailed_design/session-policy.md) and [workflow diagrams](flows.md).

### IF-01 · Project commands

Clients can preview an event, [a switch to prototyping](../detailed_design/contracts.md#switch-an-existing-ticket-to-prototyping), a [workflow publication or a ticket migration](../detailed_design/contracts.md#publish-a-workflow-and-migrate-a-ticket). Confirmation binds the reviewed revision.

| Property | Value |
|---|---|
| Caller → receiver | BLK-UI → BLK-API |
| Transport | HTTP and JSON · v1 |
| Operation | `POST /v1/events/preview or /v1/events/trigger, GET /v1/workflow, POST /v1/workflow/drafts or /v1/workflow/validate, POST /v1/tickets/{id}/transition-requests, GET or POST /v1/tickets/{id}/migration, /v1/workflow/publish or /v1/tickets/{id}/workflow-migration` |
| Request | Events use projectId, workflowRevision, stageId and selection. Drafts use a graph or profile edit. Import checks use original JSON. Abandonment requires a reason. Publication and migration use an action and a ticket ID for migrations. Each write binds a request ID and preview fingerprint. |
| Response | Events return eligible tickets, exclusions, revisions and preview ID. Workflow commands return a checked graph, editor state, a comparison or a receipt. |
| Failure modes | 403 for denied access, 409 for a changed selection. Repeat the preview after a conflict. |
| Policy | Authorized local session. Allow 5 seconds. Check the command ID before retrying an uncertain submission. |
| Specifications | [SPEC-UI-001](../specs/viewer.md) · [SPEC-EVT-001](../specs/events.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-AGP-001](../specs/agent-profiles.md) · [SPEC-DV-001](../specs/product.md) |
| Requirements | REQ-EVT-003, REQ-PROTO-001, REQ-PROTO-003, REQ-AGP-003, REQ-AGP-004, DV-FLOW-06, REQ-GRAPH-001, REQ-GRAPH-002, REQ-GRAPH-003, REQ-GRAPH-004, REQ-GRAPH-005, DV-FLOW-04, DV-FLOW-05 |
| Tests | MT-EVT-003, MT-PROTO-006, MT-AGP-003, MT-AGP-004, MT-GRAPH-001, MT-GRAPH-002, MT-GRAPH-003, MT-GRAPH-004, MT-GRAPH-005 |

### IF-02 · Revisions and evidence

The adapter reads commits, pull requests and document revisions. It preserves repeated fields and resolves links to both the source commit and its integrated counterpart.

| Property | Value |
|---|---|
| Caller → receiver | BLK-TRACE → BLK-GIT |
| Transport | Git CLI and HTTPS · v1 |
| Operation | `readRevision(repositoryId, oid)` |
| Request | Repository ID, full Git object ID and read access |
| Response | Revision, parents, references, provenance and read timestamp |
| Failure modes | If the repository is unavailable or the object is missing, keep the previous index and display a warning. |
| Policy | Read-only access. Allow 30 seconds. Back off between retries for transient errors. |
| Specifications | [SPEC-TRC-001](../specs/traceability.md) · [SPEC-REL-001](../specs/versions.md) |
| Requirements | REQ-TRC-001, REQ-TRC-003 |
| Tests | UT-TRC-001, MT-TRC-002 |

### IF-03 · Work session

The runner normalizes provider events when available. Native interactive sessions may expose only part of the stream.

| Property | Value |
|---|---|
| Caller → receiver | BLK-RUN → BLK-AGENT |
| Transport | Local process with JSONL or a local terminal · v1 |
| Operation | `start(context), events(runId) and supervised terminal attachment` |
| Request | Run ID, worktree, assignment, allowed operations and revisions |
| Response | Ordered events, outcome and artifact manifest |
| Failure modes | Pause and explain a missing executable, unenforceable restriction, process interruption or malformed output. |
| Policy | Selected worker only. Apply profile timeouts to automation. Reserve the workspace through native exit and explicit return. |
| Specifications | [SPEC-DV-001](../specs/product.md) · [SPEC-PLAN-001](../specs/planning.md) · [SPEC-TRC-001](../specs/traceability.md) · [SPEC-ART-001](../specs/artifacts.md) · [SPEC-PROTO-001](../specs/prototyping.md) · [SPEC-CTX-001](../specs/context.md) |
| Requirements | REQ-PLAN-006, DV-AGT-02, DV-AGT-03, DV-AGT-04, DV-UI-03, REQ-ART-001, REQ-PROTO-003, REQ-CTX-002 |
| Tests | AT-07, AT-08, AT-12, MT-PLAN-002, MT-ART-001, MT-PROTO-002, MT-CTX-002 |

### IF-04 · Evaluate an event

The engine receives a timestamped occurrence and decides which tickets may advance. It applies the target version filter before reserving work. Approval opens the next stage.

| Property | Value |
|---|---|
| Caller → receiver | BLK-API → BLK-WF |
| Transport | TypeScript call · v1 |
| Operation | `evaluateOccurrence(command)` |
| Request | occurrenceId, workflowRevision, stageId, targetVersion, entryIds, actor and UTC time |
| Response | One decision per ticket including status, reason, destination and new revision |
| Failure modes | Stale scope, unmet dependency or previously processed event. Return the original result for an identical retry. |
| Policy | Designated clock or authorized operator. Allow 2 seconds per batch. Retry with the same ID. |
| Specifications | [SPEC-EVT-001](../specs/events.md) · [SPEC-REL-001](../specs/versions.md) |
| Requirements | REQ-EVT-002, REQ-REL-002 |
| Tests | UT-EVT-001, MT-REL-001 |

### IF-05 · Evidence status

The engine checks eligibility against active requirements, the exact revisions tested and the corresponding approvals.

| Property | Value |
|---|---|
| Caller → receiver | BLK-WF → BLK-TRACE |
| Transport | Local query · v1 |
| Operation | `evidenceFor(candidateId, requirements)` |
| Request | Candidate ID, code and knowledge revisions, requirement list |
| Response | Status and reasons for each requirement, sources, missing tests and required reruns |
| Failure modes | Keep the check pending when evidence is unavailable or expired. |
| Policy | Authorized local read. Allow 2 seconds. Rebuild the index if its inputs have changed. |
| Specifications | [SPEC-TRC-001](../specs/traceability.md) · [SPEC-REL-001](../specs/versions.md) |
| Requirements | REQ-TRC-005, REQ-REL-003 |
| Tests | MT-TRC-003, MT-REL-002 |

### IF-06 · Reserved work

Only executable stages may enqueue work. A single local transaction reserves it and writes the queue entry. The scheduler skips manual prototypes even when marked Immediate.

| Property | Value |
|---|---|
| Caller → receiver | BLK-WF → BLK-RUN |
| Transport | Persistent local queue · v1 |
| Operation | `enqueue(run)` |
| Request | Stage visit key, ticket, assignment, pinned revisions and worker |
| Response | Unique run ID and pickup status |
| Failure modes | Pause and reconcile if the worker is unavailable or the previous run has an uncertain outcome. |
| Policy | Workflow engine only. Check the queue after 5 seconds without acknowledgment. Reuse the work key. |
| Specifications | [SPEC-EVT-001](../specs/events.md) · [SPEC-PLAN-001](../specs/planning.md) · [SPEC-BLG-001](../specs/backlog.md) |
| Requirements | REQ-EVT-005, REQ-PLAN-006, REQ-BLG-006 |
| Tests | MT-EVT-004, MT-BLG-003 |

### IF-07 · Documentation review

Inspect typed links and compare a proposed revision with its reviewed base. Preserve each review independently of release.

| Property | Value |
|---|---|
| Caller → receiver | BLK-UI → BLK-API |
| Transport | HTTP and JSON · v1 |
| Operation | [Read related records, preview a draft and inspect or submit a review](../detailed_design/integration.md#documentation-proposals) |
| Request | Ticket, draft and impact with optional finding, evidence and child IDs, or a proposal ID and decision reason. Bind writes to a revision and request ID. |
| Response | Source links, change previews, review status and attributed receipts |
| Failure modes | 403 for denied access and 409 for conflicting or stale input. Recheck the diff before retrying. |
| Policy | Local session, viewer-only decisions. Allow 10 seconds for the CLI and 20 seconds for the viewer. Reuse the original request ID on a retry. |
| Specifications | [SPEC-DOC-001](../specs/documentation.md) · [SPEC-DV-001](../specs/product.md) · [SPEC-PROTO-001](../specs/prototyping.md) |
| Requirements | REQ-DOC-003, REQ-DOC-004, DV-SDD-04, REQ-PROTO-004 |
| Tests | MT-DOC-002, AT-05, MT-PROTO-003 |

### IF-08 · Ticket attachments

Attach a local copy to a message and inspect a verified file by ID on the owning worker.

| Property | Value |
|---|---|
| Caller → receiver | BLK-UI → BLK-API |
| Transport | HTTP with JSON metadata and bounded binary content · v1 |
| Operation | [Attach to a ticket, list references or request verified bytes](../detailed_design/contracts.md#ticket-attachments) |
| Request | Ticket, optional message, format, SHA-256, revision and request ID on upload. Ticket and artifact IDs on read. |
| Response | Attachment receipt, scoped inventory or verified bytes. A video request may select one byte range. |
| Failure modes | 403 for denied access, 409 for conflicting or corrupt references, 410 for expiration and 503 for another worker. |
| Policy | Local session, explicit selection and download. Reuse the request ID for retries. No automatic external transfer. |
| Specifications | [SPEC-DV-001](../specs/product.md) · [SPEC-ART-001](../specs/artifacts.md) |
| Requirements | DV-TKT-03, DV-NFR-06, REQ-ART-002, REQ-ART-003 |
| Tests | AT-04, AT-13, MT-LOT-047 |
