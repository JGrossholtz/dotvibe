# Multi-agent

**Status** · In preparation. The [workflow specification](../../doc/spec/multi-agent.md)
describes the proposed behavior and acceptance tests.

The project's **Agents** tab lets you name every agent, choose its model
and reasoning effort, and edit its `AGENT.md`. The supervisor uses the
same editor as the other agents. **Start → Copy** ignores the saved
model and reasoning effort for all agents.

Define named sessions under each agent, then assign one session to each
step in **Workflow**. For example, Developer can have two sessions.
**Build** implements a change and **Review** checks it in a separate
conversation. If the review calls for changes, the supervisor resumes
**Build** with the feedback.

## Package and project files

This directory is the source of the bundled `multi-agent` plugin. Its
manifest (`plugin.json`) and handler (`index.cjs`) will live here together
and follow the [plugin API](../../doc/api/plugins.md).

On a fresh installation, **Multi-agent** will appear unchecked in
**Home → Plugins**. Each project must enable it separately.

| Project path | Purpose |
| --- | --- |
| `.vibe/agents/<agent-id>/AGENT.md` | Instructions shared by the agent's sessions |
| `.vibe/skills.md` | Named sessions and step assignments |
| `.vibe/plugins/multi-agent/` | Agent display names, models and reasoning effort |

Only the supervisor's main session directs the workflow. Every other
session, including the supervisor's additional sessions, runs as a
separate native subagent for the duration of a run.
