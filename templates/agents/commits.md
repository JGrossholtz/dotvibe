# Project commits

Use the project's code language for commit prose (US English by default). Keep identifiers and the ticket label unchanged. Each commit covers one feature for one reason. Inspect the staged changes first. Start with the module, a colon, an action verb and a description in at most 70 characters total. In a separate paragraph explain why in at most 100 words. Then explain how. End with the affected specification and requirement markers in brackets and the ticket number. Use real IDs from the project. Let the worker perform the commit when Git is read-only.

```text
search: add a specialty filter

Patients need to narrow the results to the care they need.

Filter the result set before pagination and keep the selection in the URL.

[SPEC-0001-SEARCH]
[REQ-0002-SEARCH:FILTER]
ticket: DV-123
```
