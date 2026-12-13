# ADR-08 · Verify a GitHub destination before publishing a draft

**Proposed for R1 on December 13, 2026.** [DV-246](../../tickets/DV-246/ticket.md) exercises DV-TKT-04 and DV-TKT-06 with the [local commands](catalog.md#if-01--project-commands) and [Git adapter](catalog.md#blk-git--git-and-github).

## Context

Two repositories can advertise identical commits. Neither a Git remote alias nor a branch tip alone proves the destination. A request can reach GitHub even if the worker never receives its reply. The project still needs to work offline.

## Decision proposed

Keep GitHub optional. Use Git for branch verification and an explicit, reviewed task ref. Use an authenticated [GitHub CLI](https://cli.github.com/manual/gh_api) outside the repository to query the account and repository IDs, inspect drafts and submit approved JSON on stdin. The daemon holds publication authority on behalf of the local CLI owner. A browser displays the stored link without checking a remote. No provider, GitHub App or hosted callback is required.

Bind the original fetch and push identities to the task and private registration. Normalize supported GitHub SSH and HTTPS names without persisting host paths or authentication data. Resolve the target against both the cached and [live Git ref](https://git-scm.com/docs/git-ls-remote). A meaningful diff is a nonempty committed tree difference whose history contains the selected base. An empty commit or an uncommitted edit alone cannot qualify. Show the title and ticket reference before asking the owner to share the commit history and draft text.

Limit [Git push](https://git-scm.com/docs/git-push) to the exact candidate and task branch. An explicit lease with an empty expected value requires that branch to be absent, even when a competing tip could be fast-forwarded. Reuse an equal tip. Stop on any other tip. Recheck the account, numeric repository ID, base, candidate and ticket. Use the [head filter across all PR states](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests) to detect a prior request, including a closed or retargeted one. Require a single verified open draft with the exact source, base, repositories and ticket marker before saving the link.

Record the worker intent in private SQLite before each write. Serialize competing grants per ticket and record the uncertain interval before [creating the draft](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request). On retry discover the existing resource. An absent result during that interval cannot prove that the request failed. Refuse a second creation and require reconciliation. A conflict preserves existing refs, the worktree and the unresolved journal.

## Boundaries

Git and the host API do not share a transaction. The target can move between checks. Preserve any remote effects and stop on mismatch. The current command supports one GitHub.com repository, an explicit online worker and a registered standard task. Use authenticated SSH for private Git transport. HTTPS reads can work for public projects. The isolated Git command disables credential helpers and interactive prompts. Use an existing verified remote tip if Git cannot create a branch. Git and GitHub CLI may have distinct identities. A GitHub user ID identifies the API caller only.

[IT-GH-001](../../tests/unit/README.md#it-gh-001--recover-a-draft-on-a-nondefault-branch) uses a real bare repository, a local SSH transport and a simulated GitHub API. Live permissions, multi-worker races, retargeting work in progress, paired External Git publication and human review have separate verification needs. A saved link grants no authority to merge. See the [draft contract](../detailed_design/contracts.md#draft-pull-requests).
