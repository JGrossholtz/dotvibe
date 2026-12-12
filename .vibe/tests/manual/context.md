# Agent continuity acceptance tests

Use controlled fixtures for isolation checks. Only the original dotvibe change in MT-CTX-004 counts toward the R1 self-use exercise. These procedures describe planned checks.

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-CTX-001 | REQ-CTX-001 | Start two sibling tickets on the same runner. Verify separate contexts. Fail a deterministic test on the first, return to its implementation stage, and confirm the same compatible session receives the new failure. Open a prototype and a human gate. Neither starts an agent by default. |
| MT-CTX-002 | REQ-CTX-002 | Leave a different ticket as the runner's most recent session. Verify only the explicitly bound handle is used. Change the worker, worktree, runner, instructions, or permitted scope one at a time. Each mismatch explains the fallback and sends no input to the old session. An uncertain launch blocks a second writer until reconciled. |
| MT-CTX-003 | REQ-CTX-003 | Save a checkpoint and expire the handle. Confirm a fresh start recovers verified facts. Move the candidate and verify stale test results lose their authority. Hide an unsaved change and confirm recovery pauses. Give the implementer a unique private test phrase. Inspect the independent review inputs and accessible files for its absence. A changed candidate needs new human approval. |
| MT-CTX-004 | REQ-CTX-004 | Use a real R1 ticket for a test failure, fix, rerun, independent review, and human decision. Replay from the original base without a session. Compare timing, questions, retries, and findings. Keep unavailable usage metrics unknown. Verify the replay neither repeats external actions nor contributes evidence to the release. |
