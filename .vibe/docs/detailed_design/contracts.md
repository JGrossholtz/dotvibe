# dotvibe daemon contracts

Design 0.4 · December 12, 2026 · Proposed schemas for review

## 1. Project and worker manifests

Shared paths are relative to the appropriate logical root. The local `projects.yaml` maps those roots to clones. Stable IDs survive changes to remote URLs.

```yaml
# .vibe/project.yaml — External Git example
schema_version: 1
id: product-example
name: Example Product
storage: external-git
source:
  id: app
  remote: git@github.com:acme/app.git
  default_branch: main
knowledge:
  remote: git@github.com:acme/app-knowledge.git
  path: .vibe
  default_branch: main
  branch_mapping:
    main: main
    release/2.1: release/2.1
workflow: workflow.yaml
```

Embedded mode uses the same remote for knowledge and source. External Local omits `knowledge.remote` and resolves the knowledge root through the local registry. External setup leaves the source repository configuration intact.

```yaml
# worker.yaml — machine-local configuration
schema_version: 1
id: worker-018f-example
name: Linux test station
max_concurrent_runs: 2
capabilities:
  auto_detect: true
  custom: [yocto, hardware-in-the-loop]
runners:
  codex:
    enabled: true
    executable: "<absolute path to the trusted Codex CLI>"
    models: ["<approved model ID>"]
    allow_network: false
    use_cli_login: false
  claude:
    enabled: true
    executable: claude
```

Discovery checks the executable, authentication, version, model and actual capabilities separately. A declared capability alone cannot authorize a sensitive operation. Keep `repositoryRoot`, `knowledgeRoot`, `workspaceRoot`, `artifactCache`, `logRoot` and executable paths local. Doctor verifies access and security constraints.

## 2. Ticket and conversation

For a broad Spec request, the analyst describes potential ways to split the work, explains which approach it recommends, and calls out prerequisites. The viewer previews proposed child titles, goals, and prerequisites alongside the recommendation. In Print Studio, feedback uses the current Spec session and replaces the draft shown for review. Review opens the editable proposal. Conversion requires a separate explicit decision.

```markdown
---
schema_version: 1
id: DV-042-example-018f
title: Add PDF export
type: feature
kind: task
parent: null
depends_on: []
target_version: VER-210
specs: [SPEC-EXPORT-001]
priority: P1
deadline: "2027-01-03T08:30:00Z"
assignees: [local:julien]
stage: test
status: waiting_input
workflow_revision: <immutable-workflow-revision>
source:
  repository: app
  remote: origin
  target_branch: release/2.1
  work_branch: dotvibe/add-pdf-export
  pull_request: 87
knowledge:
  target_branch: release/2.1
  work_branch: dotvibe/DV-042-example-018f
  pull_request: 12
requirements: [REQ-EXPORT-01]
selected_worker: worker-018f-example
---

# Description
Export the report as a PDF.

# Acceptance criteria

- The A4 export meets REQ-EXPORT-01.
```

Each ticket lives at `tickets/<id>/ticket.md`. A GitHub issue or PR designated as the assignment source owns the human assignee list. When there is no linked assignment source, use stable ticket references such as `local:julien`. During an outage, show the cached GitHub assignment and its age. A selected worker and human assignees have separate responsibilities. Neither value provides distributed locking or grants permissions. Project-managed accounts and roles are a longer-term feature.

For DV-232, use the optional top-level `assignment_source: {kind: github_issue, number: 42}` or `assignment_source: {kind: github_pull_request, number: 87}`. The latter number must match `source.pull_request`. Both use the GitHub.com project selected by the Git alias in `source.remote`. A PR number by itself leaves assignments local. Never replace unknown linked assignments with the local list. The [planning decision](../arch/adr-13-backlog.md) describes the read policy.

The optional `deadline` gives the UTC time for a pending question or review on the ticket. Omit it for an unscheduled decision. The intended respondent remains distinct from the ticket assignees. Each artifact uses its own expiration.

The ticket's `target_version` points to the release plan. The shared `planning/backlog.yaml` owns group order, numeric ranks and an ordered Immediate list. Personal filters leave those values unchanged. A manual prototype uses the same ticket structure, can have a null target version and needs no PR at creation. Keep local worktree paths in the worker registry.

Each immutable `messages/<message-id>.md` includes the author's type and ID, UTC timestamp, stage, `run_id`, message kind, optional `reply_to` and artifact references. Kinds include `message`, `question`, `answer`, `decision`, `result`, `transition` and `handoff`. Link replies by ID and deduplicate by message ID. Use the authoritative local sequence during a live visit and preserve causal links on import. Follow the [dialogue contract](dialogue.md) for cursors, corrections and synchronization. Test results identify the source revision, knowledge revision, command or scenario, verdict and evidence. The daemon writes local changes atomically and reports Git conflicts.

```yaml
# artifacts/manifest.yaml — sample entry
artifacts:
  - id: art-018f-example
    message_id: msg-018f-example
    name: repro.mp4
    media_type: video/mp4
    size_bytes: 4200000
    sha256: <full-sha256>
    storage: worker_local
    worker_id: worker-018f-example
    ticket_id: DV-043
    run_id: run-demo-2
    test_id: MT-REL-001
    purpose: awaiting_human_review
    created_at: "2026-12-11T12:00:00Z"
    expires_at: "2027-01-10T12:00:00Z"
    source_revision: <commit-sha>
    access: authorized_reviewers
```

Check access, hash and expiration before reporting an artifact as available. Mark local-only objects as unsynchronized. A manifest entry alone cannot establish that the payload is accessible.

## 3. Workflow definition

Load the [profile registry](../../agents/index.yaml) once and resolve each optional `agent_id` by stable ID. Pin the registry and workflow revisions before starting work. The extended example reuses the analyst for two steps. The [project workflow](../../workflow.yaml) instead keeps design manual and uses the same developer for implementation and fixes.

```yaml
schema_version: 1
id: extended-sdd-example
version: 1
start: backlog
stages:
  - id: backlog
    mode: manual
    transitions: {start: spec}
  - id: spec
    mode: assisted
    session_policy: fresh
    role: analysis
    agent_id: analyst
    transitions: {completed: design}
    gates: [{type: human_approval, scope: specification}]
  - id: design
    mode: assisted
    role: design
    agent_id: analyst
    session_policy: fresh
    transitions: {completed: dev}
  - id: dev
    mode: autonomous
    session_policy: resume_if_compatible
    role: implementation
    agent_id: developer
    session_group: implementation
    requires: [git]
    transitions: {completed: test, failed: blocked}
  - id: test
    mode: action
    session_policy: none
    action: project.checks
    transitions: {passed: review, failed: dev}
    gates: [{type: required_test_results}]
  - id: review
    mode: assisted
    role: reviewer
    read_only: true
    agent_id: reviewer
    session_policy: fresh_independent
    transitions: {ready: validation, changes_requested: dev}
  - id: validation
    mode: gate
    session_policy: none
    gates: [{type: human_approval, scope: candidate_revisions}]
    transitions: {approved: merge, rejected: dev, revise_spec: spec}
  - id: merge
    mode: action
    action: github.merge
    transitions: {succeeded: deploy, partial: merge_pending, failed: blocked}
  - id: merge_pending
    mode: manual
    transitions: {reconcile: merge}
  - id: deploy
    mode: action
    action: github.deploy
    transitions: {succeeded: done, failed: blocked}
  - id: blocked
    mode: manual
    # Use the audit trail and engine checks to resume at the correct stage.
  - id: done
    terminal: true
retry_policy:
  max_attempts_per_stage: 3
  max_total_transitions: 30
```

This example extends the [bootstrap workflow](../../workflow.yaml) with optional design, automated merge and deployment stages. A failed stage may return for correction even when its success gate is closed. Distinguish infrastructure failures from negative test outcomes. Limit retries and total transitions. Read the target branch from the ticket. Store visual coordinates separately from transition rules. Pin each workflow to a retrievable immutable snapshot and digest.

