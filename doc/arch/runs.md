# dotvibe · Agents and workflow runs

## Edit portable definitions

The project shell owns three views and keeps one workflow draft mounted.
**Workflow** and **Runs** work independently of plugins. The bundled
[Multi-agent](../../plugins/multi-agent/) package declares the agent
editor and contributes delegation instructions through the context
handler. The host renders the controls. Plugin code stays in the worker.
A local package with the same ID cannot enable these controls.

The daemon serves the following operations under `/api/projects/<id>/`.

| Operation | Contract |
| --- | --- |
| GET `plugins` | Read model and effort choices from enabled manifests without invoking handlers. |
| GET `agents` | Require Multi-agent. Return profiles, Markdown and revisions, including the reserved supervisor. |
| PUT `agents/<agent-id>` | Check activation, revision, unique name, settings and instructions. Reuse protected supervisor writes for `project`. |
| PUT `workflow` | Save the graph with named sessions and assignments in one revision. |
| GET `start` | Check plugin requirements, collect referenced instructions and return an input revision. No run is created. |

Store names and preference IDs in `.vibe/plugins/multi-agent/agents.json`.
Compute each profile revision from its metadata and instruction file.
Keep unrelated profiles intact. Each file is replaced atomically. A
filesystem failure between writes may require a reload. Preference changes
never enter the workflow or the revision used to begin a run.

The graph uses stable keys, including `primary` for the supervisor.
Its default name is Main. Each additional instance requires a name
unique within its owner. Only a step referencing a secondary instance
requires Multi-agent. Older graphs keep their original representation.

## Follow one execution

```mermaid
sequenceDiagram
    participant UI as Project
    participant D as Daemon
    participant S as Supervisor
    participant A as Native subagent
    UI->>D: Preview saved inputs
    D-->>UI: Prompt with revision
    UI-->>S: User pastes prompt
    S->>D: run begin --revision ...
    D-->>S: Run ID, folder and frozen file paths
    loop Current step
        S->>D: run resolve RUN STEP
        D-->>S: self, create or resume
        opt Delegation
            S->>A: Assigned task and evidence
            S->>D: run bind on first use
            A-->>S: Result
        end
        S->>D: run advance RUN EXIT or run pause RUN NOTE
    end
```

The authenticated CLI sends argument arrays to the daemon. The daemon
selects a registration by canonical root, or by explicit run ID and
attached worktree. Only the CLI records progress. The supervisor judges
conditions. The daemon verifies the exit source against the frozen graph.
It records the next step or completion at `end`. A pause preserves the
current step. Resume requires confirmation in the original conversation.

Use the [user history layout](../spec/runs.md#user-history). An isolated
profile uses `$DOTVIBE_HOME/state/runs`. Build the snapshot in a private
temporary directory beside the destination, verify the input revision
and rename the whole directory into place. Store the workflow, supervisor
and all assigned instructions once. Keep the provider's opaque IDs in
`sessions.json`. Reject replacement or reuse by a different instance.
A missing binding for a previously bound session is an error.

GET `runs`, `runs/<id>` and `runs/<id>/snapshot` serve the list, details
and original text. The registry supplies the current root after an
explicit `dotvibe reconnect`. For an attached worktree check its Git
common directory and branch before continuing. A mismatch pauses the run.
No operation removes a worktree or copies run files into the project.

## Extend a run

An enabled plugin with `runData: true` receives only its own run ID and
data in a scoped call. The daemon checks the original file and approval
again after the worker returns. It writes accepted data under the run's
`plugins/<id>/` directory. Run events follow committed changes. A failed
subscriber cannot undo progress. The UI requests views independently
and renders their output as plain text. See the [API reference](../api/plugins.md).
