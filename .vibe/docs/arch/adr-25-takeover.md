# ADR-25 · Reserve a ticket through native exit and review

**Proposed for R1 on December 13, 2026.** [DV-225](../../tickets/DV-225/ticket.md) applies DV-AGT-03, DV-AGT-04 and DV-UI-03 to [IF-03](catalog.md#if-03--work-session).

## Context

A turn can still be writing when a person asks to take over. A waiting answer can wake a worker between cancellation and terminal startup. A terminal can exit without proving that the proposed change is safe.

## Proposal

Record a durable hold on the assigned checkout before requesting cancellation. Preserve the active run until the supervisor observes closure. A waiting hold blocks new writers without consuming an execution slot. Reserve a slot for a terminal launch. Require a separate viewer command to return control after the user checks the files and notes. Keep the original stage visit and expire obsolete execution previews.

Require a private worker opt-in and review the exact profile, executable, login mode, network access and ticket projection. Check the requested model against the worker's visible catalog again at attachment. Use the local terminal or [GNOME Terminal](https://manpages.debian.org/unstable/gnome-terminal/gnome-terminal.1.en.html) with fixed arguments. Verify the waiting CLI and terminal device before attaching. Preserve the [Linux process boundary](adr-18-local-actions.md) and start the [Codex CLI](https://developers.openai.com/codex/cli/reference/) with a temporary home and a read-only workspace. Keep source files and worker credentials outside.

Expose the same three scoped CLI commands through a private socket and a [Codex MCP server](https://learn.chatgpt.com/docs/extend/mcp) using [stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports). A reviewed note returns its public message ID and appears in the existing discussion. Native agents cannot grant authority or change stages. Record ownership events and note references without saving the terminal conversation.

## Consequences

The browser needs no shell transport. The user can inspect and edit files directly in the reserved worktree. Only one local worker supervises the handoff. A lost supervisor leaves an unresolved hold. Never infer that a lease is safe to release from elapsed time alone. The connection deadline only cancels an unclaimed launch on a live supervisor.

The initial adapter requires a Linux terminal and Bubblewrap. Automatic desktop launch is optional. The model in the journal is the requested startup model. Later choices inside the native client are outside this worker's observations. A protocol double verifies the handoff and scoped commands. Live inference, other providers, project-wide sessions and other operating systems require separate checks.
