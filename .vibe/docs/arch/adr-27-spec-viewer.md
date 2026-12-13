# ADR-27 · Let the local owner grant a Spec discussion in the viewer

Proposed for [DV-278](../../tickets/DV-278/ticket.md). This extends [ADR-04](adr-04-codex.md).

## Context

The local viewer can open a worktree and answer questions. Only the owner CLI could start a reviewed discussion. Activating a paid provider when opening a worktree would combine a local Git operation with disclosure to a different system.

## Decision to evaluate

Keep the existing single-use code and tab session. The worker owner opts in for that session with `view --allow-spec`. The server retains the permission in memory. An ordinary link, project file, profile edit or URL parameter cannot enable it. A scoped viewer can review and grant a positive number of discussion turns for an eligible Spec visit. Reject arbitrary prompts, profile or model overrides, recovery, revisions and other owner operations.

Use the existing reviewed turn command. Derive a transient display of the request, selected requirement sections and eligible message changes from the same input used to calculate the grant. Leave that display out of the run journal, event stream and CLI receipt. Check the reviewed digest and current ticket again on confirmation. Reuse an existing receipt on an identical retry. A continuation after a matching answer uses the remaining allowance. Approval of a proposal is an independent action.

## Trade-offs

The owner needs a dedicated viewer link. Keeping the daemon credential private preserves the narrower authority of existing viewers. The permission applies to eligible Spec discussions across the local project for the lifetime of the tab session. Restarting the worker invalidates that link and session. A confirmed allowance follows the existing durable discussion rules across a restart. Choose one turn to review each continuation separately. An authenticated multi-user service would require a separate delegation model.

## Compatibility observation

On December 13, 2026 the Linux browser exercise at `302f0a0ef8adfcc7f9d31e57fe8238942b033c94` confirmed one two-turn discussion using Codex CLI 0.177.4 and `gpt-6.3-astra`. The real agent asked for a paper size. Its proposal reflected the answer and the one selected margin requirement. The viewer remained in Spec awaiting a decision. The disposable project had no remote. The exercise used no private project text. It provides no live inference result for Sol.

Verify with the [permission tests](../../../test/discussion-grant.test.mjs) and [AG-278](../../tests/agentic/AG-278.yaml).
