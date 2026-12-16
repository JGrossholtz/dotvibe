---
id: SPEC-SBOXCLI-001
parent: SPEC-DOCREV-001
title: Documentation commands in the agent sandbox
revision: 1
status: draft
locale: en-US
---

# Documentation commands in the agent sandbox

## REQ-SBOXCLI-001 — Run documentation commands from the granted checkout

Provide a read-only executable at /opt/dotvibe/bin/dotvibe and put its directory first in the sandbox PATH. Support docs list, docs show ID, docs links ID and docs check, including --json, using the same definitions as the local CLI. Resolve the granted worktree even from a nested directory. Support empty PATH grants, installations behind host symlinks and directories with spaces. Never require the host installation tree, worker credentials or a network connection. Do not expose host management commands, write operations or repository overrides through the documentation interface.

## REQ-SBOXCLI-002 — Preserve provider and ticket boundaries

Keep the native session's scoped ticket commands. Resolve documentation only through the approved checkout and preserve existing restrictions for sessions without a sandbox grant. Keep Claude review read-only without shell privileges. Make the CLI available to worktree transports and give read-only reviewers a way to locate documents without running shell commands. Preserve existing approval gates and the private temporary directory.

## REQ-SBOXCLI-003 — Teach the commands

Update default shared and project initialization instructions and the effective full-worktree discovery prompts. Distinguish files in the checkout from pending edits. Explain what to do when no documentation exists and how to verify behavior against implementation and tests. Preserve pinned instructions on existing analyses and customized project content.
