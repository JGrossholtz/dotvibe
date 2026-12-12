"""Create an isolated two-branch source repository for prototype checks."""
from pathlib import Path
import tempfile
import json
import os
import subprocess

def create(folder):
    folder=Path(folder).resolve()
    repo=folder/'button-lab'
    repo.mkdir()
    env={k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL=os.devnull,GIT_TERMINAL_PROMPT='0')
    def git(*args):
        return subprocess.check_output(['git',*args],cwd=repo,env=env,text=True,stderr=subprocess.STDOUT).strip()
    git('init','-q','-b','main')
    git('config','user.name','dotvibe fixture')
    git('config','user.email','fixture@example.invalid')
    (repo/'.gitignore').write_text('build/\n.vibe/.local/\n',encoding='utf-8')
    (repo/'button.txt').write_text('held=repeat\n',encoding='utf-8')
    git('add','.gitignore','button.txt')
    git('commit','-qm','Initial button behavior')
    main=git('rev-parse','HEAD')
    git('switch','-qc','trial')
    (repo/'startup.txt').write_text('startup=wait-for-release\n',encoding='utf-8')
    git('add','startup.txt')
    git('commit','-qm','Add trial-only startup rule')
    trial=git('rev-parse','HEAD')
    git('switch','-q','main')
    if git('remote') or git('status','--porcelain') or main==trial:
        raise ValueError('Invalid fixture')
    data=dict(repository=repo.name,active_branch='main',heads={'main':main,'trial':trial},remote=None,
              request={'title':'Prevent repeated button events','type':'prototype','base':'trial','target_version':None},
              expected_on_create={'new_worktrees':0,'agent_runs':0,'pull_requests':0},
              expected_on_open={'start_sha':trial,'marker_file':'startup.txt','reopen_same_folder':True})
    (folder/'fixture.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
    return data

if __name__=='__main__':
    root=Path(tempfile.mkdtemp(prefix='dotvibe-fixture-'))
    create(root)
    print(root/'fixture.json')
