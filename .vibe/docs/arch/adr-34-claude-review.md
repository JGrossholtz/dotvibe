# ADR-34 · Use the local Claude Code CLI for an independent reviewer

Proposed for [DV-298](../../tickets/DV-298/ticket.md), extending [ADR-29](adr-29-workflow-agents.md), [ADR-30](adr-30-discussion-access.md) and [ADR-33](adr-33-stage-settings.md).

## Context

The owner selected Claude Opus 5.5 to review work by the existing authors. A reviewer needs one restricted request and a typed verdict. Sharing a developer session, personal CLI configuration or repository checkout would defeat that separation.

## Decision to evaluate

- **IF-01 and IF-03** · Use the existing Agents and column controls. The worker declares allowed models and programs. A profile holds only the public configuration. Gate the fixed route by role. A failed login for the independent reviewer can leave earlier stages usable. Warn the owner before access and pause before review until permission covers the available identity.
- **IF-06** · Launch the native executable by descriptor in a separate Linux namespace, with a temporary home and no project mount. Mount only the selected login file read-only. Prevent ambient keys, plugins, scripts and arbitrary tools. Check the CLI and account without transmitting the request. Confirm the full model ID and requested effort with the CLI before sending the restricted JSON input. Verify the model in the generated messages and accept only the two required verdict fields. Keep native events, identifiers and reasoning private. Cancel the child on Stop. Never resume the reviewer.
- **IF-02 and IF-04** · Reuse the tested review input, journal and transition rules. Keep the review binding separate from the author binding so replacing a login need not lose developer continuity. Preserve interruptions, prevent automatic retries and require renewed permission after a change. Leave old projects, active settings, script-only exercises and Git targets intact.

## Consequences

The [Claude Code interface](https://code.claude.com/docs/en/cli-reference) and [structured output](https://code.claude.com/docs/en/headless) avoid an additional hosted API or key. The local login can still be unavailable or expire. The worker must pause if a CLI version cannot advertise and enforce the expected contract. The first implementation covers the sample reviewer on Linux. An isolated protocol check cannot establish a working subscription or satisfy the real provider case.
