import { CheckCircle2, ChevronRight, FileCode2, GitBranch, RefreshCw, ShieldCheck } from 'lucide-react';
import type { Deployment } from '../../packages/core/print/deployment.js';
import type { PrintView } from '../../packages/core/print/worker.js';
import { format, instant, number, text } from './language.js';
import { CopyButton, label } from './shared.js';
import './print-deployment.css';

export function DeploymentPlan({ plan, reload, busy }: {
  plan: NonNullable<PrintView['plan']>; reload?: () => void; busy?: boolean;
}) {
  return <section className="print-stack deployment">
    <div className="print-line">
      <h3>{text['deploy.plan']}</h3>
      {reload && <button className="subtle" disabled={busy} onClick={reload}>
        <RefreshCw size={15}/>{text['deploy.reload']}</button>}
    </div>
    <div className="print-line deployment-path">
      <code>{plan.location}</code><CopyButton value={plan.location} name={text['lab.copyPath']}/>
    </div>
    <small>{text['deploy.files']}</small>
    {'blocked' in plan ? <p role="alert">{plan.blocked}</p> : <>
      <div className="print-line"><strong>{plan.name}</strong><small><GitBranch size={14}/>{text['deploy.target']}</small></div>
      <ol>{plan.steps.map((item, index) => <li className="deployment-step" key={item.id}>
        <span>{number(index + 1)}</span>
        {item.script ? <details>
          <summary><FileCode2 size={16}/><span>{item.name}</span><code>{item.script}</code><ChevronRight size={15}/></summary>
          <pre tabIndex={0}>{item.source}</pre><small>SHA-256 · <code>{item.sha256}</code></small>
        </details> : <div className="print-line">
          {item.action === 'git.push' ? <GitBranch size={16}/> : <CheckCircle2 size={16}/>}
          <span>{item.name}</span><code>{item.action}</code></div>}
      </li>)}</ol>
      <small><ShieldCheck size={20}/>{text['deploy.isolation']}</small>
      <details>
        <summary>{text['deploy.raw']}</summary>
        <pre tabIndex={0}>{plan.yaml}</pre>
      </details>
      <small>{text['deploy.digest']} <code>{plan.digest}</code></small>
    </>}
  </section>;
}

export function DeploymentReport({ record, pending }: { record: Deployment; pending?: boolean }) {
  const title = text[pending ? 'deploy.pending' : record.status === 'verified' ? 'deploy.verifiedTitle' :
    record.status === 'running' ? 'deploy.progress' : record.status === 'interrupted' ? 'deploy.interrupted' : 'deploy.failed'];
  return <section className="print-stack deployment deployment-report">
    <h3>{title}</h3>
    <small>{instant(record.started_at, Intl.DateTimeFormat().resolvedOptions().timeZone)} · {record.actor} · {record.worker}</small>
    <ol>{record.steps.map((item, index) => <li key={item.id}>
      <span>{number(index + 1)}</span>
      <div className="print-line"><span>{item.name}</span>
        <strong className={item.status}>{label('deploy.status', item.status)}</strong>
        {item.exit_code !== undefined && <small>{item.exit_code === null ? text['deploy.noExit'] :
          format('deploy.exit', { code: item.exit_code })}</small>}
      </div>
    </li>)}</ol>
    {record.reason && <p role="alert">{record.reason}</p>}
    <small>{text['deploy.digest']} <code>{record.plan}</code></small>
  </section>;
}
