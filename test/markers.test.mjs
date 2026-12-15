import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { fixture } from './helpers.mjs';

function setup(t) {
  const lab = fixture(t);
  const dir = join(lab.knowledge,'docs/specs');
  mkdirSync(dir, {recursive:true});
  writeFileSync(join(dir,'tax.md'), [
    '---', 'id: SPEC-TAX-001', 'title: Tax', 'revision: 1', 'status: draft', '---',
    '# [SPEC-TAX-001] Tax', '## [REQ-TAX-001] — Round cents', '## REQ-TAX-002 — Include fees'
  ].join('\n'));
  mkdirSync(join(lab.repo,'tests'), {recursive:true});
  return lab;
}

test('DV-320 · preview a native marker and reuse each reference with fixed-string grep', t => {
  const lab = setup(t);
  const py = 'tests/test_tax.py', js = 'tests/tax.test.ts';
  const original = '#!/usr/bin/env python3\r\n# coding: utf-8\r\nassert True';
  const file = join(lab.repo, py);
  writeFileSync(file, original, {mode:0o755});
  const mode = statSync(file).mode;
  writeFileSync(join(lab.repo,js),'\ufefftest("round", () => {});\n');
  lab.git('add','tests');
  const mark = (id, path, apply = true) => lab.run(['trace','mark',id,path,...(apply ? ['--apply'] : [])]);
  const pair = '[SPEC-TAX-001] [REQ-TAX-001]';
  assert.equal(mark('REQ-TAX-001',py,false).comment,'# ' + pair);
  assert.equal(readFileSync(file, 'utf8'),original);
  mark('REQ-TAX-001',py);
  mark('REQ-TAX-002',py);
  const changed = readFileSync(file,'utf8');
  assert.equal(changed.replace(/^# \[SPEC-TAX-001\].+\r\n/gm,''), original);
  assert.ok(changed.includes('# ' + pair + '\r\n'));
  assert.ok(changed.startsWith('#!/usr/bin/env python3\r\n# coding: utf-8\r\n'));
  assert.equal(statSync(file).mode,mode);
  mark('REQ-TAX-001',py);
  assert.equal(readFileSync(file,'utf8'),changed);
  mark('REQ-TAX-001',js);
  assert.equal(readFileSync(join(lab.repo,js),'utf8'),'\ufeff// ' + pair + '\ntest("round", () => {});\n');
  assert.deepEqual(lab.git('grep','-lF','[REQ-TAX-001]','--','tests').split('\n'),[js,py]);
});

test('DV-320 · reject missing IDs, unsupported content, traversal and links', t => {
  const lab = setup(t);
  const outside = join(lab.root,'private.py');
  writeFileSync(outside,'assert False\n');
  if (process.platform !== 'win32') symlinkSync(outside,join(lab.repo,'tests','escaped.py'));
  for (const [file, contents] of [['allowed.ts','test()'],['binary.ts','a\0b'],['data.json','{}']]) {
    writeFileSync(join(lab.repo,'tests',file),contents);
  }
  lab.git('add','tests');
  for (const path of ['tests/escaped.py','tests/data.json','tests/binary.ts','../private.py',outside]) {
    lab.run(['trace','mark','REQ-TAX-001',path,'--apply'],1);
  }
  lab.run(['trace','mark','REQ-TAX-999','tests/allowed.ts','--apply'],1);
  assert.equal(readFileSync(outside,'utf8'),'assert False\n');
  assert.equal(lab.git('diff','--name-only'),'');
});
