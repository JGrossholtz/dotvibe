# Agentic acceptance protocol

Each `AG-NNN.yaml` is a test assignment for an independent agent. Each `AG-RN.yaml` is a release exercise. These are instructions with observable expectations. The bootstrap CLI reads and validates them locally. It does not execute product tests or invoke a provider.

## Example assignment

> Read .vibe/agents/test.agent.md and run AG-200 against the specified candidate using a disposable fixture. Do not repair the implementation. For each expectation, record observed evidence. Report pass, fail or blocked. Keep all human approvals external to the test agent.

1. Run `python tools/dotvibe.py case AG-200` and `python tools/dotvibe.py brief DV-200`. Inspect the linked task, pinned requirements and relevant contracts. For release cases, inspect the release record and use its task list as the scope inventory. Use the original procedure in `acceptance_test` as a companion check.
2. Record actor, platform, runner if any, full source SHA, knowledge revision, test revision and any local changes. If a pinned input cannot be identified, report BLOCKED. Use a disposable workspace and synthetic data for side effects. A mock may exercise a local adapter contract. It cannot satisfy a test that requires real provider behavior, a real user, a second machine or a real dotvibe change.
3. Perform the case steps through supported product interfaces. For Git tests, compare refs, content hashes, status and worktree inventory before and after. For dialogue, use question IDs, acknowledged sequence numbers and worker events. Measure display latency separately from inference. For version events, use a controllable clock and inspect effect counts.
4. Record the observed value of each expected condition. Check relevant assertions in the linked manual procedures. A procedure can span several tasks. Report the untested remainder separately. Preserve prior evidence on rerun.
5. Return FAIL if an observed expectation is contradicted, including unintended side effects. Return BLOCKED if required observations are missing and there is no observed failure. Return PASS only if all required assertions hold with evidence on the correct revision. A case that has never been attempted is NOT RUN. Approval and shipment remain separate decisions.
6. Copy the [result template](result-template.yaml) under the ignored `.vibe/.local/runs/<run-id>/` directory for a real run. Retain the minimal approved metadata and evidence references in the ticket. Never store raw provider transcripts, credentials, private paths or binary recordings in shared Git. Follow the [retention rules](../../docs/specs/artifacts.md).

For R1 the dialogue and prototype paths must both work on real project changes. For R2 use two distinct people and machines. For R3 require candidate and evidence reconciliation. R4 records experiment decisions only. A negative research result can be useful and never constitutes production acceptance.
