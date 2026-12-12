---
id: SPEC-PROTO-001
parent: SPEC-PLAN-001
title: Manual prototyping
revision: 2
status: draft
locale: en-US
---

# Manual prototyping

Developers can try an idea before deciding what to specify or ship. The ticket captures the original question, experiments, and decision. The developer chooses what to reuse.

## REQ-PROTO-001 — Create a prototype or switch an existing ticket

Choose **+ Ticket → Prototype**, enter a title, and select the repository and starting branch. The defaults are `kind: task`, `type: prototype`, and the `prototype` workflow. The target version is optional. Creation starts no agent and opens no PR.

On an existing task, **Switch to prototyping** pauses automation and waits for the active run to stop. Before the user confirms migration, show the current stage, checks to repeat, and proposed workflow revision. Save the original workflow and preserve the ticket's ID, type, links, discussion, and attachments.

## REQ-PROTO-002 — Open or reopen the working directory

**Open folder** prepares an isolated branch and worktree on the selected worker. The ticket shows the absolute path with a copy action, branch, and starting commit. In External Git mode, show the documentation path as well. Reopening the folder restores access to the same files, including uncommitted edits.

If the folder is missing or belongs to another task, explain the mismatch. Offer to locate the original folder or rebuild a workspace from a known revision. Identify any local changes that cannot be recovered before proceeding.

## REQ-PROTO-003 — Experiment manually

Open an editor or terminal in the folder, modify code, build, and run any experiments. The developer can start an interactive Codex or Claude Code session with ticket context. The daemon blocks concurrent automated work in that workspace.

Attach measurements, diagrams, videos, or notes to the discussion. Identify the tested revision and disclose local changes. Closing the terminal leaves the prototype available for later work.

## REQ-PROTO-004 — Turn findings into a spec proposal

**Propose a spec** lets the developer select observations and evidence, then draft a child spec or revise existing requirements. An agent can help draft the text on request. Show IDs, links to the prototype, and the documentation diff before submitting it for review.

The proposal can follow its own approval workflow. Approval leaves the software's target branch unchanged. Keep observed behavior separate from the proposed requirements.

## REQ-PROTO-005 — Abandon an experiment and preserve its history

**Abandon** records who closed the experiment, when, and why. Links, evidence records, and submitted proposals remain accessible under their retention policies. Closing an experiment cannot satisfy a dependency requiring integrated code or count as a delivery, even with a target version. Explicitly reopening it preserves the ticket ID.

**Clean up folder** is a separate action. Check for active sessions, modified, untracked, or ignored files, and commits worth keeping. Block removal while a session is active or work to retain remains unsaved. Branch deletion requires a separate decision.

## REQ-PROTO-006 — Integrate selected changes

**Prepare integration** refreshes the remote target and lets the developer select commits or individual diff hunks. Review the selection on a clean working branch. Link the resulting changes to the experimental commits, specs, and requirements.

When needed, **Resume normal workflow** restores the original workflow or prompts for one on a new prototype. The engine identifies which stages must run again. On conflict, preserve the selection and list the affected files. On resume, recompute the diff and rerun affected checks against the final candidate. Integration requires passing all applicable tests, reviews, and branch checks. The release manifest records what shipped.
