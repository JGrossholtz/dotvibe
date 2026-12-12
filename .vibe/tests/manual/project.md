# Project acceptance tests

These are planned product checks. A successful file validation alone cannot satisfy them.

| ID | Requirements | Procedure and expected result |
|---|---|---|
| MT-SELF-001 | REQ-SELF-001 | Edit the target of a project ticket, rebuild and verify the same ticket ID appears in exactly one plan. Delete only the generated copy and rebuild it from source. |
| MT-SELF-002 | REQ-SELF-002 | Use a real dotvibe ticket and worktree. Locate the commit through the ticket and spec, inspect a test result on that commit and record a human review of the same revision. |
| MT-SELF-003 | REQ-SELF-003, REQ-SELF-004 | Try to publish with a passing sample scenario and no project evidence. The release remains pending. Exercise the specified capability on the project and verify the exact candidate is reviewed. |
| MT-I18N-001 | REQ-I18N-001 | Request an unavailable locale, a missing translation and a longer pseudo-translated label. Check English fallback, readable controls and a diagnostic on a missing English key. |
| MT-I18N-002 | REQ-I18N-002 | Translate one requirement and advance the English revision. Verify fallback with an outdated marker, one logical requirement and unchanged test links. |
| MT-I18N-003 | REQ-I18N-003 | Switch test locales while viewing a Paris event. Compare the UTC instant, release ID, JSON fields and Git trailers. Round-trip a multilingual comment byte for byte. |
