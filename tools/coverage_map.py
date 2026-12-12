"""Validate the seed graph and render implementation or acceptance packets. No runner calls."""
import csv
import io
from pathlib import Path
import yaml

def need(ok, message):
    if not ok:
        raise ValueError(message)

def cases(root):
    entries = {}
    for path in sorted((root / 'tests/agentic').glob('AG-*.yaml')):
        c = yaml.safe_load(path.read_text(encoding='utf-8'))
        key = path.stem
        need(c['id'] == key and c['kind'] == 'agentic' and c['revision'] > 0, key)
        need(len(c['steps']) >= 2 and all(str(step).strip() for step in c['steps']), key)
        for field in ('expected','evidence','requirements','tickets','setup','blocked_if','fail_if'):
            need(c.get(field), f'{key}: missing {field}')
        need(c['protocol']=='.vibe/tests/agentic/README.md' and (root.parent/c['protocol']).is_file(),key)
        entries[key] = c
    return entries

def validate(data):
    ts, specs, cases_by_id, releases, owners, plan = (data[k] for k in ('tickets','specs','agentic','releases','requirements','plan'))
    linked, covered = set(),set()
    def pin(obj):
        return {owners[q]:specs[owners[q]]['revision'] for q in obj['requirements']}
    def position(k):
        return (plan['version_order'].index(ts[k]['target_version']), plan['ranks'][k])
    for key,c in cases_by_id.items():
        need(set(c['requirements']) <= set(owners),f'{key}: unknown requirement')
        need(c['spec_revisions']==pin(c),f'{key}: stale spec revision')
        need(c['release'] in releases and set(c['tickets'])<=set(ts),f'{key}: unresolved release or ticket')
    for key,t in ts.items():
        need(t['kind'] in ('epic','task') and t['target_version'] in releases,key)
        need(t['spec_revisions']==pin(t) and set(t['specs'])==set(pin(t)),f'{key}: stale spec revision')
        need(len(set(t['requirements']))==len(t['requirements']),f'{key}: duplicate requirement')
        need(all(set(data['tests'][j]['reqs']) & set(t['requirements']) for j in t['tests']),f'{key}: irrelevant test')
        need(all(ts[d]['kind']=='task' and position(d)<position(key) for d in t['depends_on']),f'{key}: late or tracking dependency')
        parent=t.get('parent')
        if parent:
            need(parent in ts and ts[parent]['kind']=='epic' and key in ts[parent]['children'] and ts[parent]['target_version']==t['target_version'],f'{key}: invalid parent')
        if t['kind']=='epic':
            members=[k for k,v in ts.items() if v.get('parent')==key]
            need(not parent and t['execution']=='track' and members and sorted(members)==sorted(t['children']),f'{key}: broken child list')
            for field in ('requirements','agentic_tests'):
                need({item for k in members for item in ts[k][field]}==set(t[field]),f'{key}: incomplete {field}')
            continue
        need(not t.get('children') and len(t['agentic_tests'])==1,f'{key}: expected one primary case')
        ref=t['agentic_tests'][0]
        need(ref in cases_by_id, f'{key}: missing {ref}')
        c=cases_by_id[ref]
        need(c['tickets']==[key] and c['release']==t['target_version'] and c['scope'] in ('task','experiment'),f'{key}: wrong case owner')
        need(set(c['requirements'])==set(t['requirements']),f'{key}: case coverage mismatch')
        covered.update(c['requirements'])
        linked.add(ref)
    need(covered==set(owners),f'Uncovered requirements: {sorted(set(owners)-covered)}')
    need(set(owners.values())==set(specs),'Specification without agentic coverage')
    for rid,r in releases.items():
        for group,kind in [('tasks','task'),('epics','epic')]:
            expected=sorted((k for k,t in ts.items() if t['target_version']==rid and t['kind']==kind),key=position)
            need(r[group]==expected,f'{rid}: incorrect {group} or rank order')
        g=r['agentic_gate']
        need(g in cases_by_id,f'{rid}: missing release test')
        gate=cases_by_id[g]
        need(gate['scope']=='release' and gate['release']==rid and gate['tickets']==r['tasks'],f'{rid}: wrong gate scope')
        need(set(data['tests'][r['acceptance_test']]['reqs'])<=set(gate['requirements']),f'{rid}: unlinked acceptance check')
        need(set(r['focus'])<=set(r['tasks']+r['epics']),f'{rid}: misplaced focus')
        if rid in ('VER-001','VER-002'):
            need(set(r['required_paths'])=={k for k in r['tasks'] if ts[k]['parent'] in r['focus']},f'{rid}: missing mandatory paths')
        linked.add(g)
    need(linked==set(cases_by_id),'Unreferenced agentic test')

