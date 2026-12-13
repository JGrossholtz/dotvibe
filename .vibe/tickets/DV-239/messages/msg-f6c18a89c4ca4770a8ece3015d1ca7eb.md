---
id: msg-f6c18a89c4ca4770a8ece3015d1ca7eb
ticket: DV-239
kind: handoff
author: agent:codex
stage: spec
at: '2026-12-13T02:59:25+00:00'
run_id: AG-239-20261213T025335Z-6b917415
---

# DV-239 candidate handoff

Added the test catalog, exact private report intake, local coverage matrix, historical definitions and version selection in the CLI and viewer. ADR-20 separates historical verification from current validation.

[Candidate 6b91741523da](../../../trace/commits/dotvibe/6b91741523dafa3a1f887af0de36d72bf732f807.yaml) on `dotvibe/DV-239`. Native checks PASS (219), bootstrap PASS (36 Python and 31 reader/demo checks). AG-239 r1 PASS (`AG-239-20261213T025335Z-6b917415`). A contract edit invalidated the affected pass. A later source commit invalidated both recorded results while the failure, missing check, original procedures and evidence remained distinguishable. MT-TRC-003 passed in a disposable project. Chromium covered 1160 and 375 pixels.

The worker exposes evidence metadata only. DV-240 and DV-241 own payload access and retention. The workflow must supply verified human decisions. AT-05 remains partial. Human review and integration are pending. Release acceptance is NOT RUN.

Next, exercise authenticated transition attempts under DV-224. Inspect the [separate native run](../../../trace/results/native-DV-239-6b91741523da.yaml) for the 16 focused checks. The first receipt commit correctly required a rerun while retaining the original PASS.
