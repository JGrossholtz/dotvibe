---
id: SPEC-I18N-001
parent: SPEC-UI-001
title: Language and localization
revision: 1
status: draft
locale: en-US
---

# Language and localization

US English (`en-US`) is the source language for dotvibe and its documentation. The first release has one supported locale. A contributor can write a ticket, dictate a message or attach evidence in any language. Keep that content verbatim, including accents and non-Latin characters.

## REQ-I18N-001 — Give every product message a stable key

Use named keys for navigation, field labels, workflow state labels, notifications, validation errors and human-readable CLI output. Keep complete messages together, with named parameters and plural forms. Resolve the requested locale, an available language fallback, then `en-US`. A missing source key fails the catalog check. Log missing translations during development. The interface must always offer readable English fallback text.

The bootstrap reader uses [the English catalog](../../../locales/en-US.json) for its project navigation and release labels. The remaining preview screens still contain English literals. DV-027 tracks extraction and layout testing before R1. A translated edition is a later decision.

## REQ-I18N-002 — Keep translated documents tied to the source revision

The English spec at `docs/specs/<name>.md` owns its stable spec and requirement IDs. Store a translation separately at `translations/<locale>/specs/<id>.md` with `translation_of`, `source_revision`, `locale` and `review_status`. Resolve a translation only if the locale, ID and current approved source revision match and the translation is approved. Otherwise show the English source with an explicit missing or outdated status. Allow inspection of the old text alongside its source.

A translation adds no tickets, requirements, releases or approval authority. The English revision governs acceptance until a different source-of-record policy is explicitly adopted.

## REQ-I18N-003 — Preserve machine-readable contracts

Store stable identifiers, enum values, paths, CLI flags, Git trailers, API fields, error codes, timestamps and numeric values independent of language. Localize presentation with locale-aware date, number and plural formatting. A schedule uses its configured time zone even when viewed in another locale. Keep explicit time zones in human review records.

Test long labels, non-ASCII input, mixed scripts, missing keys and a source revision change. Verify identical IDs and scheduling decisions before and after a locale switch. Pseudolocalization fixtures belong in tests and must never appear as supported languages.
