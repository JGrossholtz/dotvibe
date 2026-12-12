# dotvibe acceptance scenarios

Design 0.4 · December 12, 2026 · Draft · Product acceptance tests pending

Automate these checks where practical. The scenarios describe the intended product. A successful demonstration covers only the behavior it exercises.

| ID | Requirements | Scenario and expected result |
|---|---|---|
| AT-01 | DV-INIT-01, DV-INIT-02, DV-INIT-03 | Run setup on a clean machine. It detects dependencies and respects a declined installation. A second run preserves files. Doctor distinguishes errors from warnings. |
| AT-02 | DV-STORE-01, DV-STORE-02, DV-STORE-03 | Initialize the same repository in each storage mode. In both external modes, source `git status` shows no added dotvibe files. The knowledge base remains readable separately. |
| AT-03 | DV-TKT-01, DV-TKT-04, DV-TKT-06 | Create a standard P1 ticket targeting `origin/release/2.1`. Check the actual base and worktree. Add a meaningful change and verify the draft PR. Interrupt and retry creation. Each resource exists once. |
| AT-04 | DV-TKT-02, DV-TKT-03, DV-TKT-07 | A person and an agent exchange messages, a question, text, PNG, PDF, and MP4 files. Reopen the ticket. The thread and attachments persist, the answer links to the right question, and unavailable media is flagged. |
| AT-05 | DV-SDD-01, DV-SDD-02, DV-SDD-03, DV-SDD-04 | Give an agent all three documentation layers and the test context. It proposes a spec diff for review. The test result links to its requirement and the exact commit tested. |
| AT-06 | DV-FLOW-01, DV-FLOW-02, DV-FLOW-03, DV-FLOW-04, DV-FLOW-05, DV-FLOW-06 | Move boxes, add a stage, and define a Test to Development loop. Compare YAML. Verify bounded retries, rejection of a gate bypass, and preservation of the active ticket’s workflow revision. |
| AT-07 | DV-AGT-01, DV-AGT-02 | Run Codex and Claude Code headlessly in a test worktree. Events are visible, canceling stops execution, and an invalid result leaves the ticket in place. |
| AT-08 | DV-AGT-03, DV-AGT-04, DV-AGT-05 | Open a native agent from the viewer, propose a workflow change by prompt, and inspect its diff. Stop automation before takeover, post a message through the CLI, then return the ticket to the workflow. |
| AT-09 | DV-WRK-01, DV-WRK-02, DV-WRK-03, DV-WRK-04 | Worker A has Git and Node.js. Only authorized worker B has a hardware test bench. Only B starts the hardware stage. The GitHub assignee stays independent. A second local run is rejected. Distributed exclusion remains unverified. |
| AT-10 | DV-GH-01, DV-GH-02, DV-GH-03, DV-GH-04 | In External Git mode, approve both PR head SHAs and simulate a partial merge. The ticket stays in `merge_pending`. Reconciliation avoids redeployment. Changing either head invalidates the affected approval. |
| AT-11 | DV-NFR-01, DV-NFR-02, DV-NFR-03, DV-NFR-04, DV-NFR-05 | Disconnect the network and restart the daemon. It marks remote state stale, reports a Git conflict, and avoids assumed success or force pushes. Confirm loopback binding, review of untrusted instructions, and a secret-free cache export. |
| AT-12 | DV-UI-01, DV-UI-02, DV-UI-03, DV-NFR-07 | Open Doctor, repositories, paths, AGENTS.md, and workflow settings. Change a local path and verify shared Git data stays unchanged. Use the keyboard to inspect a session and access its controls. |
| AT-13 | DV-NFR-06 | Attach an oversized file and a document containing unsafe active content. Verify access and hash checks. Nothing runs or publishes automatically. |
| AT-14 | DV-AGT-07 | In the future dictation workflow, dictate a request in French. Review and edit the transcript, then cancel or send. Keyboard input remains available after microphone denial or network loss. |
| AT-15 | DV-GH-05 | In the future remote viewer, inspect published state and its timestamp. An offline worker appears unavailable. The relay receives only authorized events. |

Record the environment, tool versions, tested revisions, result, artifact references, and actor for every run. Require deterministic checks even when a reviewer approves or an agent reports success.
