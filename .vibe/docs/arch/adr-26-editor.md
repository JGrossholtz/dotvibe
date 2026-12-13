# ADR-26 · Use one workflow draft for the visual editor and CLI

Proposed for [DV-217](../../tickets/DV-217/ticket.md) and [DV-218](../../tickets/DV-218/ticket.md). This extends [ADR-07](adr-07-runtime.md) and [ADR-09](adr-09-workflow.md).

## Context

The [graph editor](../specs/viewer.md#5-workflow-editor) and an external proposal must agree on a single entry, permanent stage IDs and named outcomes. Moving a stage must preserve every branch, including returns. Drafts may be incomplete while an operator connects a route. Live tickets keep their original workflow.

## Proposal

1. Keep the workflow YAML shape. Store display names on stages, directed outcomes in each stage's transitions and positions in the layout map. The server validates a graph proposal against the current draft and profile registry. The normal draft revision, receipt and conflict checks apply to both clients. Preserve comments on untouched YAML.
2. Use HTML buttons for stages and named outcomes, with SVG paths and visible arrowheads. Offer equivalent inspector controls and keyboard movement, panning and zoom. Treat the viewport as local display state. Load the editor on demand.
3. Keep the worker's draft in its existing private journal. Allow an isolated stage in a draft. Reject malformed IDs, duplicate outcomes and dangling destinations. Validate reachability, completion, executable routes and protected gates separately before explicit publication. No editing or simulation command starts a runner or moves a ticket.
4. Share a pure route check between browser and worker. Count visits and transitions with the same limits in the simulator and the ticket engine. Keep simulation choices and the last 60 graph edits in browser memory. A JSON import checks the original keys and current registry before replacing local edits. Saving remains explicit.
5. Check every named outcome against the worker before publication. Report missing failure and return paths while the draft is still editable. A real abandonment uses the existing viewer decision and transition journal. Only that command can close a visit and end priority.

## Trade-offs

[React Flow](https://reactflow.dev/learn/advanced-use/accessibility) provides focus, panning and keyboard movement. Its [save and restore example](https://reactflow.dev/examples/interaction/save-and-restore) illustrates the separation of graph and viewport. A small HTML and SVG view avoids a second graph representation and extra build dependencies for this editor. It leaves connector layout, keyboard focus and pointer handling with the application. Exercise them with real browser interactions, parallel exits, returns and narrow screens. Reconsider the library if complex diagrams require more interaction or routing support.

## Verification

- Edit a proposal with the CLI. Reopen it in the viewer, save a second change and compare graph and layout after restarting the worker. A stale copy must leave newer changes intact.
- Create a stage using the keyboard. Move it and compare outgoing and incoming arrows. Rename or redirect an outcome and insert a stage on one arrow. Verify a duplicate leaves both exits available.
- Follow the [route exercise](../../../README.md#rehearse-a-route). Compare the visit history, terminal outcomes and unchanged execution count. Check that deleting a stage lists every affected exit. Undo a closed loop and compare an exported graph after reopening.
- Inspect the active YAML, running ticket and worker activity before and after the exercise. Require the separate publication and migration commands to change defaults or active work.
