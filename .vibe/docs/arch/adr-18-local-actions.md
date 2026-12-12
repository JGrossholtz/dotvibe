# ADR-18 · Authorize one local check on reviewed inputs

**Proposed for R1 on December 13, 2026.** [DV-221](../../tickets/DV-221/ticket.md) exercises the process boundary for [DV-WRK-02, DV-NFR-02 and DV-NFR-04](../specs/product.md). Human review is pending.

## Context

A checked-out project can change a script, a workflow or a file after review. Worktree separation leaves the rest of the user's machine reachable. The [Node.js permission model](https://nodejs.org/api/permissions.html) assumes trusted code. Use an operating system boundary in addition to an explicit local grant.

## Proposal

1. Show an owner the requested action, required capabilities, selected worker, checked-out revision, workflow digest and the paths and hashes of each input. A worker label only describes availability. Refuse missing capabilities, mismatched selection, manual stages, unresolved gates and unverified inputs.
2. Require a separate action from the owner referencing that exact preview. Recompute the review digest under the workspace lock before launch. Reserve the worker slot durably. A second request for the same grant can recover its outcome. An interrupted launch needs reconciliation.
3. For the first Linux adapter use [Bubblewrap](https://github.com/containers/bubblewrap#sandbox-security) with explicit namespaces, no external network, no host environment, no capabilities, no terminal and a read-only root. Mount the worker's Node runtime and system libraries. Use [read-only data mounts](https://manpages.debian.org/unstable/bubblewrap/bwrap.1.en.html) to pass the reviewed bytes from the assigned worktree under `/workspace`. Omit the rest of the checkout, Git metadata, home, settings and devices. Invoke a Node module directly with an argument array.
4. Discard project output and store only structured execution metadata locally. A process exit code cannot approve the candidate, complete a stage or validate the product. A failing isolation probe blocks execution.

## Limits and checks

This first adapter supports small, self-contained read-only checks. It assumes trusted system libraries, a maintained kernel and an authorized local operator. It cannot grant hardware access, install packages, write a fix or host an authenticated model. A local grant cannot establish another machine's consent. Review resource isolation separately before running arbitrary workloads. Unsupported hosts must explain the wait until another verified adapter exists.

Use AG-221 with a private marker, a missing capability and a changed file between preview and launch. Verify that only authorized bytes are available to the isolated process. Exercise concurrent requests and compare ticket contents, refs, status and worktrees. Keep Windows and macOS trials open.
