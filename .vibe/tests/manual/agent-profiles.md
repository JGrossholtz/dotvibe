# Acceptance tests for reusable agent profiles

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-AGP-001 | REQ-AGP-001 | Select **None** for a manual stage. Visit manual, action, gate, and event stages and verify that no agent starts. Try publishing assisted and autonomous stages without profiles. Both show a correction prompt and block publication. |
| MT-AGP-002 | REQ-AGP-002 | Define `developer` once and select it for `dev` and `fix`. Reopen the editor. Both stages show the same instructions file, runner, provider, and model. Verify warnings for a missing file, duplicate ID, and unknown reference. |
| MT-AGP-003 | REQ-AGP-003 | Run `dev`, fail a test, and enter `fix` with a compatible implementation session. Verify continuity and the new evidence. Reuse the profile with `fresh` and on a second ticket. Both start separately. Verify that independent review starts read-only without the implementation conversation or pauses if isolation fails. |
| MT-AGP-004 | REQ-AGP-004 | Change the developer instructions and publish a new revision. Confirm that a new ticket uses it while an active ticket stays pinned. Cancel migration, then confirm it. Check the revision history, preserved ticket ID, and rejection of the old session. Removing a referenced profile blocks publication. |
