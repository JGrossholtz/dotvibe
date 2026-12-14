# ADR-30 · Authorize one conversation without counting calls

December 14, 2026 · Owner direction recorded in [DV-292](../../tickets/DV-292/ticket.md). This replaces the call counters in [ADR-27](adr-27-spec-viewer.md) and [ADR-29](adr-29-workflow-agents.md).

## Context

A person wanted to keep discussing a ticket. The previous grant could run out after the question, after an answer, or between two roles. The counter required the person to predict how many replies an agent would need. It did not measure token cost.

## Decision

- **IF-01 and IF-03** · Keep the explicit owner action, the selected agent and the description of what will be shared. Explain that the provider can charge for work. Remove the numeric field, countdown and renewal actions. Opening, inspecting and adding notes do not initiate inference. Keep Stop available.
- **IF-06** · A reviewed start covers one Spec visit in the ordinary project, or one sample ticket and its displayed roles on the fixed route. A matching answer resumes the same compatible session once. An idle question never polls the provider. Keep a journal of attempts for recovery and review. No call count, default, sentinel or remaining balance gates work.
- **IF-02 and IF-04** · Bind permission to the same worker, project, checkout, instructions and role configuration. Reject stale confirmation. Do not silently broaden an old numeric permission. Keep the saved input and require a current owner review before new provider work on that legacy discussion. Local practice projects can continue directly. Preserve explicit recovery after uncertainty, cancellation and configuration changes.
- A transition policy can still interrupt an automatic failure loop. It counts stage outcomes, never messages exchanged within a stage. Keep the separate decisions on proposed changes, integration and delivery.

## Consequences

The person controls when to send messages and can interrupt work. Provider policies and available quota still apply. The test operator must obtain separate permission to use a real account. Historical results retain their original scope and revision.

## Project access in Print Studio (DV-299)

The owner moved provider consent to Agents. A private worker decision covers tickets on the same project with the reviewed workflow and provider identities. Start discussion remains a separate action on each ticket. Changes require a fresh decision. Revoke project access blocks subsequent provider calls across all configurations. A signed-out Claude reviewer can wait while authorized Codex authors work. No permission is inferred from old tickets.
