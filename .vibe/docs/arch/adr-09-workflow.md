# ADR-09 · Publish a workflow and migrate tickets separately

Status is proposed for [DV-216](../../tickets/DV-216/ticket.md). This decision covers local publication of the standard workflow. It grants no Git operation, execution permission, release or change to this project's active workflow.

## Context

A shared developer profile can affect Dev and Fix together. Changing the session policy for Fix can also split two visits that previously shared a conversation. [REQ-AGP-003 and REQ-AGP-004](../specs/agent-profiles.md) require compatible bindings, an explicit migration and auditable history. [DV-FLOW-06](../specs/product.md) protects work in flight.

## Proposal

1. Keep the editor draft private. Review the YAML differences, affected stages, profile IDs, paths and instruction digests. Require a separate viewer action on that exact preview. Check the registry, reachable terminals, bounded returns, review isolation and approval gates before activation. Leave unconfigured runners unavailable.
2. Keep normalized snapshots under their SHA-256 names in the knowledge tree. Use a new instruction path for a new version and retain the prior file while its tickets are active. Never copy instruction bodies into tickets, snapshots or browser responses.
3. Journal the reviewed source pair locally before replacing either file. Finish an interrupted write only if each file still has its expected old or new contents. Bind the receipt to the project, workflow digests and snapshots. Publishing sets the default for new tickets. Recheck old instruction bytes and the local chain of reviewed replacements before dispatch from a previous snapshot. Direct edits and missing proof require reconciliation.
4. Offer a separate ticket preview with affected visits, policies, profile changes, sessions, pending work and obsolete decisions. Require an idle, verified checkout and a second viewer confirmation. Preserve the branch, files, ID and history. Restart at Spec with a new visit and context, subject to both sets of retry limits. Keep prior binding metadata privately for audit and retire the native session and pending continuations together with the ticket receipt.

## Consequences

The extra Spec visit can cost time even for a small policy change. It keeps earlier tests and human decisions from acquiring broader authority after migration. Keep the existing revision when no restart is warranted. A second worker can read the snapshots and history from Git. It cannot inherit private authority from a portable hash or a user name in YAML.

[ADR-16](adr-16-continuity.md) governs session selection. Shared setup alone grants no permission to reuse a handle. The graph editor and route simulator have separate cases in DV-217 and DV-218. The prototype revision proposal in DV-276 stays separate.
