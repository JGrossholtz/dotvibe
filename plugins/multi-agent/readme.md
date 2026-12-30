# Multi-agent

**Status** · In preparation. The [workflow specification](../../doc/spec/multi-agent.md)
describes the proposed behavior and acceptance tests.

The project's **Agents** tab lets you name every agent, choose its model
and reasoning effort, and edit its `AGENT.md`. The supervisor uses the
same editor as the other agents.

The supervisor delegates each assigned step to a native subagent. For
example, `builder` implements a change and `reviewer` checks it in a
separate conversation. If the review calls for changes, the supervisor
resumes `builder` with the feedback.

## Package and project files

This directory is the source of the bundled `multi-agent` plugin. Its
manifest (`plugin.json`) and handler (`index.cjs`) will live here together
and follow the [plugin API](../../doc/api/plugins.md).

On a fresh installation, **Multi-agent** will appear unchecked in
**Home → Plugins**. Each project must enable it separately.

| Project path | Purpose |
| --- | --- |
| `.vibe/agents/<agent-id>/AGENT.md` | Instructions shared by the agent's sessions |
| `.vibe/skills.md` | Named instances and step assignments |
| `.vibe/plugins/multi-agent/` | Agent display names, models and reasoning effort |

The supervisor keeps live conversations for the duration of a run.
