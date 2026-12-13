import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { selectionLab } from './selection.mjs';
import { specsIn, leaf, base, content } from './specs.mjs';

export const child = 'SPEC-MARGINS-001', title = 'Margin warnings', criterion = 'REQ-MARGIN-001';
export const behavior = '# Margin warnings\n\n## ' + criterion + ' — Warn before printing\n\nShow a warning below 15 mm.\n';
export const impact = 'Add a margin warning to the print preview.';
export async function findingsLab(t) {
  const lab = await selectionLab(t);
  const documents = specsIn(lab.knowledge);
  const approved = documents.put(documents.first, leaf, base, 'Paper setup', content(), 3,
    { status: 'approved', approval: 'REVIEW-001' });
  const a = lab.cli('observe', ['--text', 'The 12 mm print clipped the caption.']);
  const b = lab.cli('observe', ['--text', 'The blue ink is faint.']);
  const evidence = {
    id: 'art-margin', ticket_id: lab.id, message_id: a.id, worker_id: lab.daemon().status.worker.id,
    access: 'authorized_reviewers', source_revision: lab.head, storage: 'worker_local',
    size_bytes: 312, media_type: 'image/png', sha256: 'a'.repeat(64), purpose: 'awaiting_human_review',
    created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString()
  };
  function manifest(...artifacts) {
    const dir = join(lab.knowledge, 'artifacts');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'manifest.yaml'), stringify({ artifacts }));
  }
  return { ...lab, documents, approved, a, b, manifest, evidence };
}
