# Workflow graph acceptance

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-GRAPH-001 | REQ-GRAPH-001 | Add a manual stage, move and rename it. Insert another on Failed. Verify stable identities, retained outcome and the previous target. |
| MT-GRAPH-002 | REQ-GRAPH-002 | Draw an exit to an earlier stage, rename it and redirect it. Try a duplicate name at the same source. Confirm rejection and retry with a unique outcome. |
| MT-GRAPH-003 | REQ-GRAPH-003 | Walk a correction loop, a spec revision and both abandonment routes. Check distinct end states, the visit limit and retained work after an actual abandonment. |
| MT-GRAPH-004 | REQ-GRAPH-004 | Delete Fix after reviewing its incident edges. Inspect missing routes, undo, redo, then create a closed cycle. Confirm the graph fails validation. |
| MT-GRAPH-005 | REQ-GRAPH-005 | Export and reopen a draft. Compare stage IDs, positions and transitions. Simulate rejection, correction and completion. No runner starts and no ticket changes. |
