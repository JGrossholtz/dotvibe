# dotvibe · Agents and workflow runs

## Edit portable definitions

The project shell owns **Workflow** and **Runs** and keeps one workflow
draft mounted. Enabled packages contribute tabs with `projectTab`.
[Multi-agent](../../plugins/multi-agent/) declares `assignments` for
its editor and step controls. Its handler builds the model and effort
fields, validates preferences and explains how to use native subagents.
For every delegated workflow, the host explains `resolve`, the initial
`bind` and subsequent reuse before `advance`. These instructions remain
available when the assignment plugin omits its optional context handler.
Local packages use the same contract. The browser renders safe controls.
Plugin code stays in the worker.

The daemon serves the following operations under `/api/projects/<id>/`.

| Operation | Contract |
| --- | --- |
| GET `plugins` | Read model and effort choices from enabled manifests without invoking handlers. |
| GET `plugins/<plugin-id>/editor` | Ask the approved handler for fields. Attach profiles, Markdown and revisions for the browser. |
| PUT `plugins/<plugin-id>/profiles/<agent-id>` | Ask the handler to validate display name and preferences. Recheck approval, project settings, user configuration, model choices and file revisions before writing. Use the protected supervisor save for `project`. |
| PUT `workflow` | Save the graph with named sessions and assignments in one revision. |
| GET `start` | Prepare the effective workflow, instructions and plugin context. Return a startup revision without creating a run. |

Store names and preference IDs in `.vibe/plugins/<plugin-id>/agents.json`.
Compute each profile revision from its metadata and instruction file.
Keep unrelated profiles intact. Each file is replaced atomically. A
filesystem failure between writes may require a reload. Editing profile
preferences leaves the workflow and run input revision unchanged.
An explicit step override belongs to the workflow. For example,
`step.plugins["multi-agent"].effort` stores the chosen level ID.
This value enters the run revision and snapshot with the other step fields.

The graph uses stable keys, including `primary` for the supervisor.
Its default name is Main. Each additional instance requires a name
unique within its owner. The editor records its plugin ID in each new
secondary instance. An older instance without this field uses the active
editor. Inactive assignments revert to the built-in main session.

Preview and `run begin` use the same preparation. The startup revision
covers the snapshot hash, the editor resolving delegated assignments and
the ordered plugin IDs and text contributed to the prompt. Recheck the
files, approvals, settings, configuration and state across asynchronous
context calls. A stale prompt creates no run. The separate `run.revision`
continues to verify just the files in the frozen snapshot.
The CLI allows ten seconds for `begin` to cover the two successive
2.5-second handler deadlines plus local I/O. A failed `run.started`
subscriber returns a warning with the new run ID.

Record `pluginIds` at publication from active step namespaces, nonempty
context contributions and the delegated assignment editor. For older
records, protect the recorded assignment editor. Consult running records
on each `settings.json` change or deactivation and across registrations
on account edits or uninstall. A conflict returns HTTP 409. Pausing
releases the lock. Profile edits remain available for future runs.
Resume checks the frozen editor even when the first
delegated step is still ahead. Step additions stay frozen across changes.

The pause command writes only progress and can release locks when a
snapshot needs repair. Returning a problem with the pause response
keeps that failure visible. Resume still verifies the snapshot. Lock
checks consider readable records independently. Listing damaged history
identifies the run and its `run.json` for repair.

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
Each successful `advance` appends the completed visit to `run.json` in the
same atomic write as the next step or completion at `end`. Attach the exit
note to the visit. A pause preserves the current step. Resume requires
confirmation in the original conversation.

The detail response numbers visits from one in execution order and resolves
titles and exit conditions from the frozen graph. A missing `history` array
marks the run as `historyIncomplete`, including after its next save. The list
omits visit details. Reject progress larger than the 2 MB read limit before
replacing the last readable record.

Use the [user history layout](../spec/runs.md#user-history). An isolated
profile uses `$DOTVIBE_HOME/state/runs`. Build the snapshot in a private
temporary directory beside the destination, verify the input revision
and rename the whole directory into place. Store the workflow, supervisor
and all assigned instructions. When plugin fields contribute instructions,
`snapshot/skills.md` contains the effective prompts and `snapshot/source.md`
preserves the original saved workflow. `resolve` returns the frozen prompt.
Keep the provider's opaque IDs in
`sessions.json`. Reject replacement or reuse by a different instance.
A missing binding for a previously bound session is an error.
For a delegated step, `resolve` sends only the step ID, instance ID and
binding status to the approved assignment handler alongside its settings.
The host verifies that the action matches the binding and the run is
still current before supplying the exact provider ID to the supervisor.
The plugin can decline resolution. It cannot replace a binding.

GET `runs`, `runs/<id>` and `runs/<id>/snapshot` serve the list, details
and original text. The registry supplies the current root after an
explicit `dotvibe reconnect`. An explicit run ID and matching attached
folder take precedence over a separate project registration there.
Commands without a run ID use the folder's registration. Before dispatching
a plugin command for an unfinished run, check the attached worktree's Git
common directory and branch before continuing. A mismatch pauses the run.
No operation removes a worktree or copies run files into the project.

The daemon assigns the next project number when it publishes a run.
Older records without a number take the unused numbers in creation
order, with the run ID breaking ties. A read leaves the files intact.
The next progress update persists the number. The UUID remains the
identity for commands, storage and session bindings.

The daemon caches active run positions until progress changes. It matches
the full `workflowRevision` against the saved workflow for both core
and plugin [notifications](plugins.md#step-notifications). The combined
input revision also covers agent files and is unsuitable for this match.
The core turns matching positions into numbered triangles with a status
color, an accessible label and a link to **Runs**. The workflow renders
them alongside any plugin contributions using the same controls.

## Extend a run

An enabled plugin with `runData: true` receives only its own run ID and
data in a scoped call. The daemon checks the original file and approval
again after the worker returns. It writes accepted data under the run's
`plugins/<id>/` directory. Run events follow committed changes. A failed
subscriber cannot undo progress. The UI requests views independently
and renders their output as plain text. See the [API reference](../api/plugins.md).
