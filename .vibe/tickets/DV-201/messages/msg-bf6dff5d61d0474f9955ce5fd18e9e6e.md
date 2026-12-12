---
id: msg-bf6dff5d61d0474f9955ce5fd18e9e6e
ticket: DV-201
kind: handoff
author: agent:codex
stage: spec
at: '2026-12-12T20:19:01+00:00'
run_id: AG-201-20261212T201301Z-35dc6ea9
---

# DV-201 candidate handoff

The CLI and worker registry bind a ticket to an isolated local checkout and verify the Git metadata before returning the path. Only the worker ID, branch and base move to the ticket.

Based on `1a0588e31afe2f009d131f654d6b240273126cc1`. [Candidate 35dc6ea96a64](../../../trace/commits/dotvibe/35dc6ea96a6440690143326cbb7a7f4ebe2fc43d.yaml) on `dotvibe/DV-201`. Native checks PASS (11), bootstrap PASS (36 Python and 31 reader/demo checks), AG-201 r1 PASS (`AG-201-20261212T201301Z-35dc6ea9`). Three opens returned the same checkout and base. Both local edit hashes survived. Redirecting the registration to another dirty checkout returned workspaceMismatch with the same 65-file manifest and refs.

Remote target verification and resolution of integrated prerequisites on main remain open. Human review and integration are pending. Release acceptance is NOT RUN.

Next, review DV-202 for safe closure and explicit reopening.
