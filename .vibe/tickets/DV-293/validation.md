# Proposed functional acceptance for the fixed workflow

December 14, 2026 · [DV-293](ticket.md) · Owner direction for new print projects. The linked requirements retain their existing revisions. Earlier runs remain bound to their original route.

## What changes for the person reviewing the feature

After a successful global run, show **Human validation** between **Global tests** and **Merge**. Explain in product language what changed, who can try it and what to expect. Keep technical checks, code and hashes available on demand. A conversation, a passing test or an agent's recommendation can never substitute for the human decision.

For example, after a change from Letter with 20 mm margins to A4 with 10 mm margins, compare the actual outputs. Show that a 10 mm margin works, a smaller one fails and an explicitly sized page still works. Let a person try a different value without using a terminal or editing code. The local worker already runs the application service. A project that needs a separate service should offer an explicit, scoped start and stop.

## Proposed deltas

- DV-FLOW-01 through DV-FLOW-03, DV-FLOW-05 and DV-FLOW-06 · A passing global run enters an assisted stage with a human exit. Keep the existing failure path. Accepting the reviewed behavior opens Merge for that candidate only. Returning a reason to Development requires new focused checks, independent review, global tests and another human decision. An earlier review stays visible. Integration and deployment still need separate confirmation.
- REQ-AGP-003 and REQ-CTX-001 through REQ-CTX-003 · Reuse the implementation profile, session group and verified context. The developer can guide and answer questions in this stage. Only a separate return allows changes. A missing or incompatible session must pause guidance and explain the problem. Keep the final approval action human-only. Preserve reviewer isolation.
- REQ-ART-001 through REQ-ART-005 and REQ-TRC-004 · Supply functional evidence during development, including a concise explanation, inputs and real before and after images when applicable. For time-dependent features a project may require video. The print example uses static images and a runnable trial. Code diffs are secondary. Retain private media separately, link the exact hashes and candidate to the decision, show availability and expiration, and block approval until missing or expired evidence is recaptured.
- DV-NFR-04 and DV-NFR-05 · A trial uses only the tested module, restricted inputs and local execution. It does not open a shell, send evidence to a provider, modify a checkout, consume an approval or authorize a deployment.

Keep [DV-240](../DV-240/ticket.md), [DV-241](../DV-241/ticket.md), generic workflow editing and release acceptance separate. See [ADR-31](../../docs/arch/adr-31-functional-validation.md).
