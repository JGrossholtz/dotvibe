# ADR-31 · Let the developer guide a human through the tested change

December 14, 2026 · Proposed for [DV-293](../../tickets/DV-293/ticket.md)

## Context

The [initial print route](adr-28-print-workflow.md) could present a diff and passing tests at Merge. Neither tells a product manager how a feature feels to use. The owner wants to try it with the original developer before deciding to integrate it.

## Decision

Use revision 6 for newly seeded print projects. Preserve the exact revision 5 route and instructions for existing projects. Keep the main project workflow pinned independently. Extend the [sample agent contract](adr-29-workflow-agents.md) only on the new route.

- IF-02 and IF-05 · When the developer passes focused checks, render the baseline and candidate from their committed modules using a bounded example. Keep the original SVG output in private worker storage. Retain IDs, digests, commit, context and check references with the ticket. Document the expected result separately from observed output. Recheck availability, integrity and the test chain before a decision.
- IF-03 and IF-06 · Use the same developer profile and implementation group for assisted Human validation. Require the exact verified conversation. A follow-up can only produce guidance. A correction requires a distinct decision to return to Development. A fresh independent reviewer gets no private developer discussion.
- IF-01 and IF-04 · Offer a comparison and a guided trial from chat. The running loopback worker can serve the sample without another listening port or a new server grant. Run the exact candidate with review inputs in an isolated child. Never place candidate markup into the page DOM. Show observations and allow a local image download. Keep integration and delivery separate from the revision-bound human decision.

## Consequences

The print example exercises pictures, functional summaries, assisted questions and repeatable trials. It has no application animation to record. General video capture, arbitrary service commands and the full artifact library require separate work. The sample provides no authority to deploy a real project or to approve a release.
