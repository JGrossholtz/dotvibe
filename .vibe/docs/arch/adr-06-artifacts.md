# ADR-06 · Keep attachment bytes on the owning worker

**Proposed on December 13, 2026 for [DV-211](../../tickets/DV-211/ticket.md)** under [DV-TKT-03 and DV-NFR-06](../specs/product.md). [DD-ART-001](../detailed_design/integration.md#artifact-storage--dd-art-001) and the [artifact requirements](../specs/artifacts.md) define the remaining collection, expiry and review work.

## Decision to evaluate

Keep one retained copy in a private directory under the worker's home, separate from the project, worktrees and knowledge store. Only a deliberate selection starts a transfer to the local worker. The daemon accepts bytes and a digest. It never follows a client-supplied path. Replace the filename with a generated label. Publish an immutable message reference and a compact manifest. Treat a copied manifest as a claim until the worker verifies its local record, scope, access, deadline, length, format and digest.

The initial local proposal limits each file to 16 MiB and the project's attachment store to 256 MiB. A project may choose smaller limits. Use seven days from capture for an explicit attachment unless configured otherwise. These are candidate settings for a local review. Failure capture, human review deadlines, extensions and quota cleanup must follow [DV-240](../../tickets/DV-240/ticket.md) and [DV-241](../../tickets/DV-241/ticket.md). A missing or expired file must never turn a historical reference into a new approval.

## Preview and access

Use separate controls to choose, attach, inspect and download. Render UTF-8 text through escaped text nodes. Restrict image and video previews to checked PNG and MP4 data. Keep PDFs out of embedded viewers. Show their metadata and a warning before a deliberate download. Never invoke an external viewer. Reject unsupported formats. Do not send payloads, private paths or filenames to providers.

The [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) explains why checking a PDF header cannot rule out active content. The [MIME Sniffing Standard](https://mimesniff.spec.whatwg.org/#signature-for-mp4) and [PNG specification](https://www.w3.org/TR/png-3/#11IHDR) inform the format checks. Signatures can establish a plausible container. They cannot certify harmless content or codec support. Set [attachment disposition](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition), [nosniff](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options) and a restrictive response policy on binary reads.

## Consequences

The local worker can verify small files before exposing any byte. The size cap bounds memory per request. Larger transfers and remote sharing require additional design. Losing the worker leaves the metadata and history readable. A digest cannot recover the media. A deliberate download creates a user-controlled copy outside the retention policy. The project keeps the user's original files untouched.
