import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { presentation } from '../locale.js';
import { viewerAuthor } from '../thread.js';
import { example, renderPage, type Example, type Page } from './example.js';
import { checkFields, content, exit, guidedReview, type Run, type Step } from './flow.js';

const { text, format } = presentation();
const lifetime = 30 * 86400000;
type Picture = {
  id: string; ticket_id: string; worker_id: string; source_revision: string; purpose: 'before' | 'after';
  test_id: string; run_id: string; created_at: string; expires_at: string;
  media_type: 'image/svg+xml'; size_bytes: number; sha256: string; page: Page; defaults?: boolean;
};

export type Showcase = {
  head: string; context: string; focused: string; summary: string; expected: string; example: Example;
  before: Picture; after: Picture; steps: string[];
};

export const references = (show: Showcase) => [show.before, show.after].map(({ id, sha256 }) => ({ id, sha256 }));

// Only metadata goes into run.yaml. The worker's private database holds the two bounded originals.
export function pictures(db: DatabaseSync, worker: string) {
  db.exec('CREATE TABLE IF NOT EXISTS print_artifacts (id TEXT PRIMARY KEY, ticket TEXT, expires INTEGER, image TEXT)');
  const purge = () => db.prepare('DELETE FROM print_artifacts WHERE expires <= ?').run(Date.now());
  purge();

  async function capture(repo: string, home: string, run: Run, output?: Record<string, string>) {
    const dev = [...run.history].reverse().find(h => h.stage === 'dev');
    if (!dev?.context || !dev.check || dev.outcome !== 'passed' || dev.head !== run.head) throw new Problem('labCheck');
    const old = run.showcase;
    const { size, margin } = run.settings;
    const summary = old?.summary ?? (run.live ? content(output?.message, 1500) : format('validation.summary', { size, margin }));
    let args: Example;
    try { args = old?.example ?? (run.live ? example(JSON.parse(output?.example ?? '')) : []); }
    catch { throw new Problem('invalidCompletion'); }
    let before = await renderPage(repo, home, run, args, true);
    const defaults = before.rejected;
    if (defaults) before = await renderPage(repo, home, run, [], true);
    const after = await renderPage(repo, home, run, args);
    if (before.rejected || after.rejected) throw new Problem('printOutput');
    const expected = old?.expected ?? (run.live ? content(output?.expected, 600) : format('validation.expected', {
      width: after.page.innerWidth, height: after.page.innerHeight
    }));
    const now = Date.now();
    const meta = (picture: typeof after, purpose: Picture['purpose']): Picture => ({
      id: 'output-' + randomUUID(), ticket_id: run.ticket, worker_id: worker, source_revision: picture.head, purpose,
      test_id: dev.check!, run_id: dev.run_id, created_at: new Date(now).toISOString(),
      expires_at: new Date(now + lifetime).toISOString(), media_type: 'image/svg+xml',
      size_bytes: Buffer.byteLength(picture.svg), sha256: digest(picture.svg), page: picture.page
    });
    const show: Showcase = { head: run.head, context: dev.context, focused: dev.check, summary, expected, example: args,
      before: { ...meta(before, 'before'), ...(defaults && { defaults }) }, after: meta(after, 'after'), steps: old?.steps ?? [] };
    purge();
    const used = db.prepare('SELECT sum(length(CAST(image AS BLOB))) AS bytes FROM print_artifacts').get();
    if (Number(used?.bytes) + show.before.size_bytes + show.after.size_bytes > 256 * 1024 * 1024) throw new Problem('artifactQuota');
    db.prepare('INSERT INTO print_artifacts VALUES (?,?,?,?), (?,?,?,?)').run(
      show.before.id, run.ticket, now + lifetime, before.svg, show.after.id, run.ticket, now + lifetime, after.svg);
    return show;
  }

  function read(run: Run) {
    const show = run.showcase;
    if (!show || show.head !== run.head) throw new Problem('printEvidence');
    purge();
    const get = (item: Picture) => {
      if (Date.parse(item.expires_at) <= Date.now()) throw new Problem('printExpired');
      const data = db.prepare('SELECT image,expires FROM print_artifacts WHERE id=? AND ticket=?').get(item.id, run.ticket);
      if (item.worker_id !== worker || item.ticket_id !== run.ticket || typeof data?.image !== 'string' ||
          data.expires !== Date.parse(item.expires_at) || digest(data.image) !== item.sha256 ||
          Buffer.byteLength(data.image) !== item.size_bytes) throw new Problem('printEvidence');
      return data.image;
    };
    return { before: get(show.before), after: get(show.after) };
  }
  function preview(run: Run) {
    try { return read(run); }
    catch (error) { return { blocked: error instanceof Problem ? error.message : text['error.printEvidence'] }; }
  }
  return { capture, read, preview };
}

