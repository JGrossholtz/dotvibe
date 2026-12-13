import { join } from 'node:path';
import { draftLab } from './draft.mjs';
import { selection, reviewFixture } from './github-review.mjs';

export async function reviewLab(t) {
  const lab = await draftLab(t);
  const old = lab.commit();
  const linked = lab.draft(lab.draft().revision);
  function fixture(candidate = old) {
    return reviewFixture({ ...selection(candidate), base_oid: linked.base_oid, work_branch: linked.work_branch });
  }
  const simulate = data => lab.save({ ...lab.host(), graph: data.response });
  simulate(fixture());
  const review = (refresh = false, status = 0) =>
    lab.invoke(['ticket', 'pr-review', lab.id, ...(refresh ? ['--refresh'] : [])], status);
  const advance = () => {
    const next = lab.commit('Second version');
    lab.work('push', '--quiet', join(lab.root, 'bare.git'), next + ':refs/heads/' + linked.work_branch);
    return next;
  };
  return { ...lab, old, linked, fixture, simulate, review, advance, path: '/v1/tickets/' + lab.id + '/pr-review' };
}
