# ADR-28 · Run a fixed ticket workflow in an isolated local project

Proposed for [DV-280 through DV-283](../../tickets/DV-280/route.md).

## Context

The existing discussion gate records a choice. The manual Design stage cannot apply the two reviewed changes or hand both revisions to a test author. The owner wants to try a complete change before generalizing the workflow. Existing tickets have pinned definitions and may contain private work.

## Decision to evaluate

Use an explicit CLI entry point to initialize an isolated Git project and private worker. Serve the existing Kanban, ticket store, worktree manager and local events. Only the dedicated worker and scoped local viewer can run the fixed route. Keep the route in project YAML. Check the known definition and ticket pin before applying any exit. Opening a downloaded repository or reading YAML grants no authority.

- IF-01 accepts revision-bound, idempotent commands for a single ticket. Changes are visible to other open tabs through board events. The regular viewer cannot authorize work on this route.
- IF-02 and IF-07 compare the actual Git content and the reviewed proposal. Bind each decision to its input, proposed files and exact output. Keep a recoverable record of effects before advancing a branch. Check the expected parent and a clean, bound worktree. Never include a user's extra files in a commit.
- IF-03 and IF-06 use bounded role-specific work. For this project a local rule-based adapter can produce deterministic edits from typed input. Limit it to print settings, the matching contracts, test cases and implementation. Never execute arbitrary project commands. Keep independent review separate from author sessions.
- IF-04 and IF-05 check the stage exit and actual evidence. Distinguish a tested tree from a committed candidate. Require current results before integration and verify the destination again after the local push.

## Consequences

The sample can exercise real commits, correction loops, test failures and local delivery without handing out a provider account or changing the owner's current checkout. The adapter has a deliberately small vocabulary and cannot address arbitrary software projects. A human must still review changed requirements and technical design. Live providers, network destinations, project-specific deployment scripts, full diagram authoring and a configurable runtime require separate verification and authority. The pinned development workflow and release gates continue to apply outside this exercise.
