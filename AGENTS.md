# dotvibe engineering entry point

Read [START_HERE.md](START_HERE.md) and [project instructions](.vibe/AGENTS.md) before selecting work. The user's current assignment takes precedence over the suggested starting point.

1. For a new implementation, start with [DV-200](.vibe/tickets/DV-200/ticket.md). Run `python tools/dotvibe.py brief DV-200`. Inspect the linked specification, parent, discussion and test. Implement one task at a time unless asked to cover a larger scope.
2. Follow [development instructions](.vibe/agents/dev.agent.md) and [ticket instructions](.vibe/agents/ticket.agent.md). An epic is a progress record. Verify prerequisite outcomes before using a dependent task. The release plan is a scope proposal, not a record of acceptance.
3. For an independent test, follow the [test agent instructions](.vibe/agents/test.agent.md) and the [case protocol](.vibe/tests/agentic/README.md). Preserve prior messages and reference evidence by ID. Report missing facilities honestly.
4. Keep product code separate from `demo/` and the bootstrap reader. Preserve the existing repository layout where practical. The current snapshot leaves the production stack open. Record a minimal technical decision if needed. Use US English, stable IDs and localizable product text.
5. Check `python tools/dotvibe.py check`, the applicable native tests and a focused regression before reporting. Regenerate the reader and trace matrix when source records change. Include relevant Ticket, Spec and Requirement trailers if a commit is requested. Never claim a human approval or a release on the strength of a demo.

The project has no preconfigured remote, provider credentials or running automation. No external publication, destructive cleanup or purchase is implied by these instructions.
