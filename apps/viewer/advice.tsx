import { useState } from 'react';
import { Bot } from 'lucide-react';
import type { localTurns, Turn } from '../../packages/core/turns.js';
import { request } from './api.js';
import { format, text } from './language.js';
import { label } from './shared.js';

type Preview = Exclude<ReturnType<ReturnType<typeof localTurns>['ask']>, Turn>;

export function AskAdvisor({ id, visit, draft, allowed, running, sent }: {
  id: string; visit: string; draft: string; allowed: boolean; running: boolean; sent: () => void;
}) {
  const [preview, show] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const question = draft.trim() || text['advice.default'];
  const [reviewed, remember] = useState('');
  const route = 'tickets/' + id + '/turns';
  const plan = reviewed === question ? preview : undefined;
  async function ask() {
    setBusy(true);
    fail('');
    try {
      const body = { advice: question };
      if (plan) {
        await request<Turn>(route, { body, revision: plan.revision, id: plan.revision });
        sent();
        show(undefined);
      } else {
        const next = await request<Preview>(route + '/preview', { body, revision: '', id: crypto.randomUUID() });
        if (next.advice?.visit !== visit) throw new Error(text['clarify.changed']);
        remember(question);
        show(next);
      }
    } catch (e) { show(undefined); fail((e as Error).message); }
    finally { setBusy(false); }
  }
  if (!allowed) return <p className="hint">{text['clarify.access']} <code>dotvibe view --allow-spec</code></p>;
  if (running) return <p role="status">{text['advice.running']}</p>;
  return <section className="advice-request">
    {error && <p role="alert">{error}</p>}
    {plan?.advice && <>
      <strong>{plan.model} · <code>{plan.advice.candidate.slice(0, 10)}</code></strong>
      <span>{plan.advice.mode === 'fresh' ? text['policy.fresh'] :
        format('agent.sessionOther', { stage: label('stage', plan.advice.source) })}</span>
      <p>{question}</p>
      <p>{text['advice.scope']}</p>
      <details><summary>{text['advice.input']}</summary><pre>{plan.advice_preview}</pre></details>
      <button type="button" className="subtle" disabled={busy} onClick={() => show(undefined)}>{text['board.cancel']}</button>
    </>}
    <button className="subtle" type="button" disabled={busy} onClick={ask}>
      <Bot size={15}/>{text[plan ? 'advice.send' : 'advice.ask']}
    </button>
  </section>;
}