The optional `session_policy` belongs to the stage. An implementation returning from a failed test can reuse a compatible local session. An independent reviewer starts fresh with restricted context. Manual prototypes open without an agent. The [agent context spec](../specs/context.md) defines session bindings, checkpoints and fallback behavior.

## 4. Agent definition

The registry owns runner settings. The Markdown file owns instructions. Resolve the profile ID and the instruction digest at the pinned revision before a run. The following example illustrates a configured registry entry. The bundled project leaves the runtime fields unset.

```yaml
id: developer
name: Developer
instructions: agents/dev.agent.md
runner: codex
provider: openai
model: default
allowed_roles: [implementation, design, integration]
```

```markdown
---
id: dev
locale: en-US
---

# Mission
Implement the ticket using approved specifications.

# Instructions
- Read AGENTS.md, ticket.agent.md, the ticket and the relevant project documents.
- Submit an explicit proposal before changing an approved requirement.
- Run the available checks and record the results.
- Ask for clarification through dotvibe whenever the requirements are ambiguous.
- Request stage completion with evidence. Leave card movement to the workflow engine.
```

The runner resolves `provider` and `model` against actual support. The daemon enforces access outside the prompt, combining global, ticket-handling and task instructions from an approved snapshot pinned to each run. Treat documentation and media as context data. Never let their contents override the approved instructions.

## 5. CLI for people and agents

DV-206 adds read-only `init` preview, `init --apply` and `doctor`. The report lists the Git root, OS, remote alias, base, intended files and diagnostic codes. Use `--repo` from any project subdirectory. A configured branch takes precedence over the local remote HEAD and current branch. Select a different base on first setup with `--branch`. Use `--remote` when needed. A stored alias avoids persisting credentials from the remote URL. Missing Git, an unresolved branch, a malformed manifest or an inaccessible root blocks setup. A warning keeps local work available. Existing files are never replaced. A failed optional installation leaves initialized files in place.

Only `init --apply --install codex` or `init --apply --install claude` can request a missing runner's global npm installation. Follow the [Codex CLI](https://developers.openai.com/codex/cli/) or [Claude Code setup](https://code.claude.com/docs/en/setup) instructions for alternative installation methods. The CLI uses the user's PATH and home. It never uses an installer command supplied by project files.