export function invite(step: Step) {
  const { run } = step;
  if (run.stage !== 'human_validation') return;
  if (!run.showcase) throw new Problem('printEvidence');
  if (run.live) {
    run.live.pending = true;
    return;
  }
  const { size, margin } = run.settings;
  run.showcase.steps = [format('validation.stepExample', { size, margin }),
    format('validation.stepLimit', { below: margin - 1 }), text['validation.stepExisting']];
  step.messages.push({ author: 'agent:developer', after: true,
    text: run.showcase.summary + ' ' + text['validation.walkthrough'] });
}

export function guide(run: Run, output: Record<string, string>) {
  const show = run.showcase;
  if (!show || output.action !== 'guide') throw new Problem('invalidCompletion');
  const steps = content(output.steps, 1200).split('\n').map(line => line.replace(/^\s*(?:\d+[.)]|[-*])\s+/, '').trim()).filter(Boolean);
  if (steps.length < 2 || steps.length > 4 || steps.some(s => s.length > 400)) throw new Problem('invalidCompletion');
  if (!show.steps.length) show.steps = steps;
}

export function verifiedShowcase(run: Run) {
  const show = run.showcase;
  const dev = [...run.history].reverse().find(h => h.stage === 'dev');
  const global = [...run.history].reverse().find(h => h.stage === 'global_test');
  const latest = run.live?.attempts.at(-1);
  if (!show || show.head !== run.head || show.context !== dev?.context || dev.check !== show.focused ||
      !show.steps.length || show.before.source_revision !== run.base || show.after.source_revision !== run.head ||
      global?.next !== 'human_validation' || global.head !== run.head || global.check !== run.checks.at(-1)?.id ||
      (run.live && (latest?.stage !== 'human_validation' || latest.status !== 'completed' ||
        latest.context !== show.context || !latest.verified || !latest.resumed || latest.role !== 'developer'))) throw new Problem('printEvidence');
  return show;
}

// Replaying an older decision after a new review must fail even when the code did not change.
export function requireAcceptance(run: Run) {
  if (!guidedReview(run) || run.stage === 'human_validation') return;
  const show = verifiedShowcase(run);
  const index = run.history.map(h => h.stage).lastIndexOf('global_test');
  const decision = run.history[index + 1];
  if (decision?.stage !== 'human_validation' || decision.next !== 'merge' || decision.actor !== viewerAuthor ||
      decision.outcome !== 'accepted' || !decision.reviewed || decision.check !== run.checks.at(-1)?.id ||
      decision.context !== show.context || decision.head !== run.head ||
      JSON.stringify(decision.artifacts) !== JSON.stringify(references(show))) throw new Problem('printEvidence');
}

export function decide(step: Step, data: Record<string, unknown>, reviewed: string) {
  const { run, messages } = step;
  if (run.stage !== 'human_validation' || run.blocked || run.live?.needsGrant || run.live?.pending) throw new Problem('labStage');
  const show = verifiedShowcase(run);
  const returning = data.action === 'returnToDev';
  checkFields(data, ...(returning ? ['text'] : []));
  const feedback = returning ? content(data.text).trim() : undefined;
  exit(step, returning ? 'revise' : 'accepted', viewerAuthor, {
    reviewed, feedback, context: show.context, resumed: true, check: run.checks.at(-1)!.id, artifacts: references(show)
  });
  messages.push({ author: viewerAuthor, ...(!returning && { approved: run.head }), text: feedback ?? format('validation.accepted', { commit: run.head.slice(0, 12) }) });
  if (returning) {
    delete run.showcase;
    if (run.live) run.live.pending = true;
    else {
      run.simplified = true;
      messages.push({ author: 'agent:developer', text: text['validation.offlineReturn'], after: true });
    }
  }
}
