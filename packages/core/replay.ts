import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parse } from 'yaml';
import { Problem } from './errors.js';
import { Sessions } from './sessions.js';
import { validId } from './tickets.js';

// A self-contained policy exercise cannot reserve a worker slot or read a real handle.
export function replay(file: string) {
  const db = new DatabaseSync(':memory:');
  try {
    const scenario = parse(readFileSync(file, 'utf8'), { maxAliasCount: 0 });
    if (scenario?.example_only !== true || !Array.isArray(scenario.steps) || !scenario.steps.length) {
      throw new Problem('invalidReplay');
    }
    const sessions = new Sessions(db);
    const steps = [];
    for (const step of scenario.steps) {
      const { stage, policy, visit } = step;
      const binding = { ...scenario.binding, ...step.binding };
      const checks = { ...scenario.checks, ...step.checks };
      const role = policy === 'none' ? null : binding.role;
      if (![stage, binding.ticket, policy, ...(role === null ? [] : [role])].every(v => typeof v === 'string' && validId(v))) {
        throw new Problem('invalidReplay');
      }
      const { decision, launch } = sessions.reserve({ policy, visit, binding, checks });
      if (launch) sessions.finish(launch.run_id, binding.workspace, launch.resumeHandle() ?? randomUUID());
      steps.push({ ticket: binding.ticket as string, stage: stage as string, role: role as string | null,
        policy: policy as string, ...decision });
    }
    return { simulation: true, steps };
  } catch {
    throw new Problem('invalidReplay');
  } finally {
    db.close();
  }
}
