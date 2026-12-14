import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Bug, Check, Copy, FileText, FlaskConical, Layers, SquarePlus, Wrench, X } from 'lucide-react';
import type { Card } from '../../packages/core/board.js';
import { format, text, instant } from './language.js';

export function label(prefix: string, value: string) {
  const message = text[(prefix + '.' + value) as keyof typeof text];
  return typeof message === 'string' ? message : value;
}

export const targetName = (card: Pick<Card, 'source'>) => (card.source.remote ? card.source.remote + '/' : '') + card.source.target_branch;
export const shortId = (id: string) => id.replace(/^(DV-[\da-f]{8})-.+$/i, '$1');

export function Deadline({ at }: { at: string }) {
  return <time dateTime={at} title={at}>{instant(at, 'UTC')}</time>;
}

export function TypeMark({ type }: { type: string }) {
  const Icon = type === 'feature' ? SquarePlus : type === 'bug' ? Bug : type === 'prototype' ? FlaskConical :
    type === 'epic' ? Layers : type === 'technical' ? Wrench : FileText;
  return <span className={'type type-' + type}><Icon size={15}/>{label('type', type)}</span>;
}

export function EpicTag({ epic }: Pick<Card, 'epic'>) {
  return epic && <span className="epic-tag" title={epic.id}>{format('epic.tag', { name: epic.title })}</span>;
}

export function Dialog({ children, close, className = '', heading = 'dialog-heading' }: {
  children: ReactNode; close: () => void; className?: string; heading?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Close the dialog while it is still attached so the browser restores focus to its opener.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>('[data-focus]')?.focus();
    return () => element.close();
  }, []);
  return <dialog className={className} ref={dialog} aria-labelledby={heading}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <section className="dialog-content">
      <button className="icon close" type="button" aria-label={text['board.closeDialog']} onClick={close}><X size={19}/></button>
      {children}
    </section>
  </dialog>;
}

export function CopyButton({ value, name }: { value: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { setError(true); }
  }
  return <><button className="subtle" type="button" onClick={copy}>
    {copied ? <Check size={15}/> : <Copy size={15}/>}{copied ? text['board.copied'] : name}
  </button>{error && <span role="alert">{text['board.copyFailed']}</span>}</>;
}
