# ADR-24 · Review a documentation diff on its ticket

**Proposed for R1 on December 13, 2026.** [DV-235](../../tickets/DV-235/ticket.md) applies REQ-DOC-003, REQ-DOC-004 and DV-SDD-04 to [IF-07](catalog.md#if-07--documentation-review).

## Context

A reviewer can return after a source file moved or changed. Two tickets can revise the same requirement. The working tree may include uncommitted knowledge, and External Local has no document Git history. An approval must refer to the wording and impact the reviewer actually saw.

## Proposal

Compute both directions of each typed link from one declaration. Keep the declaring file and record digest. Traverse children only within the requested scope. Reuse the [ID map](adr-23-specifications.md) to check the candidate text and classify requirement changes.

Store the normalized original and proposed text, patch, impact and affected links together. Save one receipt per command in the private worker journal with its pending YAML export. Create each portable file exclusively. A retry can verify an existing export or finish a missing pending export. Never overwrite another writer.

Before review, reconstruct the proposal and compare its digest with current inputs. Remember observed drift. Flag other active proposals from the same document and baseline when they share a changed rule. A viewer can reject one, then recheck the other. Record each explicit decision separately and require the release process to verify current inputs before updating any reference text.

## Trade-offs and verification

Full text costs more space than a pointer to a Git commit. It keeps both sides available after local edits and in every storage mode. Scanning ticket records favors small local projects. Measure this cost before introducing another index. R1 verifies receipts on their original worker. An imported author field cannot establish approval. Distributed trust and cross-machine reconciliation remain open.

[IT-DOC-002](../../tests/unit/README.md#it-doc-002--review-a-documentation-change) covers the local contract, including synthetic decisions. [AG-235](../../tests/agentic/AG-235.yaml) independently checks the links and attempts a stale decision. [AT-05](../../tests/manual/acceptance.md) additionally exercises the agent context and exact evidence path.
