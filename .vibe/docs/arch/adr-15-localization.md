# ADR-15 · Localized presentation and stable records

**Proposed for R1 on December 13, 2026.** [DV-242](../../tickets/DV-242/ticket.md) exercises the runtime part of the [language contract](../specs/localization.md).

## Context

A person can open the same project from different browser and shell languages. The CLI must export a workflow without changing stage references. A planned event in Paris must keep its configured zone through a daylight saving transition. A local reviewer may write a comment in several scripts.

## Recommendation

Ship the existing US English JSON catalog. Select a requested locale from the browser or CLI, then its available language, then `en-US`. Resolve missing messages against that same chain. Report missing keys to the development console. Keep test catalogs in disposable fixtures.

Use the platform's `Intl` formatters for dates, numbers and plural selection. Require explicit zones for scheduled instants and review deadlines. Keep a template together with its named values and use the plural rules of the selected message. Never format machine fields. Keep custom IDs intact when they have no built-in display label.

Check literal keys, template stages, known runtime identifiers, named parameters and English plural forms during the build. Retain the reader's independent check. Keep stored statuses, error codes, labels supplied by users, workflow YAML, CLI JSON and Git trailers independent of the requested language.

## Trade-offs

The existing catalog and platform support the current release without additional runtime dependencies. A new dynamic key family needs a corresponding inventory in the build check. Validate the plural categories and formatting of any additional language before enabling it. An event formatting exercise establishes presentation behavior only. Scheduling and translation revision checks have separate acceptance cases.

## Verification

Run [IT-I18N-001](../../tests/unit/README.md#it-i18n-001--preserve-machine-identifiers) and [AG-242](../../tests/agentic/AG-242.yaml). Compare the workflow bytes, fallback counts, errors and tracked data before and after the locale switch. Use the disposable layout test to exercise a longer translation.
