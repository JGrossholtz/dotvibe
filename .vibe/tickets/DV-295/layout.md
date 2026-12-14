# Keep supporting records beside the active conversation

December 14, 2026 · [DV-295](ticket.md) · Owner direction following the [conversation preview](../DV-287/ticket.md).

Apply section 3 of the [viewer specification](../../docs/specs/viewer.md). Give the current stage and conversation most of the width. Use the same reading order and interaction principles in the ordinary project viewer and Print Studio. Keep the underlying ticket, not a local mockup, authoritative.

## Left pane

- Show the authored description. Preserve the request and its original language. Keep the human's clarifications from Spec accessible as the ticket moves. Separate notes, agent proposals and approval records from the user's request.
- Show the actual branch, target and release. A target branch before work starts is distinct from an existing work branch. An unscheduled task can still have a priority.
- Link involved specifications and definitions of the related modules or classes when project records identify them. Identify a draft, committed revision or project reference as such. Avoid inventing an affected class or implying that an entire model changed.
- In Print Studio, label the inherited specification **Starting specification**. Keep the source revision inside the document. Show **Draft** for proposed wording. Only after the owner approves the diff, show **Approved** and the ticket specification commit on the card.
- Provide direct access to the current validation evidence and show the actual list of ticket commits. Each commit opens a separate inspection with its exact diff. A link can reveal more information without abandoning the discussion. Preserve earlier decisions, stage evidence and access to history.
- A missing relationship or inaccessible artifact stays explicit. A ticket at Backlog should work with an empty list. Do not copy secrets, session handles or files into the ticket to fill a section.

## Right pane

- Start with the current stage and its one-based position in the ordered workflow definition. Count the visible stages including Backlog and Done. This position changes on a return. It is not a prediction of remaining work. Use the ticket pin where available and suppress a misleading count when its route cannot be resolved.
- Show current actor activity, the conversation, the eligible reply field and the current actions. A private note stays distinguishable from a message to the agent. Preserve the active input, keyboard focus and the user's reading position when records update.
- Keep extended controls and diffs outside the conversation. Moving or resizing panels never grants access, starts an agent, advances a stage, submits a draft or performs a Git operation. Keep the most recent feedback readable on a narrow screen, with context in reach.
