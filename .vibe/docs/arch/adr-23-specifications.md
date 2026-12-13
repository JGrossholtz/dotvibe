# ADR-23 · Resolve specifications by ID in a knowledge tree

**Proposed for R1 on December 13, 2026.** [DV-233](../../tickets/DV-233/ticket.md) applies REQ-DOC-001, REQ-DOC-002 and DV-SDD-01 to [specification history](../detailed_design/integration.md#specification-history).

## Context

A path can be reused after a move. A revision number belongs to one specification and may describe different local drafts. Code and documentation can have separate Git histories. Opening a saved viewer address after restart can reach a different process.

## Proposal

Build a fresh ID map from the selected knowledge tree. Resolve each requirement to one document. Follow parent IDs, validate disconnected components and number siblings in stable ID order. Keep the display number out of links. Use the same snapshot for breadcrumbs, Markdown links and children. Resolve a published version only through its pinned knowledge commit and spec entries.

Walk the local history of the specs directory. Inspect [tree entries](https://git-scm.com/docs/git-ls-tree) and read regular Markdown with [batch object access](https://git-scm.com/docs/git-cat-file). Cache blob text for one query. Compare normalized Markdown and identify changes by requirement ID. External Local shows the current files only. A declared approval reference is for inspection and confers no authority.

Use the [Marked lexer](https://marked.js.org/using_pro#the-lexer) locally. Its [security notice](https://marked.js.org/) informs the rendering boundary. Map supported tokens to React elements, show untrusted HTML as text and use image descriptions without fetching resources. Rebuild saved links from their validated fields on the active worker.

## Trade-offs and verification

Full tree reads keep storage simple and let a move anywhere in the ancestry affect a breadcrumb. Long histories cost more Git calls. Measure the history of a large project before adding a persistent index. Keep the raw Markdown available for unsupported formatting.

[IT-DOC-001](../../tests/unit/README.md#it-doc-001--read-and-compare-stable-specifications) checks parent cycles, ambiguous revisions, moved requirements, reused paths, viewer restarts, version pins, untrusted Markdown and both external storage modes. [AG-233](../../tests/agentic/AG-233.yaml) exercises the move independently. Document proposals and decisions belong to [DV-235](../../tickets/DV-235/ticket.md).
