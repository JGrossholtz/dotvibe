---
id: msg-9fbdafbd615943aea193eb383011d4fe
ticket: DV-250
kind: handoff
author: agent:codex
stage: spec
at: '2026-12-13T03:51:56+00:00'
run_id: AG-250-20261213T034647Z-bc48a2aa-independent
---

# DV-250 candidate handoff

The worker saves the verified command and checked inputs on each applied Test exit. Stage actions and the CLI compare the results by tested visit. ADR-21 documents how a duplicate preserves the original receipt.

[Candidate bc48a2aa4af2](../../../trace/commits/dotvibe/bc48a2aa4af2599467f8c73a96d3b7c1b8f54a27.yaml) on `dotvibe/DV-250`. Native checks PASS (248), bootstrap PASS (36 Python and 31 reader/demo checks). AG-250 r1 PASS (`AG-250-20261213T034647Z-bc48a2aa-independent`). The independent Linux run changed both the script and an input on a child commit. Exit 7 reached Fix once, then exit 0 reached Review. Two restarts preserved both executions. Redelivery with a new key added one duplicate in Review and left refs, worktrees, ticket bytes and previous messages intact. Chromium showed both checks and four requests at 1280 and 360 pixels.

The disposable task started at Test. The workflow receipt cannot validate a requirement, approve a candidate or establish release acceptance. Human review and integration are pending. Release acceptance is NOT RUN.

Next, check one standard draft PR and a lost acknowledgment on a nondefault target in DV-246. See the [focused run](../../../trace/results/native-DV-250-bc48a2aa4af2.yaml) for six integration checks.
