# Multi-agent

Enable **Multi-agent** from **Plugins** in a project. The
[workflow specification](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/multi-agent.md) includes a review loop
and acceptance tests.

The project's **Agents** tab lets you name every agent and edit its
`AGENT.md`, including the supervisor's. Choose a model from dotvibe's
[catalog](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/plugins.md) or keep **Default**. Each provider
plugin enabled in this project supplies its models and their supported
reasoning effort levels. **Start → Copy** ignores these preferences for
all agents.

Define named sessions under each agent, then assign one session to each
step in **Workflow**. For example, Developer can have two sessions.
**Build** implements a change and **Review** checks it in a separate
conversation. If the review calls for changes, the supervisor resumes
**Build** with the feedback.

In **Runs**, copy a conversation command from **Current step**, **Previous steps**
or **Final step** and run it in the working folder. Each visit uses its own
frozen assignment. This option only appears for a bound
session with a matching enabled integration that declares `resumeCommand`.
Providers can add **Open chat** with `resumeLink` to open the recorded
conversation on the device displaying the run. Opening a conversation
leaves the run status unchanged.

## Package and project files

Run `dotvibe plugin agents assignments` in the registered project to
list saved step IDs, agent IDs, session names and workflow instance IDs
as JSON. Supply one or more step IDs to narrow the results.

```sh
dotvibe plugin agents assignments implement review
dotvibe run plugin RUN agents assignments review
```

The second command reads the run's frozen assignments. Replace `RUN` with
the run ID. Use `dotvibe run resolve RUN STEP` for a live conversation.

This directory is the source of the bundled `multi-agent` plugin. Its
manifest (`plugin.json`) and handler (`index.cjs`) live here together
and follow the [plugin API](https://github.com/JGrossholtz/dotvibe/blob/main/doc/api/plugins.md).

The manifest supplies the tab artwork, labels and assignment controls.
The handler builds the model and effort selectors from enabled providers,
checks edits and contributes delegation instructions for workflows that
use secondary sessions. dotvibe renders the controls and saves the user's
instruction text without sending it to the handler.

On a fresh installation, **Multi-agent** appears unchecked in
**Home → Plugins**. Each project must enable it separately.

| Project path | Purpose |
| --- | --- |
| `.vibe/agents/<agent-id>/AGENT.md` | Instructions shared by the agent's sessions |
| `.vibe/skills.md` | Named sessions and step assignments |
| `.vibe/plugins/multi-agent/agents.json` | Agent display names and selected provider, model and effort IDs |

Only the supervisor's main session directs the workflow. Every other
session, including the supervisor's additional sessions, runs as a
separate native subagent for the duration of a run.

The supervisor and subagents share the run's working folder, which
can be a Git worktree. dotvibe keeps the [run history](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/runs.md)
under the registered project ID in the user's state directory. You can
copy the entire `.vibe/` folder without sharing runs or provider session IDs.