Local probes check versions, profiles at `agents/index.yaml` and support for a model selection flag when a model is configured. `doctor --check-auth` checks [Codex login status](https://developers.openai.com/codex/cli/reference/), [Claude auth status](https://code.claude.com/docs/en/cli-reference) and [GitHub account status](https://cli.github.com/manual/gh_auth_status). For recognized GitHub.com targets it can check [repository read access](https://cli.github.com/manual/gh_repo_view). Account output stays private. A configured model or readable repository grants no execution or integration permission. Actual inference requires independent provider tests.

DV-207 adds `--storage embedded|external-git|external-local` and `--knowledge <directory>` at initialization. The external modes require an explicit root on first use. Supply `--project-id` to preserve a known project identity. Existing tickets retain their IDs. New creations allocate independent IDs. A local `projects.yaml` under the selected worker root binds one Git common directory to its authoritative source checkout, knowledge directory and project identity. Preview and Doctor read this registration. Apply creates it under a local lock. CLI calls from linked worktrees follow the primary knowledge root.

For External Git choose `.vibe` in a distinct repository. The active documentation branch maps to the initial source target. Verify it explicitly with `--knowledge-branch`. A detached, switched or mismatched branch blocks writes. External Local uses the selected directory directly without a knowledge remote. Neither mode changes source Git configuration. Conflicting registrations, missing roots or mismatched project IDs require manual reconciliation. Storage migration is outside DV-207. External Git record access does not verify a second worktree for REQ-PLAN-006. Refuse provisioning until both checkouts can be verified.

DV-200 provides `dotvibe ticket create --type prototype --title <title> --branch <local-branch> [--target-version <id>]` and `dotvibe ticket show <id>`. Both accept `--repo <git-root>` (default current directory), `--knowledge <directory>` (default `.vibe` under that root) and `--json`. A successful JSON response is the ticket header. An error exits with status 1 and returns `code` and `message` on stderr.

For an uninitialized local fixture, the source ID defaults to the directory name. A configured manifest supplies `source.id`. Select a local branch explicitly. Only ticket files are created. The built-in manual route starts at `backlog` with `prototype@1`, priority P2, no assignment and a null version unless supplied. Reopening uses the same roots and ticket ID. Creating again expresses a new experiment. Version planning and configurable workflow routing belong to DV-231 and DV-215.

DV-201 adds `dotvibe ticket open <id> [--home <worker-directory>]`. The local result contains `id`, absolute `path`, `branch` and starting `base` object ID. The ticket keeps only the worker ID, branch and base alongside its current stage and status. A private registration under `worktrees/<id>.json` binds it to the common Git directory and this checkout instance. In order of precedence, select the explicit `--home`, `DOTVIBE_HOME`, or the platform default. On Linux, `dotvibe paths --json` returns the layout, project key, config, data, state, cache, runtime and database paths without initializing storage. See [Linux project storage](../specs/linux-storage.md). Other platforms retain the user's `.dotvibe` default.

The first open resolves the exact local branch at that time. A later open verifies the registration without resetting files or following the moving branch. A folder mismatch, missing registration, conflicting assignment, existing branch or uncertain creation requires reconciliation. Inspect the worktree inventory and locate any local edits before rebuilding. Unverified dependencies and remote targets block provisioning. Keep the worker root outside both project roots.

DV-202 adds five actions under `ticket`. All use the same project and worker roots as `open`.

- `terminal <id>` starts the local account's shell in an open trial. It inherits terminal streams, `DOTVIBE_TICKET_ID`, `DOTVIBE_TICKET_FILE` and `DOTVIBE_BASE_OID`. The process holds the ticket's writer lock until the shell exits. A stale lock requires checking for active processes before manual reconciliation. Launch any interactive tool in the foreground. The CLI cannot manage arbitrary background jobs.
- `run <id>` checks the same lock and rejects automation in a manual trial. DV-204 adds an explicit check for a [prepared candidate](#prototype-selection). No provider is started.
- `abandon <id> --reason <text>` and `reopen <id>` append an ID, action, actor, time and optional reason to `prototype_history` in the same atomic update as stage and status. Reopen is explicit. Neither action updates delivery, approvals, dependencies or targets.
- `cleanup <id>` previews removal of a closed checkout. `--confirm` repeats the checks and retires the registration before asking Git to remove the worktree without force. Require the exact base, a clean index and no hidden, untracked or ignored work. Keep the experimental branch and private retired binding. An explicit reopen from that branch after cleanup requires the original base and allocates a new checkout identity. Unexpected loss of a live folder or uncertain retirement requires reconciliation.

DV-209 extends `ticket create` to feature, bug and documentation tasks with an optional description, priority P0 through P3, assignee, remote alias, workflow and target version. A standard task starts at backlog with `standard-sdd@4`. Prototype tasks use the manual workflow. `ticket list --json` returns the headers. The Markdown body keeps the description. Creation requires an explicit local or locally cached remote ref. For a remote target `ticket open` explicitly compares the exact live head with its tracking ref. A missing, divergent or unreachable target prevents checkout creation. An existing worktree still requires a matching binding and base. Standard tasks enter Spec and require review. DV-246 handles the draft PR lifecycle.

DV-314 starts new standard tasks on a title-derived local work branch. In the first structured reply, the analyst supplies `branch_name`. The worker records the final name in `source.work_branch`, including the `dotvibe/` prefix, within 30 characters. The optional `source.spec_branch` record tracks the initial name and whether the analyst has named it. The rename retains the original worktree and session binding. Previously registered work branches are reopened as recorded.

DV-210 adds `ticket thread <id>` and `ticket comment <id> --text <message> [--corrects <message-id>] [--request-id <key>]`. Both check the active worker's project roots and use its authenticated loopback API by default. When the daemon is stopped, `--offline` opens the same journal under the exclusive worker lease for one command without a listener. A busy worker refuses this mode. Send a stable request ID when retrying the same comment against the same revision. CLI notes use `agent:cli` and the single-user browser uses `local:owner`. Never grant a runner the owner's runtime credential. These labels convey no proof of provider access, human approval or multi-user identity. See [discussion storage](dialogue.md#attributed-thread).

DV-226 adds `ticket question <id> --text <question> [--suggestion <text>] [--after <answer-id>]` for explicit agent questions in an assigned Spec visit. Repeat `--suggestion` for several choices. The first question requires an idle visit. Only the current queued answer can support a manual follow-up with `--after`. The client can retry with `--request-id`. See [question delivery](dialogue.md#blocking-questions).

DV-212 adds `session replay <file> [--json]` for [session policy checks](session-policy.md#worker-selector-and-replay). Supply an explicit example-only YAML scenario. Real reservations are internal to the worker.

DV-215 extends the initialization preview with the bundled standard and prototype routes, ticket type mappings, an unconfigured registry and instructions. Apply creates missing files only. A symlink in a destination folder blocks setup. No agent or project action runs as part of setup.

DV-215 adds `workflow show [--workflow <id>]` and `workflow validate <draft>`. The CLI loads the authoritative project workflow and profile registry, resolves local instructions without following links and reports effective stage modes, policy, named exits, gates, required capabilities and profile use. The digest covers both YAML inputs and instruction digests. Null runner, provider and model fields preserve unconfigured profiles for planning. A configured profile still requires an authorized local runner. Invalid assignments and missing instructions return stable error codes before any write. Graph reachability, activation checks and migration have separate acceptance cases.

Use `workflow show --ticket <id>` to inspect the effective route pinned at creation. Initialized projects store the normalized contract once at `workflows/revisions/<sha256>.yaml`. Its digest covers the normalized record. A separate digest binds the source YAML and instruction digests after line ending normalization. The ticket pins both digests, the workflow revision and the registry revision. A damaged reference prevents checkout preparation. A digest conveys no permission. Before dispatch, also verify the approved instruction bytes against their digests. Legacy fixtures without a workflow retain their built-in version reference.

The remaining commands below describe the proposed interface. The bootstrap project uses a separate Python utility.

```bash
dotvibe init
dotvibe join <knowledge-remote-or-source>
dotvibe doctor --json
dotvibe start
dotvibe status
dotvibe ticket list --json
dotvibe ticket list --mine --json
dotvibe ticket show DV-042-example-018f --json
dotvibe ticket artifact DV-042-example-018f ./repro.mp4
dotvibe ticket complete-stage DV-042-example-018f --result passed
dotvibe workflow propose ./workflow.draft.yaml
dotvibe agent open --runner claude --scope project
dotvibe agent open --runner codex --ticket DV-042-example-018f
```

The daemon authenticates local callers and validates every mutation against the run and ticket context. An agent cannot assume a human identity or satisfy a human approval gate. Project instructions describe these operations. A future MCP adapter can expose the same engine. Machine output uses stable JSON and error codes regardless of language. Human-facing messages use catalog keys with a US English fallback.

## 6. Runner contract

```typescript
interface RunnerCapabilities {
  headless: boolean;
  structuredEvents: boolean;
  interactiveNative: boolean;
  bidirectional: boolean;
  resume: boolean;
  approvals: boolean;
  imageInput: boolean;
  enforceWorkspacePolicy: boolean;
}
interface AgentRunner {
  detect(): Promise<RunnerCapabilities>;
  start(context: RunContext): Promise<SessionRef>;
  openInteractive(context: RunContext): Promise<SessionRef>;
  cancel(session: SessionRef): Promise<void>;
  events(session: SessionRef): AsyncIterable<AgentEvent>;
  resume?(session: SessionRef, context: RunContext): Promise<SessionRef>;
  send?(session: SessionRef, message: AgentInput): Promise<void>;
}
```

The daemon checks `detect` before using each capability. Process exit code zero is only one input. Require structured results and verified evidence to complete a stage. Pass each argument separately without shell interpolation. Native sessions may expose only part of the stream. Record durable messages through dotvibe.

### Interactive takeover

[ADR-25](../arch/adr-25-takeover.md) extends IF-03. Under `/v1/tickets/{id}/takeover`, authenticated GET returns the worker, stage, visit, candidate, file changes, history, notes, phase, run ID and current revision. A ticket `ownership` event asks clients to refresh. The CLI exposes the same view through `ticket takeover ID --json`.

Only the viewer can POST a control command. Use the quoted view revision in `If-Match` and a new `Idempotency-Key`. Replaying the same request returns its recorded event. Each event identifies the actor, UTC time, run, ticket, visit, workflow, candidate and workspace and knowledge digests.

| Action | Required state and effect |
|---|---|
| `pause` | From automatic or busy, retain a reservation before stopping any supervised turn. Wait for paused. A queued reply waits too. |
| `open` | While paused, GET the `/preview` suffix. Review the model, provider, instructions and projected inputs. Include the returned `grant` and `terminal` set to `current` or `desktop`. Reserve a slot and wait for one connection. |
| `stop` | Use the active session's quoted `stop_revision` instead. Cancel a pending attachment or interrupt the supervised process even after a local edit. Wait for confirmed closure. |
| `resume` | From paused or review, release the workspace after checking the latest state. Preserve the visit, pending work and prior history. No stage outcome is implied. |

Only the owner CLI can POST to the `/attach` suffix with the current revision, request ID, `run` and its own `pid`. The process must be running the matching attach command on a local terminal. The worker rechecks the reviewed input and catalog before launching. A missing model, changed input or process failure requires review. An unknown process owner blocks further work.

Within the session the scoped CLI accepts only `ticket show ID`, `ticket thread ID` and `ticket comment ID --request-id KEY --text TEXT` for the bound ticket. Use separate arguments. The tool exposes the approved projection and the session's new notes. A comment creates a normal message attributed to `agent:native` with its public run ID and a stable receipt per key. A stale claim cannot post. Never stream the terminal transcript through ticket events.

## 7. Local API and events

DV-208 implements a foreground worker with `start [--offline] [--capability <name>]`, `status` and `stop`. Select one active project per worker root. `worker.yaml` persists the identity, `capabilities.custom`, optional `capabilities.auto_detect`, enabled runners' declared `models` and `max_concurrent_runs` (default one). Automatic detection checks executables locally. Offline detection uses only the Node and Git processes already required to open the project. Hardware authorization and model access need independent evidence.

The daemon acquires an exclusive SQLite transaction in its private runtime directory. The OS releases it on process death. A new process rotates the grant in `runtime/daemon.json`. Bind an ephemeral IPv4 loopback port and validate the host, origin and bearer token. Never print the token or store it in shared records. Requests to `GET /v1/status` return the active instance, local URL, worker snapshot and stale sync indicator. `GET /v1/tickets/<id>` resolves the current record again. `POST /v1/stop` requires the quoted instance as `If-Match` and an idempotency key. A stale connection file conveys no evidence of a running worker. No remote listener, polling or agent starts here.

DV-209 adds a local Kanban viewer. The owner calls `POST /v1/view` with the instance and request ID. The CLI prints a loopback URL with a single-use code in its fragment. The viewer removes that fragment, exchanges the code through `POST /v1/session` within 120 seconds and stores its eight-hour grant in the tab's session storage. Restarting the process invalidates outstanding grants. A viewer can read and modify tickets. It cannot issue grants or stop the worker. Static assets include bundled notices under `/assets/notices.txt`.

`GET /v1/backlog` returns the revision digest, ordered groups, version metadata, ticket ranks, split children, later prerequisites and branch warnings. The CLI reads the portable view with `backlog show --json`. A group ID of null means Unscheduled. The [planning decision](../arch/adr-13-backlog.md) explains recovery.

Send `POST /v1/backlog` with the quoted revision in `If-Match` and an `Idempotency-Key`. Reuse the key only with the same actor, revision and payload. The receipt contains the action, object ID and numeric plan revision. A stale write returns HTTP 409, `stalePlan` and the current snapshot. Refresh after a board event.

| Action | Fields |
|---|---|
| `create_version` | Stable `id`, `name`, `description`. Optional `target_date` (YYYY-MM-DD), `owner`, `suggested_branch` and `milestone`. |
| `edit_version` | Existing `id` and edited metadata. A change of `state` can request planned, preparing or canceled. |
| `order_version` | Group `id` and exactly one neighbor group in `before` or `after`. |
| `move_ticket` | Ticket `id`, `target_version` and a destination neighbor in `before` or `after`. A cross-group move requires a `reason` and defaults to the end if no neighbor is given. |
| `make_immediate` or `restore_priority` | Open ticket `id`. Preserve its regular priority and position. |
| `order_immediate` | Urgent ticket `id` and one urgent neighbor in `before` or `after`. |

The backlog returns `immediate` IDs, their `urgent` rows and remaining group rows. Each row has a `priority_history` from the shared ledger. Add `?assignee=me` or `?assignee=unassigned` to project assignments without changing the order or revision. An unknown identity for `me` returns `missingIdentity`. An unfiltered portable read retains the original ticket fields.

The browser board adds `identity` and each ticket's effective `assignees` and `assignment` with source, known, stale and mine flags. Use `POST /v1/identity` with `local` set to an explicit local ID or null. Use `POST /v1/tickets/{id}/assignments/refresh` with an empty object to read GitHub assignments. Both require a browser session, a new idempotency key and the quoted identity or assignment revision. Check the returned snapshot for `checked_at` and `stale_at` in UTC. Selecting an identity never changes the author or access rights.

`GET /v1/backlog/selection` returns the shared revision, the first project check to review or null, and earlier skipped IDs and reasons. It uses the same local preflight as the CLI. This point-in-time result carries no execution grant. A waiting answer on a previously authorized Spec visit follows the regular continuation protocol.

`GET /v1/board` returns the project, workflow stages, Git target choices, ticket cards and a collection revision. Use the quoted collection revision for `POST /v1/tickets`. Use the ticket revision for `POST /v1/tickets/{id}/open`, `/abandon` or `/reopen`. Supply JSON and an `Idempotency-Key`. A successful retry returns the saved response from the private command journal even after a restart. A changed payload, stale revision or unresolved interruption requires reconciliation. Never supply approval, stage or worktree bindings at creation. Actions use the same domain checks as the CLI. The offline worker refuses to open a remote target.

DV-221 adds owner-only `GET /v1/tickets/{id}/runs` for action review and `POST` on the same path to authorize a check. Use the quoted review digest for `If-Match`, the same unquoted digest for `Idempotency-Key` and an empty JSON object. The owner CLI uses `ticket run ID [--authorize REVISION]`. A browser session and a project script have no run grant. See [ADR-18](../arch/adr-18-local-actions.md).

The selected worker must have the stage capabilities and Node. The task must have an eligible checkout, a pinned workflow matching the current definition, no unresolved prerequisites or questions, and a queued `test` action named `project.checks`. A missing capability returns `missing_capability` and the names with no grant revision. A valid preview returns `review_required`. The review digest covers the checkout instance, project, worker, ticket, workflow and project definition, candidate, Node version, attempt count and all file digests. A settings change requires a worker restart.

Set `actions.project.checks` in the manifest using the literal key `project.checks` under `actions`. Supply a relative `script` ending in `.mjs` and an optional `inputs` list. Use up to 16 distinct regular files including the script, each at most 1 MiB. Components accept letters, digits, underscores, hyphens and internal dots. Reject hidden paths, links, traversal and shell syntax. The Linux adapter passes captured file bytes to a read-only process using separate descriptors. No shell is involved. Limit the process to ten seconds. The private journal reserves the worktree and a worker slot before launch. A lost response can be replayed by the same grant, while an unresolved reservation blocks a retry. Exit, interruption and stage outcome are separate.

The explicit `doctor --models codex [--offline] [--json]` probe uses the same worker executable, account mode, network policy and model list as a launch. Return the resolved executable locally, version, login mode, network flag, visible catalog, locally allowed intersection and missing declarations. No thread or turn starts. The ordinary Doctor command keeps its passive checks.

DV-222 adds `POST /v1/tickets/{id}/turns/preview` and `POST /v1/tickets/{id}/turns`. Only the worker owner can submit a standalone prompt. Send a single text field for that operation. For launch, send the quoted preview revision as `If-Match` and the same raw revision as `Idempotency-Key`. A changed request cannot reuse a receipt. The revision covers the text, instructions, task, attempt, active worker settings, approved executable, login file identity and checked-out workspace. The selected Spec profile must match the pinned workflow and local allowlist. See [ADR-04](../arch/adr-04-codex.md).

[DV-278](../../tickets/DV-278/ticket.md) adds owner-only `POST /v1/view/spec` with the same instance and request ID checks as `POST /v1/view`. The one-use code transfers the Spec permission to the exchanged session. The viewer board reports `allow_spec`. The server verifies the permission on each request. Such a session can use the two turn endpoints above only with `{"turns": N}` and no other fields. Use a positive safe integer. A preview includes a temporary `sharing` object with the initial request and linked requirements when applicable, plus the eligible message changes. Confirm using the same body and preview digest. Text requests, recovery and revision grants stay private to the CLI. See [ADR-27](../arch/adr-27-spec-viewer.md).

Authenticated clients can read `GET /v1/tickets/{id}/turns` and submit `POST /v1/tickets/{id}/turns/{run_id}/cancel` with an empty object, current revision and request ID. The worker emits ordered lifecycle updates for the ticket. The private journal stores the input digest, public run ID, model, version, status, exit code and validated response. It excludes the raw input, diagnostic stream and native IDs. Block unconfirmed attempts after interruption. Never move a ticket automatically on process exit.

DV-215 adds authenticated `GET /v1/workflow` and `POST /v1/workflow/drafts`. The current editor view includes the effective workflow, active revision, draft status, conflict flag and revision digest. Profile edits supply `kind: profile`, ID, name, instructions file, runner, provider and model. Assignment edits supply `kind: stage`, ID, mode, agent ID and session policy. Use null for an unassigned agent. A separate `kind: discard` request removes the worker's copy. No action activates YAML or grants execution.

Use the current editor revision in `If-Match` with a fresh idempotency key. A private SQLite transaction stores the validated proposal and its receipt. A retry of the original request can retrieve the same result after a restart. Changed project files pause edits until reconciliation. The worker keeps one draft for each project and knowledge checkout pair. The browser never receives raw instruction text from these routes.

### Edit a shared draft

[DV-217](../../tickets/DV-217/ticket.md) uses [IF-01](../arch/catalog.md#if-01--project-commands) and the existing draft journal. See [ADR-26](../arch/adr-26-editor.md) and [the recipe](../../../README.md#edit-stages-and-outcomes).

Read `GET /v1/workflow` with an authenticated local session. The response includes `graph`, the editable workflow object in the same shape as YAML, plus the editor revision and normalized workflow. A conflict or unsupported extension disables the visual graph without discarding the original record. No registry source or instruction text is part of the graph.

Send `POST /v1/workflow/drafts` with `{ "kind": "graph", "graph": ... }`, the quoted editor revision in `If-Match` and an independent `Idempotency-Key`. A CLI client reads `workflow draft --json` and can send YAML or JSON with `workflow draft FILE --revision REVISION`. Read the returned editor revision before making another change. The local worker stores one private draft for this project and knowledge checkout. An active ticket never changes during an edit.

Use up to 150 stages and a 128 KiB request. Each ID and exit key starts with a letter, followed by up to 47 letters, digits, underscores or hyphens. The editor converts spaces to underscores in suggested keys. Keep exit names unique per stage even when case differs. Each coordinate is a whole number with absolute value below 100,000. Layout must provide one pair for each stage. The worker supplies an initial grid for a source without a layout. Stage names and positions do not determine the route. An insertion redirects just the selected outcome and adds a `completed` exit to its original target.

Drafts may have isolated stages. Reject unsupported fields, unknown endpoints, duplicate outcomes and incompatible profile assignments before saving. Keep a draft with a planning-only action, event or autonomous stage out of publication until the execution checks support it. A reserved integration outcome cannot be enabled by renaming an exit. Publication and migration use distinct viewer commands.

### Check a draft and simulate visits

[DV-218](../../tickets/DV-218/ticket.md) uses [IF-01](../arch/catalog.md#if-01--project-commands) and the [editing contract](#edit-a-shared-draft). See [ADR-26](../arch/adr-26-editor.md) and [the route exercise](../../../README.md#rehearse-a-route).

**Open JSON** sends the original UTF-8 document as `{ "json": "..." }` to `POST /v1/workflow/validate` with the quoted editor revision and a request ID. Limit the inner document to 128 KiB. Check the original keys for duplicates, the graph shape, version, endpoints and registry bindings. Return the graph without updating the draft. Preserve the current edits on conflict. Export includes the graph and its layout, excluding the viewport, registry, undo history and simulated choices.

The browser checks reachability forward from the entry and backward from terminal stages. Require positive finite visit and transition limits and a reachable completion. A cycle needs a path to an end. List missing or unsupported execution outcomes separately, even on a connected draft. The publication check repeats both checks on the normalized workflow and verifies the protected gates. A manual checkpoint may lead to another manual checkpoint, Dev or Fix. A confirmed implementation step can queue the project check. Queueing never grants execution.

Run the simulation entirely in memory. Count the initial stage as visit one and each applied outcome as one transition. Stop before an excess visit. Reaching an end on the final allowed move takes precedence over exhaustion. A simulated outcome cannot create a receipt, invoke an action or count toward a live visit.

DV-302 adds an owner decision from the ticket detail. Send `POST /v1/tickets/{id}/abandon-ticket` with a reason, the displayed ticket revision and an idempotency key. For an idle, unfinished standard task, write the attributed reason and terminal ticket change together. Preserve Git refs, all files and prior messages. Replaying a confirmed decision returns its original receipt. The sample worker freezes its last run and excludes the ticket from scheduling. Display the terminal card in the Abandoned lane, outside the sample's numbered delivery stages. A running operation, unresolved write or completed delivery prevents this command.

In Spec, the analyst can propose a group of backlog children with goals, acceptance criteria, types, versions, and prerequisites. An owner confirms the current proposal through the sample workflow action `approveEpic` or the regular viewer's `POST /v1/tickets/{id}/epic-plan`. Both use the same validated plan receipt. Replaying a receipt returns the same IDs. The converted parent tracks the children and retains its Git and discussion records.

For an existing Fix or Validation visit on a real standard task use `POST /v1/tickets/{id}/transition-requests` with `{ "result": "abandon", "reason": "..." }`, the exact transition revision and a fresh request ID. Only the local reviewer can choose the pinned abandonment exit from an idle Fix or Validation. Require a reason. Keep the worktree and thread, record the attributed decision and end priority. Exclude abandoned work from delivery. Replaying a request returns the original receipt.

### Publish a workflow and migrate a ticket

[DV-216](../../tickets/DV-216/ticket.md) implements the two local commands in [ADR-09](../arch/adr-09-workflow.md) on [IF-01](../arch/catalog.md#if-01--project-commands). A change to the standard workflow or shared registry affects future tickets. It grants no runner, Git or release authority.

- Save stage or profile edits through the draft route. `{ "kind": "remove_profile", "id": "developer" }` is valid only when all references resolve after removal. Keep the existing instruction file and edit the draft to use a new file.
- Read `GET /v1/workflow/publish`. Inspect the current and proposed workflow, registry, instruction digests, affected stages, policies and YAML patches. A shared registry change also identifies the prototype snapshots. A verified viewer can send `{ "action": "publish" }` to the same route by POST. The worker stores normalized snapshots, journals the reviewed source pair, updates the standard workflow and registry, clears the private draft and returns a receipt. A restart can finish an interrupted write only if each file matches a reviewed state.
- Read `GET /v1/tickets/{id}/workflow-migration` or `ticket workflow-migration ID --json` on an open, assigned standard task. Review the affected visits, bindings, pending question, queued answers, earlier decisions, checks, candidate and local edits. Cancel by closing the preview. To migrate, send `{ "action": "migrate" }` by POST to that ticket route. The viewer must confirm the new Spec visit. The ticket keeps its ID, history, checkout and earlier evidence. Previous sessions, queued continuations and decisions retire in the receipt transaction.

Use a distinct idempotency key and the exact quoted preview revision as `If-Match` on each POST. Replaying a successful request returns its receipt. A stale preview, unresolved ownership, intervention or visit limit blocks the command. The private daemon token can read previews but receives 403 on these viewer-only mutations. No public hash grants authority to resume a session on another worker.

The local editor publishes the standard workflow in `workflow.yaml` or a named file under `workflows/`, excluding the prototype template. The registry must be a named YAML file under `agents/`. Missing, unsafe or altered inputs require reconciliation. Keep unconfigured profiles for planning. Their execution remains blocked.

### Planned project routes

| Resource | Proposed routes |
|---|---|
| Projects and tickets | `GET /projects`, `GET /tickets`, `POST /tickets` |
| Conversation and workflow | `POST /tickets/{id}/messages`, `POST /tickets/{id}/transition-requests`, `POST /tickets/{id}/takeover`, `GET /tickets/{id}/migration`, `POST /tickets/{id}/migration` |
| Process control | `POST /runs/{id}/cancel` |
| Workflow editor | `POST /workflow/drafts`, `POST /workflow/validate`, `POST /workflow/publish` |
| Diagnostics and stream | `GET /doctor`, `GET /events` |

Routes are relative to the API version prefix. Mutations require authorization, schema validation, an idempotency key and the expected revision.

```json
{
  "schemaVersion": 1,
  "eventId": "evt-018f-example",
  "type": "agent.question.asked",
  "timestamp": "2026-12-11T17:00:00Z",
  "projectId": "product-example",
  "ticketId": "DV-042-example-018f",
  "workerId": "worker-018f-example",
  "runId": "run-018f-example",
  "sequence": 12,
  "payload": {"messageId": "msg-018f-example", "blocking": true}
}
```

Use monotonically increasing sequence numbers per run, unique event IDs for deduplication and snapshot events for reconnecting clients. Distinguish business messages, local runtime events and shared events. A remote API can receive only data authorized for publication.

### Local print workflow

[ADR-28](../arch/adr-28-print-workflow.md) restricts this route to a project provisioned by `dotvibe lab` and a dedicated local tab. Its immutable print adapter handles a subset of user projects. Generic command routes confer no right to issue events here. Normal workflow pins are unchanged.

Use `GET /v1/tickets/{id}/workflow-run` for the reviewed revision, stage, diff, thread and handoff. A matching POST requires the original `If-Match` digest and an idempotency key. A committed result identifies the resulting stage, ticket, sequence and head. The workflow runner writes `run.yaml` alongside the ticket. Private receipts bind the exact worktree and prior record. A known effect may finish its pending record after restart. Unknown or conflicting effects block the operation. Read a recorded commit with `GET /v1/tickets/{id}/workflow-run/commits/{oid}`.

| Action | Required input | Effect |
|---|---|---|
| start | Optional practice case | Check the sample file set, prepare one local worktree and enter Spec. |
| discuss | turns | Grant bounded work to the local analyst. |
| message or note | text | Revise the proposal or add a separate internal note. |
| approveSpec | Current proposal revision | Record the human decision and commit only the reviewed requirements. |
| editDesign | field and value | Revise one documented responsibility or contract. |
| approveDesign | Current proposal revision | Commit the design and start local test definition. |
| retry | Current blocked revision | Retry a recoverable failure after resolving the cause. Exhausted correction budgets stay closed. |
| merge | Current Merge revision | Confirm the complete reviewed change and fast-forward only the dedicated local main branch. |
| deploy | Current Deploy revision | Confirm a push of that revision to main in the dedicated local delivery.git repository. |
| reconcile | Pending intent digest | Recheck a previous confirmation and explicitly resume the same effect if its original inputs still hold. |

Run one automated visit at a time. Release the workspace lock during the subprocess. Recheck the assignment, pinned sources, worktree registration, input ticket revision, base, current head and workspace before accepting its output. Never execute arbitrary repository scripts. Test only copies of verified, bounded local outputs in a private directory. Record the tree digest, command, runtime, counts, case outcomes, role context and resulting commit if applicable. An uncommitted attempt has a null commit. Preserve the old failure when a later attempt passes.

For the [Codex sample](../arch/adr-29-workflow-agents.md), run generated tests and source in an isolated offline Node process. Select `--test-reporter=tap` explicitly for each baseline, focused and global run. Record this option in the command. Validate the returned cases, totals and exit status before accepting any result. Reject missing, skipped or incomplete evidence. Ordinary project checks retain their own command and discard process output.

The read-only reviewer starts a new restricted process with an empty working directory on every visit. Its only input is the approved specification, architectural model, candidate revision and diff, implementation, focused test source and matching test evidence. The ticket records the SHA-256 digest of that input. Never pass a conversation, desired verdict or exercise selector to review. A finding links the next author visit to the review run. Reuse local role checkpoints only inside the same verified ticket and workspace. Recommit and approve a revised design before redefining tests. When only a test or contract changed, check the exact new tree without making an empty code commit.

A positive verdict starts a complete Node run on the identical tree. The full suite includes the project's original compatibility checks as well as the new focused tests. Check the expected file set and test counts. On failure, supply the evidence to Development, run focused checks again and require another fresh review and complete run. Stop at the Merge decision after a pass. No automatic exit can apply that decision.

Merge and Deploy use separate revision-bound decisions. Recheck the two approved inputs, complete sample file list, reviewed tree, verified results, current branch and destination before each write. Block a dirty target, changed repository identity or changed transport settings. Provide the tested page as a standalone SVG. Its bytes must match the system test on the reviewed tree.

Provision an empty private bare Git repository next to the print project. Permit file transport only for the fixed local push with the verified candidate and main ref. Require the previous delivered revision to match the ticket base after the first delivery. Retain the prior main, prior destination, new revision and decisions separately. Verify each effect before saving its receipt and changing the ticket. An automatic restart can complete the record of an observed effect. Only an explicit reconciliation can retry a pending write. Later changes on main cannot change the delivery recorded on a completed ticket.

### Current stage requests

Use `GET /v1/tickets/{id}/transition-requests` or `ticket transitions ID --json` on an open standard task. Review the current stage, status, visit, worker, candidate, knowledge and workspace digests, pinned exits, outstanding work, current specification decision, project check and attributed attempts. The knowledge digest covers the scoped inputs for this visit. A check also verifies its own manifest, workflow, ticket, checkout, candidate and projected files.

Send a JSON object to the same route with the quoted view `revision` in `If-Match` and a new `Idempotency-Key`. A CLI command obtains that view first. Retry a lost CLI response with the same `--request-id` and arguments. Authentication determines the author. A request cannot supply the actor, destination, exit code or an approval receipt.

| Intent | Fields | Verified condition |
|---|---|---|
| Apply a project check | `result` of `passed` or `failed`, optional `run_id` and `reason` | Latest completed check matches the current queued Test visit and outcome. Prefer an explicit run ID for retries. |
| Continue from Spec | `result` of `approved`, optional `reason` | Viewer reuses the current human decision from specification review. |
| Finish work | `result` of `completed`, `reason` | Viewer hands manual work to Development, or implementation hands the worktree to a queued check. |
| Request changes | `result` of `rejected` or `revise_spec`, `reason` | Viewer follows a pinned return from Validation. |
| Request intervention | `action` of `pause` or `resume`, `reason` | Only a viewer can resume a confirmed pause in the same visit. |

Use a single line of up to 1,000 characters for the reason. A well-formed submission returns an immutable transition message with outcome `applied`, `duplicate` or `blocked`. Check the outcome even with HTTP 200. CLI exits 1 for a blocked request. A changed payload under an existing key conflicts. A duplicated run points to the original attempt. Each new attempt references the verified workflow in `transition.evidence`. The item with `kind: workflow` carries the pinned revision ID and the SHA-256 of `workflows/revisions/{sha256}.yaml` in the knowledge root. Inspect the rule at `transition.from` along with the recorded actor, visit and refusal code. This reference documents the governing rule and cannot be used as approval or test evidence. A stale input, unknown exit, pending question, busy checkout or unverified decision cannot advance the card. Reaching a retry ceiling blocks the visit. A [local integration](#local-candidate-review) requires additional evidence and explicit confirmation. See [ADR-21](../arch/adr-21-transitions.md).

An applied Test exit includes `transition.check`. The worker binds the reviewed command as an argument array, the script SHA-256 as `test_revision`, relative input names and hashes, source repository and commit, optional target version, scoped knowledge digest, working tree digest, visit, run, worker, OS, architecture, Node version, isolation policy, UTC times, outcome and exit code. The run evidence hashes the UTF-8 bytes of `JSON.stringify(transition.check)` in receipt field order. The preview and the invocation use the same arguments. A legacy run without these fields requires a new check.

When a run arrives again, the outer message describes the receiving visit. Its check still identifies the original execution. Count only applied attempts when comparing results. This receipt does not provide requirement validation or replace an independent test report.

### Local candidate review

On a registered local standard task, the [stage view](#current-stage-requests) includes `integration` in Review, Validation and Merge. Read `state`, `blockers`, `target`, `base`, `candidate`, `files`, the complete text `patch` and its SHA-256 `patch_digest`. The current `check`, additional `tests`, pinned workflow and Git selection contribute to the review `digest`. A blocked view grants no action. The supported diff is valid UTF-8 text up to 1 MiB with no binary markers, detected credentials or escape characters.

For each required task procedure in `tests` and `agentic_tests`, use `test prepare CASE --ticket ID --run RUN` and `test record CASE --ticket ID --run RUN` from the primary checkout. Include the ticket's `--target-version` on prepare if assigned. The source and native procedure paths resolve in the registered worktree. The primary knowledge directory supplies definitions, requirements and contracts. Its content digest identifies knowledge independently of the task branch. An older pass cannot override a more recent failure or lost evidence.

Use the same conditional POST, viewer authentication and a new request ID per action. Include a single-line `reason` and use the exact review `digest` as `candidate`. The SHA alone cannot identify the tested inputs. A request never supplies a run ID for these actions.

| Current visit | Result | Additional evidence and effect |
|---|---|---|
| Review | `ready` | Preserve `transition.review` against the applied passing Test visit. The reviewer can instead request `changes_requested` with a reason alone. |
| Validation | `approved` | Verify the recommendation, store `transition.approval` with scope `candidate_revisions` and enter manual Merge. Git stays unchanged. |
| Merge | `merged` | Also send `decision` equal to `integration.decision.digest`. Verify both tips and the authorized local operation. Store `transition.integration` before reconciling Done. |

A changed packet invalidates the affected decision on observation, including after a restart. A busy target blocks the action until it is free. Do not retry an uncertain ref change with a different key. Refresh the stage and inspect the target and the latest operation in its reflog. The [worker](../arch/adr-22-integration.md) can recover a verified result without another Git write. Missing or conflicting evidence requires reconciliation. A remote task must use host protections and cannot use this local command.

### Switch an existing ticket to prototyping

[DV-205](../../tickets/DV-205/ticket.md) uses [IF-01](../arch/catalog.md#if-01--project-commands) and the [interactive takeover](#interactive-takeover) reservation. The viewer or CLI can read `GET /v1/tickets/{id}/migration` for an assigned standard task or its active manual trial. The CLI form is `ticket migration ID --json`. Reading leaves the active run, workflow, branch and visit in place.

The preview includes `from` and `to` with workflow revision, digest, registry, stage, profile ID and session policy. Compare the worker, branch, candidate, file list, original stage, affected visit, active run, pending question, queued answers, checks and return path. `blocker` reports pending exports, an intervention or exhausted limits. `ready` also requires the appropriate ownership phase.

| Viewer action | POST body and route under `/v1/tickets/{id}` | Required revision and result |
|---|---|---|
| Pause | `{"action":"pause"}` to `/takeover` | `control_revision` reserves the workspace. Wait for the process to close and read a new preview. |
| Decline after pausing | `{"action":"resume"}` to `/takeover` | Current `control_revision` returns the existing visit to the worker. |
| Switch | `{"action":"switch"}` to `/migration` | Current `revision` in paused or review phase opens a new Trial visit and records `prototype_origin`. |
| Restore | `{"action":"restore"}` to `/migration` | Current `revision` on an idle Trial restores the confirmed original snapshot and opens a fresh Spec visit. |

Send the exact quoted value as `If-Match` with a distinct `Idempotency-Key` per action. A repeated key with identical inputs returns its first receipt. A changed request or preview returns 409. Require a fresh review. Reject the daemon owner's token for these writes. A successful migration returns the immutable transition message, publishes it to the conversation and refreshes the board. The worker journals the switch, superseded continuations, reservation release, command receipt and pending ticket export in one transaction. Retry an interrupted export before further decisions.

During Trial, the task retains its type, ID, links, history, attachments, worktree registration and source fields. An outstanding run blocks the return and any new selection command. For a [prepared return](#prototype-selection), match the saved origin to the verified switch before changing worktrees. A linked pull request prevents that transfer. Both paths count the return in the transition budget, require a new context and reopen all checks. The new stage has no approval or current test result.

### Ticket attachments

[IF-08](../arch/catalog.md#if-08--ticket-attachments) is the local ticket path in [DV-211](../../tickets/DV-211/ticket.md). Use the same authenticated project and worker as the discussion. The viewer acts as `local:owner`. The general CLI uses `agent:cli`. A scoped terminal session cannot transfer files.

| Operation | Inputs and behavior |
|---|---|
| `GET /v1/tickets/{id}/artifacts` | Read the ticket revision, file and quota limits in bytes, retention days and attachment inventory. Recheck access, deadline, size, type and SHA-256. A foreign claim can indicate another worker. Omit revoked or malformed references. |
| `POST /v1/tickets/{id}/artifacts` | Use a quoted ticket revision in `If-Match` and an `Idempotency-Key`. Send a nonempty binary body with its length, exact media type, lowercase extension in `X-Dotvibe-Format`, SHA-256 in `X-Dotvibe-SHA256` and optional earlier message ID in `X-Dotvibe-Message`. The worker derives the author and source commit. A retry with the same actor, scope, bytes, format and target returns the same receipt. |
| `GET /v1/artifacts/{id}/content?ticket={ticket}` | Recheck the entire file before sending bytes. A single MP4 byte range returns 206. Unsatisfiable or multiple ranges return 416. Append `&download=1` for an explicit download. PDFs require this option. Use a generated name, attachment disposition, content sniffing protection, a sandbox policy and no cache. |

Allowed pairs are TXT with `text/plain` (UTF-8), static PNG with `image/png`, MP4 with `video/mp4` and PDF with `application/pdf`. A malformed request returns 400, denied access 403, missing content 404, stale state or corrupt storage 409, expiration 410, a size violation 413, unsupported type 415, digest mismatch 422 and a remote-only copy 503. Check the returned error code before retrying.

In the local CLI, use `ticket artifact ID FILE [--message MSG] [--sha256 DIGEST] [--request-id KEY]`, `artifact list --ticket ID` or `artifact read ART --ticket ID --output NEW_FILE`. The output must match the extension and be outside Git, the knowledge directory and worker storage. Add `--offline` to acquire the worker lease directly while its daemon is stopped. Files never enter a model request through these commands.

The new message has kind `attachment` and an `artifacts` list containing one ID. When linking to an existing note, keep it immutable, set `reply_to` on the new receipt and use the note as `message_id`. Otherwise the receipt itself supplies `message_id`. The manifest's `linked_by` always identifies the receipt. The source revision is the local work branch tip, or HEAD before a branch exists. A prototype observation only offers references for its own candidate. The event stream carries the receipt without bytes or filenames. It never schedules a turn.

The private inventory reserves a generated capture and artifact ID before writing a temporary copy. Rename the flushed copy and commit the pending reference with the message and command receipt in one SQLite transaction. Startup discards interrupted copies and retries pending manifest exports. Never recreate a previously acknowledged reference that disappeared or changed. See [ADR-06](../arch/adr-06-artifacts.md) for the initial limits and remaining retention work.

### Trial findings

[DV-203](../../tickets/DV-203/ticket.md) uses the [ticket message contract](#2-ticket-and-conversation) and [documentation review](integration.md#documentation-proposals). On an open manual trial, POST `{text, finding: true}` to `/v1/tickets/{id}/messages` with the current ticket revision and request ID. The worker checks its registered worktree and captures the repository, branch, starting commit, candidate, content digest and local change state. Compare the staged, tracked and nonignored untracked inputs twice around the Git status check. Reject uncertain files, hidden edits and private text. Store only this summary under `finding`. The original receipt survives a retry. A correction retains the original snapshot. Remeasure a changed trial as a new finding.

`GET /v1/tickets/{id}/findings` returns the ticket ID, the latest locally verified versions of observations and eligible manifest references. Require reviewer access, an unexpired reference, a matching ticket, finding and source revision and valid metadata. Exclude file paths and URLs. The service does not fetch files or certify payload availability.

For optional wording assistance, the CLI owner can preview a single read-only turn with `{text, observations: [messageId]}` at `/v1/tickets/{id}/turns/preview`. Check the visible `draft_preview`, instructions, selected model and network scope. Supply the returned digest as both the quoted revision and idempotency key on the normal turn endpoint. The worker checks the trial workflow and the standard Spec analysis profile against the pinned registry. Only the chosen note IDs, text, commits, change flags and request enter the input. The original turn grant cannot authorize changed findings. Keep the receipt and returned text in private run history. The caller must separately edit and submit the documentation proposal.

### Prototype selection

[DV-204](../../tickets/DV-204/ticket.md) applies [ADR-14](../arch/adr-14-prototype.md) to a manual prototype on a registered worker. The preview and commands use the running worker. Use an initialized project with the pinned prototype and standard routes.

`GET /v1/tickets/{id}/selection` or `ticket selection ID --json` returns the trial base, pinned or current head, actual current commit, dirtiness, committed diff, commits, hunks, last known target, saved selection, preparation, review, handoff and revision. A remote read reports `target_verified: false`. Refreshing the view never fetches. Treat a path or diff as local data.

Send one operation to the same route with POST, a quoted `If-Match` revision and a unique `Idempotency-Key`. CLI writes take `--revision REV` and optional `--request-id KEY`. An identical retry can recover a stored receipt. Reusing the key with other inputs fails. An unresolved intent blocks replay. Inspect the worktrees, refs, ticket and private registration before reconciliation.

| CLI after `ticket` | Action | Effect |
|---|---|---|
| `select ID --hunk HASH` or `select ID --commit OID` | `select` with `hunks` or `commits` | Save one nonempty list in source order. Pin the source and selected diff digests, commit IDs or hunk IDs, actor, time, spec revisions and requirements in `prototype_selections`. Enter Prepare. |
| `prepare-integration ID` | `prepare` | Check the target. Reuse an existing preparation on the same base or allocate a new branch and checkout. Append the binding, conflicts and candidate metadata to `prototype_preparations`. |
| `resume-integration ID` | `resolve` | Verify the reviewed staged resolution and target again, then create the candidate commit. |
| `return-trial ID` | `revise` | Return to Trial. Preserve past selections, branches, registered folders and all edits. |
| Viewer only | `handoff` with `candidate` and `workflow` revision | Require the selected clean candidate and the reviewed standard destination. Store `prototype_handoff` with the original source and workflow snapshot. Pin the destination and start Spec with a new visit and context on the prepared branch. |

Preparation states are `conflict`, `blocked`, `resolved` (ready to accept the staged diff), `prepared`, `stale` (new target) and `changed` (unexpected edits or commit). A wrong registration prevents access. Selection supports linear UTF-8 text changes, up to 100 selected commits, with a 1 MiB limit on individual Git responses and the combined selected patch. Unsupported modes, binary changes, submodules, sensitive content and dependent selections can require a smaller trial.

`ticket run ID` previews an explicit check on the clean prepared revision. The worker verifies the bound project action, committed inputs and check grant. Use `test prepare` and `test record` with `--ticket ID` for additional required procedures. A passing review preflight means the candidate can be considered. `review.integration_allowed` is always false here. The subsequent [stage workflow](#current-stage-requests) applies its own checks and decisions. Handoff grants no execution, approval or delivery.

### Draft pull requests

New remote tickets include a SHA-256 `source.remote_fingerprint` over the ordered fetch and push identities. A GitHub identity uses the lowercase owner and repository. Other transports use their resolved Git URL in the digest only. The worker compares the fingerprint with the registered checkout. A moved target, changed destination or unverified legacy binding blocks draft publication. Reconcile the original checkout and destination before proceeding. No reset or automatic retarget is offered.

Use the authenticated CLI owner route `GET /v1/tickets/{id}/draft-pr` on an online worker. An open standard task needs one GitHub.com destination and a local tracking ref matching the recorded base. The response includes the ticket, repository, remote, base branch and OID, task branch, candidate, changed file count, title and body. A nonempty plan also identifies the API account, repository ID and whether the remote task branch needs creation.

| Status | Meaning |
|---|---|
| `empty` | No committed tree difference. No remote call or grant. |
| `ready` | Review the commit history and proposed draft before using the revision. |
| `found` | An existing matching draft can be linked with a reviewed revision. |
| `linked` | The ticket and remote match. Inspect the saved number and URL. |

Use `POST` on the same route with an empty JSON object, quoted `If-Match` revision and the same unquoted digest as `Idempotency-Key`. A successful command returns `linked`, stores `source.pull_request`, `source.github_repository` and `source.github_repository_id`, and refreshes the board. The assignment source, approvals and workflow stage are unchanged. Reuse the same revision after a lost response. An uncertain submission can rediscover a draft but cannot issue a second POST to GitHub. Refuse an inconsistent head, base, ticket marker, account or repository. A stored link remains readable offline. See [ADR-08](../arch/adr-08-github.md).

### Pull request review evidence

An authenticated owner or viewer can use `GET /v1/tickets/{id}/pr-review` for a registered task with a verified PR link. Return the repository and numeric ID, PR number, branches, base OID, local candidate, revision, offline flag, chronological history and latest observation. A saved response always reports `stale: true`, `eligible: false` and `refreshRequired`. Flag local head or base changes immediately. If the same destination now has a different local tracking tip, keep the history visible, return its current `tracking_oid` and mark `trackingChanged`. A new refresh returns `unverifiedTarget` until reconciliation. No remote activity is required.

Use `POST /v1/tickets/{id}/pr-review/refresh` on an online worker with `{}`, quoted `If-Match` revision and a new `Idempotency-Key`. Read the selected PR, commits, reviews, checks and protections using the worker's GitHub CLI. Reject a partial response, a page beyond the first 100 opinions or contexts, mismatched repository or ref names, duplicate item IDs and a changed local selection. Preserve prior evidence on failure. A repeated key for the same revision returns a cached view. Reuse for another revision fails.

A new observation includes its SHA-256 ID, UTC read time, API account, local candidate, observed head and base, host decision, branch rule, reviews and checks. Each review retains an actor, state, time and commit. Each status or run keeps its source, required flag, context, state, time and commit. Return `headChanged`, `baseChanged`, `hostBlocked`, `reviewRequired` and `checksRequired` as applicable. A positive `eligible` describes this read only. It never advances a stage, validates a requirement or authorizes a merge. See [ADR-08](../arch/adr-08-github.md#review-a-linked-commit).

## 8. Validation and recovery

For each run, store the stage, workflow revision, source and knowledge heads, runner version, actual model, process state, exit code, outcome, evidence and timestamps. Verify that inputs still match before transitioning. Record `sync_pending` after a failed push and `conflict` for diverging remote commits. Recovery preserves other workers' changes.

Keep opaque session handles on the worker. Before resuming, verify the project, ticket, worktree, role, access, instructions, revisions and runner binding. Another worker reconstructs a fresh context from the verified handoff record. If the process state remains uncertain, reconcile before launching another writer.

See [integration contracts](integration.md) for indexing, interface compatibility, releases, event stages and artifact retention. The PDF example uses IDs local to a fictional product.

## Technical review of epic plans (DV-317)

Proposed refinement of SPEC-PLAN-001 revision 2, REQ-PLAN-002 through REQ-PLAN-006. The internal stage ID remains `design`.

[DV-328](../../tickets/DV-328/ticket.md) clarifies the analyst instructions for REQ-PLAN-002. In a single ticket or a proposed functional split, explain who benefits and what becomes possible. Each non-bug child's `goal` carries that explanation in ordinary language. Each `acceptance` describes a starting state, action and observable result. A bug describes the defect, expected behavior and regression check. After its prerequisites, a child should be useful and verifiable on its own. Regroup work that only delivers value together. The analyst and owner assess the substance during review. The schema requires no particular story format.

The owner sends the current functional split with `reviewEpic`, the proposal revision, normalized children and optional color. Spec accepts functional children only. This records the scope and enters Architecture on the same task. The source branch stays unchanged. No child is created yet.

In Print Studio, the configured designer reviews the entire approved split and may ask a question or return `plan`. The string fields `technical` and `dependencies` encode an array of extra technical tasks and a mapping from functional keys to prerequisite keys. Empty values are `[]` and `{}`. The owner may discuss revisions, edit dependencies and versions or add and remove technical tasks. The standard manual stage exposes the same form without calling a runner.

Final approval requires the current Architecture revision. Preserve each functional key, type, title, goal and acceptance criteria. Check versions and reject missing references, duplicate keys and cycles before writing. The existing recovery journal records the linked children, converted parent, color and receipt together. A replay returns the original IDs. Existing converted epics without a recorded source stage retain their Spec history.

For a technical child, the local approval receipt binds the project, child and parent IDs, title, description including acceptance criteria, prerequisites, target branch, repository and pinned workflow. Changing priority preserves that approval. At worktree entry, a matching receipt allows Architecture to use that scope directly. Otherwise the task starts in Spec. For direct entry the base supplies the existing specification. Technical scope accompanies the Architecture, test, development and review inputs. The first commit is a reviewed Architecture change, with an epic reference and no invented Spec commit.

Before opening a dependent, check the worker's local integration record and verify commit ancestry against the selected Git base. The standard path uses the recorded merge transition and the current completed visit. Print Studio uses a completed local merge and its candidate. Missing receipts, another target or an unresolved write keep the dependency blocked. Remote PR and independent documentation receipts remain outside this increment.
