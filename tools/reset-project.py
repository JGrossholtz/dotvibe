#!/usr/bin/env python3
"""Restart an embedded dotvibe trial from the main Git checkout on Linux."""
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess as sp
import sys
import tempfile
import time


def output(*args):
    return sp.check_output(args, text=True).rstrip('\n')


def git(*args):
    return output('git', *args)


def check(valid, message):
    if not valid:
        raise SystemExit(message)


def check_audits(data, roots):
    audits = data / 'audits'
    check(not audits.is_symlink(), 'Unexpected audit directory.')
    result = []
    for path in audits.iterdir() if audits.exists() else []:
        branch = 'dotvibe/audit-' + path.name
        check(re.fullmatch('[a-f0-9]{12}', path.name) and not path.is_symlink()
              and git('-C', path, 'rev-parse', '--show-toplevel') == str(path)
              and Path(git('-C', path, 'rev-parse', '--path-format=absolute', '--git-common-dir')) == Path.cwd() / '.git'
              and git('-C', path, 'branch', '--show-current') == branch, 'Unexpected audit checkout.')
        check(not git('-C', path, 'status', '--porcelain', '--ignored', '--', '.', ':(exclude).vibe')
              and not git('-C', path, 'ls-files', '.vibe')
              and not git('-C', path, 'ls-tree', 'HEAD', '.vibe')
              and not (path / '.vibe').is_symlink(), 'Changed audit. Save your work first.')
        check(sp.run(['git', 'merge-base', '--is-ancestor', 'refs/heads/' + branch, 'HEAD']).returncode == 0,
              'Unmerged audit. Save your work first.')
        result.append((path, branch))
    allowed = {str(path) for path, _ in result}
    for record in git('worktree', 'list', '--porcelain', '-z').split('\0\0'):
        path = record.split('\0')[0].removeprefix('worktree ')
        if any(root == Path(path) or root in Path(path).parents for root in roots):
            check(path in allowed and '\0locked' not in record, 'Unexpected or locked worktree.')
    return result


def main():
    os.umask(0o077)
    for key in list(os.environ):
        if key.startswith('GIT_'):
            del os.environ[key]
    repo = Path.cwd()
    knowledge = repo / '.vibe'
    check(len(sys.argv) == 1 and 'DOTVIBE_HOME' not in os.environ, 'Run dotvibe-reset without arguments or DOTVIBE_HOME.')
    check((repo / '.git').is_dir() and git('rev-parse', '--show-toplevel') == str(repo),
          'Run from the root of the main Git checkout.')
    check(not git('ls-files', '.vibe') and not git('ls-tree', 'HEAD', '.vibe'), 'Cannot reset tracked knowledge.')
    paths = json.loads(output('dotvibe', 'paths', '--json'))
    preview = json.loads(output('dotvibe', 'init', '--json'))
    check(paths['layout'] == 'xdg' and preview['storage'] == 'embedded'
          and preview['repository'] == str(repo) and preview['knowledge'] == str(knowledge)
          and preview['registry']['action'] == 'preserve' and not knowledge.is_symlink(),
          'Expected a registered embedded Linux trial.')
    data, state = Path(paths['data']), Path(paths['state'])
    roots = [knowledge] + [Path(paths[k]) for k in ('config', 'data', 'cache', 'runtime', 'state')]
    check_audits(data, roots)
    if sp.run(['dotvibe', 'status', '--json'], capture_output=True).returncode == 0:
        sp.run(['dotvibe', 'stop'], check=True)
    lock = data / 'daemon.lock.sqlite'
    check(not lock.is_symlink(), 'Unexpected worker lock.')
    if lock.exists():
        with sqlite3.connect(lock, timeout=5) as db:
            db.execute('BEGIN EXCLUSIVE')
        db.close()
    audits = check_audits(data, roots)
    backups = state.parent.parent / 'backups'
    backups.mkdir(parents=True, exist_ok=True)
    check(backups.resolve() == backups and repo not in backups.parents, 'Unexpected backup directory.')
    backup = Path(tempfile.mkdtemp(prefix=paths['key'] + '-', dir=backups))
    print('Backup', backup, flush=True)
    for path, branch in audits:
        if (path / '.vibe').exists():
            shutil.move(path / '.vibe', backup / path.name)
        sp.run(['git', 'worktree', 'remove', path], check=True)
        sp.run(['git', 'branch', '-d', branch], check=True)
    for name in ['knowledge', 'config', 'data', 'cache', 'runtime', 'state']:
        source = knowledge if name == 'knowledge' else Path(paths[name])
        if source.exists():
            shutil.move(source, backup / name)
    sp.run(['dotvibe', 'init', '--apply'], check=True)
    state.mkdir(parents=True, exist_ok=True)
    log = state / 'worker.log'
    with log.open('a') as stream:
        worker = sp.Popen(['dotvibe', 'start'], stdin=sp.DEVNULL, stdout=stream, stderr=sp.STDOUT, start_new_session=True)
    for _ in range(40):
        time.sleep(0.25)
        if worker.poll() is not None:
            break
        if sp.run(['dotvibe', 'status', '--json'], capture_output=True).returncode == 0:
            sp.run(['dotvibe', 'view', '--allow-spec'], check=True)
            return
    raise SystemExit(f'Check the worker log at {log}.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, sqlite3.Error, sp.CalledProcessError) as error:
        sys.exit(f'Reset stopped. {error}')
