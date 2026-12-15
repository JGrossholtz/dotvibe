# ADR-21 · Verify a visit before applying its outcome

**Proposed for R1 on December 13, 2026.** [DV-224](../../tickets/DV-224/ticket.md) exercises DV-FLOW-03, DV-FLOW-05 and DV-NFR-05 across [IF-01](catalog.md#if-01--project-commands), [IF-03](catalog.md#if-03--work-session) and [IF-06](catalog.md#if-06--reserved-work).

## Context

A worker may finish while another window is reviewing the ticket. An HTTP response can disappear after a successful change. An agent, a copied message and a successful command each represent different kinds of evidence. A failed check can point to a different correction stage in a later workflow.

## Decision proposed

Keep transition authority in the daemon. Reopen the assigned checkout under its registration lock. Read the ticket's immutable workflow, compare the selected visit, working tree, candidate, questions, executing jobs and checked inputs. Assess only authenticated local messages and the worker's own receipts. A matching approval in the current Spec visit unlocks a separate viewer action. A correction invalidates the earlier proposal. Never convert a request from the CLI into a human decision.

Resolve an explicit outcome on that workflow. Record an attributed intervention in the same visit and restore its previous status only after a viewer explains the resumption. An accepted move opens a new visit and context. Count actual moves against the two pinned limits including the opening move. At the limit retain the worktree and require reconciliation. A pause and a duplicate spend no extra visit. A check stays queued until the owner reviews the command.

Commit the immutable attempt, its provenance, the idempotent reply and any intended ticket edit together in the worker's SQLite journal. Export the message and reconcile the edit against the reviewed bytes before scheduling. Replay a lost reply from its original command key. A second request for the same applied check records a duplicate with a reference to the first attempt. A conflict with another writer leaves the original bytes intact and stops dependent work.

### Comparing checks after a correction

[DV-250](../../tickets/DV-250/ticket.md) keeps both applied executions readable from the ticket after the worker advances. A Git commit alone cannot identify uncommitted inputs. Retain the checked workspace digest and individual file hashes with the command and its tested visit. Use an immutable copy on duplicate delivery so the receiving context cannot change the execution history. Filter duplicates from the comparison, retaining them in the request log. This duplicates small amounts of metadata in exchange for an independently readable history. Keep file contents, process output, host paths and execution grants private. [IT-TRC-003](../../tests/unit/README.md#it-trc-003--compare-a-failure-with-its-correction) exercises the two-commit path.

## Boundaries

R1 trusts a single local owner and a private worker directory. Imported Markdown preserves history. It cannot grant a transition, reconstruct a private receipt or establish an independent human review. A person must reconcile an unresolved edit or a lost worker journal. Git readers can observe the interval between file writes. This decision provides no multi-worker lease, candidate approval, automatic merge or deployment. See [the command contract](../detailed_design/contracts.md#current-stage-requests) and [IT-WFK-001](../../tests/unit/README.md#it-wfk-001--apply-a-verified-outcome).

### Eleven visible steps for standard projects

[DV-319](../../tickets/DV-319/ticket.md) offers the Print Studio stage order as a reviewed standard workflow draft. Reuse the standard engine and its existing snapshot and publication checks. Keep project checks and fixes as separate verified visits within the Development column. Keep the candidate validation gate and label it Human validation. Require manual test definition after Architecture and a manual global test result after Review. A failure goes back to Development. A pass requires the same reviewed commit. Validation and Merge recheck the complete chain of visits and candidate inputs. After integration, the Deploy visit records a human confirmation against the integration receipt. It cannot run project commands, push or certify a deployment. Existing tickets retain their previous snapshots.