def rows(data):
    for rid,release in data['releases'].items():
        for key in release['tasks']:
            t=data['tickets'][key]
            for req in t['requirements']:
                spec=data['requirements'][req]
                manual=' '.join(k for k in t['tests'] if req in data['tests'][k]['reqs'])
                yield [rid,t['parent'] or '',key,t['title'],t['execution'],t['priority'],spec,t['spec_revisions'][spec],req,t['agentic_tests'][0],manual,release['agentic_gate'],' '.join(t['depends_on'])]

def matrix(data):
    target=io.StringIO()
    out=csv.writer(target,lineterminator='\n')
    out.writerow('release epic task title intent priority spec revision requirement agentic_test related_procedures release_gate dependencies'.split())
    out.writerows(rows(data))
    return target.getvalue()

def brief(data,key):
    t=data['tickets'].get(key)
    need(t is not None,f'Unknown ticket {key}')
    rid=t['target_version']
    print(f"# {key} · {t['title']}\n\n{rid} / {t['priority']} / {t['execution']} / {t['status']} / {t['workflow_revision']}")
    print(f"\nRead AGENTS.md, .vibe/AGENTS.md and .vibe/tickets/{key}/ticket.md including the thread.")
    if t['kind']=='epic':
        print('Tracking only. Select an individual task.')
        for child in t['children']:
            print(child,data['tickets'][child]['title'])
        return
    print('Parent:',t['parent'] or 'None')
    print('Check prerequisites before implementation. A plan alone is not acceptance.')
    for d in t['depends_on']:
        print(' -',d,data['tickets'][d]['status'],data['tickets'][d]['title'])
    print('\n'+t['body'])
    for s,rev in t['spec_revisions'].items():
        print(f"\n{s} revision {rev} · .vibe/docs/specs/{data['specs'][s]['file']}")
        print(' '.join(q for q in t['requirements'] if data['requirements'][q]==s))
    for note in t['notes']:
        print('Ticket note:',note['author'],note['body'])
    print('\nPrimary independent test · read .vibe/tests/agentic/README.md')
    print(yaml.safe_dump(data['agentic'][t['agentic_tests'][0]],sort_keys=False,allow_unicode=True))
    print('Related procedures may span multiple tasks. Use only the applicable assertions.')
    for j in t['tests']:
        print(j,data['tests'][j]['text'])
    print('\nSuggested trailers for a change that actually implements this scope')
    print('Ticket:',key)
    for s in t['specs']:print('Spec:',s)
    for q in t['requirements']:print('Requirement:',q)
def indexes(base, data):
    root=base/'.vibe'
    index=['# Ordered work by release','',
           'Generated from the current planning records. Each row represents one task. Parent epics are tracking records. A check definition supplies no result. See the [spec index](spec-index.md) and [coverage matrix](../trace/coverage.csv).','']
    def ticket(key):
        return f'[{key}](../tickets/{key}/ticket.md)' if key else '—'
    def case(key):
        return f'[{key}](../tests/agentic/{key}.yaml)'
    def spec(key):
        return f"[{key}](../docs/specs/{data['specs'][key]['file']})"
    for rid,r in data['releases'].items():
        index += [f"## {r['name']}",'',f"[{rid}](../releases/{rid}.yaml) · {len(r['epics'])} epics · {len(r['tasks'])} tasks · {case(r['agentic_gate'])}",'',r['objective'],'',
                  '| Task | Work | Priority | Epic | Prerequisites | Primary case |','|---|---|---|---|---|---|']
        for k in r['tasks']:
            t=data['tickets'][k]
            deps=' '.join(ticket(d) for d in t['depends_on']) or '—'
            index.append(f"| {ticket(k)} | {t['title']} | {t['priority']} | {ticket(t['parent'])} | {deps} | {case(t['agentic_tests'][0])} |")
        index.append('')
    (root/'planning/index.md').write_text('\n'.join(index),encoding='utf-8')
    book=['# Specifications and verification','',
          'Generated from pinned task and case records. Each requirement appears with every linked work item. For the complete scope, review each linked procedure. [Ordered work](index.md) · [Test protocol](../tests/agentic/README.md)','']
    tuples=list(rows(data))
    for k,s in sorted(data['specs'].items()):
        parent=spec(s['parent']) if s['parent'] else 'Root'
        book.extend([f"## {s['title']}",'',f"{spec(k)} · Revision {s['revision']} · {parent}",'',
                  '| Requirement | Release | Task | Primary case | Related checks |','|---|---|---|---|---|'])
        for q in s['reqs']:
            for rec in tuples:
                if rec[8]==q:
                    book.append(f"| {q} | {rec[0]} | {ticket(rec[2])} | {case(rec[9])} | {rec[10]} |")
        book.append('')
    (root/'planning/spec-index.md').write_text('\n'.join(book),encoding='utf-8')
    (root/'trace/coverage.csv').write_bytes(matrix(data).encode('utf-8'))
