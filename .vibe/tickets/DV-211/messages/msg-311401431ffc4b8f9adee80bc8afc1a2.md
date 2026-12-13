---
id: msg-311401431ffc4b8f9adee80bc8afc1a2
ticket: DV-211
kind: handoff
author: agent:codex
stage: spec
at: '2026-12-13T11:02:03+00:00'
run_id: AG-211-20261213T105345Z-3e036aef-independent
---

# DV-211 candidate handoff

The CLI and browser link private TXT, PDF, PNG and MP4 copies to ticket messages. The worker verifies access, limits and SHA-256 on read. Downloading a PDF requires an explicit action. ADR-06 and IF-08 describe recovery. The keyboard exercise now waits for the enabled control.

[Candidate 3e036aef3072](../../../trace/commits/dotvibe/3e036aef30721d6b4f2cf656df878835fee500d9.yaml) on `dotvibe/DV-211`. Native checks PASS (437), bootstrap PASS (37 Python and 35 reader/demo checks). AG-211 r1 PASS (`AG-211-20261213T105345Z-3e036aef-independent`). Three delayed first events at 390, 1024 and 1280 pixels preserved focus and canceled without any transfer. A separate Linux exercise checked all four formats on the same question, 27 expected refusals and identical bytes after restart. All seven evidence hashes matched.

Windows and macOS checks for MT-LOT-047 are NOT RUN. Automatic capture and retention enforcement have separate tasks DV-240 and DV-241. Human review and integration are pending. Release acceptance is NOT RUN.

Next, follow DV-216 for workflow revisions and migration. Compare [the focused result](../../../trace/results/native-DV-211-3e036aef3072.yaml) with the [first full run](../../../trace/commits/dotvibe/73cd1d69ea2678e9de195ec29c3ac1aecd9c86df.yaml).
