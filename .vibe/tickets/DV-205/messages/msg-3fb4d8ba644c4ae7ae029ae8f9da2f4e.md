---
id: msg-3fb4d8ba644c4ae7ae029ae8f9da2f4e
ticket: DV-205
kind: handoff
author: agent:codex
stage: spec
at: '2026-12-13T09:40:02+00:00'
run_id: AG-205-20261213T092817Z-a7cd7a92
---

# DV-205 candidate handoff

The migration viewer now keeps the terminal instruction visible to the translation checker. The corrected candidate also retains the original manual trial, return and selection protections in ADR-14 and IF-01.

[Candidate cd6f406e7f0c](../../../trace/commits/dotvibe/cd6f406e7f0c64065a68d81d2fb9ce2b26f67ed3.yaml) on `dotvibe/DV-205`. Native checks PASS (414), bootstrap PASS (36 Python and 31 reader/demo checks). AG-205 r1 PASS (`AG-205-20261213T092817Z-a7cd7a92`). An independent feature and bug retained references, staged and unstaged bytes, untracked work and history across both workflow switches. Cancellation left the writer running. After the default changed to version 5, return opened a fresh Spec visit at version 4. A separate terminal reservation kept confirmation blocked and displayed the corrected instruction. All six evidence digests matched.

The [first regression failure](../../../trace/commits/dotvibe/f6fed75aca60a64352aaf485b95477f8f873c073.yaml) remains available. The catalog correction has a [separate result](../../../trace/results/native-DV-205-c1bc260ea2be-catalog.yaml) on its own source revision. Provider responses in the migration exercises were synthetic. Human review and integration are pending. Release acceptance is NOT RUN.

Next, review the [19 migration checks](../../../trace/results/native-DV-205-cd6f406e7f0c.yaml), then continue DV-025 with the real trial records. Check the original profile against later project defaults in DV-216 before authorizing a new run.
