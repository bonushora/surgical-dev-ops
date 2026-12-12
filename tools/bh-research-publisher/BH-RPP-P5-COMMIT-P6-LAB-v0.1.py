#!/usr/bin/python3
"""P5 local historical source commit + scoped synthetic P6 sequence. No remote write."""
import hashlib, os, re, subprocess as sp, sys, resource
from pathlib import Path
ROOT=Path.home()/'Desenvolvimento/bonushora/surgical-dev-ops/.local-evidence/bh-rpp-operational/candidate'
HEAD='f278fb7575473c8fdaaa726286f682b1c949cf33'
BRANCH='qualify/bh-rpp-keyring-r6b-p4-native'
PINS={
    "tests/accelerator/bh-research-publisher-linux-bwrap-physical-probe.test.js": "e60e04285a90c6c1eab397938362b90f48a4944d3b87629d94b78d552f9d04b9",
    "tests/accelerator/bh-research-publisher-zenodo-credential-broker-offline.test.js": "7b45a10856831d4de403fece241ed487ef7122b8ce1b85afe7e10acad352a167",
    "tests/accelerator/bh-research-publisher-zenodo-credential-process-isolation-offline.test.js": "93e587fd11ed44c3408d7377cfb69fe60de36671e6689f2b5cd317cdc12b118a",
    "tools/bh-research-publisher/R6B-P4-LINUX-BWRAP-PHYSICAL-PROBE.md": "b3fffdc11f9a94d3a3e21b9bb58d78d11d5be1f077fe08e0eaa121e26d3603b1",
    "tools/bh-research-publisher/linux-zenodo-bwrap-physical-probe.js": "c2efe38ffa99700ce2c8c8cc7c87e31a3a817370e20e58777c5a481a8f50ea66",
    "tools/bh-research-publisher/zenodo-bwrap-physical-probe-worker.js": "ab415478bccfc24d8cc13fa25efea5c8cb40f0e4198d10fe694c5115d8a4987b",
    "tools/bh-research-publisher/zenodo-credential-broker-offline.js": "47efb9f4c401d569e9ec001da8f971e2a6736139b65ba207fbc1e9b816a8f264",
    "tools/bh-research-publisher/zenodo-credential-process-isolation-offline.js": "7b99a7cf5a056cf4867a92253c6df5b1fb0349fd5a6d13c56dfad78b7e57fc7f",
    "tools/bh-research-publisher/zenodo-credential-worker-offline.js": "2048507c1fa4344965c9545ee598f2235dfe509e631b3c5bcd54c0457ec2ed69"
}
WORKER=r'''import os,sys,time,subprocess as sp,secrets,contextlib
from pathlib import Path
stage='ISOLATION'
def need(ok):
    if not ok: raise RuntimeError()
def guard():
    global stage
    keys='user mnt pid net ipc uts'.split()
    need(len(sys.argv)==7 and all(os.readlink('/proc/self/ns/'+k)!=v for k,v in zip(keys,sys.argv[1:])))
    need(not any(Path(p).exists() for p in ['/home','/run/user','/root','/mnt/data','/var/run','/etc/passwd']))
    need(set(os.environ)<=set('PATH HOME LANG LC_ALL XDG_RUNTIME_DIR'.split()))
    need(os.environ['HOME']=='/tmp/p5/home' and os.environ['XDG_RUNTIME_DIR']=='/tmp/p5/runtime')
    need(any(x.startswith('CapEff:') and int(x.split()[1],16)==0 for x in Path('/proc/self/status').read_text().splitlines()))
    mounts=[x.split() for x in Path('/proc/self/mountinfo').read_text().splitlines()]
    need([x[4] for x in mounts if x[4]=='/usr' and 'ro' in x[5].split(',')]==['/usr'])
    need(any(x[4]=='/tmp' and x[x.index('-')+1]=='tmpfs' for x in mounts))
    stage='PRIVATE_HOME'
    os.umask(0o077)
    for name in ['home','runtime','control']: Path(name).mkdir(mode=0o700)
    Path('/etc/passwd').write_text('p5:x:%d:%d:Lab:/tmp/p5/home:/bin/false\n'%(os.getuid(),os.getgid()))
    Path('/etc/group').write_text('p5:x:%d:\n'%os.getgid())
    Path('/etc/machine-id').write_text(secrets.token_hex(16)+'\n')
@contextlib.contextmanager
def child(*argv):
    p=sp.Popen(argv,stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.DEVNULL)
    try: yield p
    finally:
        if p.poll() is None:
            p.terminate()
            try:p.wait(2)
            except sp.TimeoutExpired:p.kill();p.wait(2)
def waitfor(fn,proc):
    for _ in range(100):
        need(proc.poll() is None)
        if fn():return
        time.sleep(.04)
    raise TimeoutError()
def lab():
    global stage
    stage='PYTHON_GIO'
    from gi.repository import Gio,GLib
    V=GLib.Variant
    stage='PRIVATE_BUS'
    sock=Path.cwd()/'runtime/bus'
    address='unix:path='+str(sock)
    os.environ['DBUS_SESSION_BUS_ADDRESS']=address
    Path('bus.conf').write_text('<busconfig><type>session</type><listen>'+address+'</listen><auth>EXTERNAL</auth><policy context="default"><allow user="*"/><allow own="*"/><allow send_destination="*"/><allow receive_sender="*"/></policy></busconfig>')
    with child('/usr/bin/dbus-daemon','--nofork','--nopidfile','--config-file='+str(Path.cwd()/'bus.conf')) as bus:
        waitfor(sock.is_socket,bus)
        flags=Gio.DBusConnectionFlags
        conn=Gio.DBusConnection.new_for_address_sync(address,flags.AUTHENTICATION_CLIENT|flags.MESSAGE_BUS_CONNECTION,None,None)
        def call(dest,path,iface,method,sig=None,args=()):
            return conn.call_sync(dest,path,iface,method,V(sig,args) if sig else None,None,Gio.DBusCallFlags.NO_AUTO_START,1800,None).unpack()
        db='org.freedesktop.DBus'
        def query(method,name):return call(db,'/org/freedesktop/DBus',db,method,'(s)',(name,))[0]
        name='org.freedesktop.secrets'
        need(not query('NameHasOwner',name))
        stage='DAEMON_START'
        with child('/usr/bin/gnome-keyring-daemon','--foreground','--components=secrets','--control-directory='+str(Path.cwd()/'control')) as daemon:
            waitfor(lambda:query('NameHasOwner',name),daemon)
            stage='DAEMON_IDENTITY'
            owner=query('GetNameOwner',name)
            need(query('GetConnectionUnixProcessID',owner)==daemon.pid)
            prefix='org.freedesktop.Secret.'
            root='/org/freedesktop/secrets'
            def api(p,i,m,s=None,a=()):return call(owner,p,prefix+i,m,s,a)
            stage='SESSION_COLLECTION'
            col=root+'/collection/session'
            attrs={'application':'bh-rpp-p5-lab','run':secrets.token_hex(12)}
            def find():return api(col,'Collection','SearchItems','(a{ss})',(attrs,))[0]
            need(find()==[])
            stage='OPEN_SYNTHETIC'
            _,session=api(root,'Service','OpenSession','(sv)',('plain',V('s','')))
            need(session.startswith(root+'/session/'))
            stage='CREATE_SYNTHETIC'
            value=b'BH-P5-FIXTURE-'+secrets.token_hex(16).encode()
            props={prefix+'Item.Label':V('s','BH-P5 temporary fixture'),prefix+'Item.Attributes':V('a{ss}',attrs)}
            item,prompt=api(col,'Collection','CreateItem','(a{sv}(oayays)b)',(props,(session,b'',value,'text/plain'),False))
            need(prompt=='/' and item.startswith(col+'/'))
            stage='UNIQUE_MATCH'
            need(find()==[item])
            stage='COMPARE_SYNTHETIC'
            sid,param,data,kind=api(item,'Item','GetSecret','(o)',(session,))[0]
            need(sid==session and not param and secrets.compare_digest(bytes(data),value))
            stage='DELETE_SYNTHETIC'
            need(api(item,'Item','Delete')==('/',) and find()==[])
            stage='CLOSE'
            api(session,'Session','Close')
            need(query('GetNameOwner',name)==owner and daemon.poll() is None)
            conn.close_sync(None)
if __name__=='__main__':
    try:
        guard()
        lab()
        print('P5_PRIVATE_SYNTHETIC_OK')
    except Exception:
        print('BLOCKED_'+stage)
        sys.exit(3)
'''
ENV={'PATH':'/usr/bin:/bin','LANG':'C','LC_ALL':'C'}
def need(x,code):
    if not x:raise ValueError(code)
def git(*args):
    r=sp.run(['/usr/bin/git','--no-optional-locks',*args],cwd=ROOT,env=dict(ENV,GIT_NO_LAZY_FETCH='1',HOME=str(Path.home()),GIT_TERMINAL_PROMPT='0'),stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL,timeout=10)
    need(r.returncode==0,'GIT_OPERATION')
    return r.stdout.decode().strip()
def baseline():
    need(ROOT.is_dir() and ROOT.resolve()==ROOT,'CHECKOUT')
    need(git('rev-parse','--show-toplevel')==str(ROOT) and git('rev-parse','HEAD')==HEAD and git('branch','--show-current')==BRANCH,'P4_IDENTITY')
    need(not git('-c','core.fsmonitor=false','status','--porcelain=v1','--untracked-files=all'),'WORKTREE')
    for p,h in PINS.items():
        f=ROOT/p
        need(f.resolve()==f and f.is_file() and hashlib.sha256(f.read_bytes()).hexdigest()==h,'P4_HASH')
def preflight():
    for name in ['bwrap','dbus-daemon','gnome-keyring-daemon','env','python3']:
        p=Path('/usr/bin')/name
        need(p.is_file() and os.access(p,os.X_OK),'MISSING_'+name)
        f=p.resolve()
        need(f.parent==Path('/usr/bin') and f.stat().st_uid==0 and not f.stat().st_mode&0o6022,'BINARY_'+name)
    need(sp.check_output(['/usr/bin/bwrap','--version'],env=ENV,timeout=4).strip()==b'bubblewrap 0.6.1','BWRAP_VERSION')
def command():
    ids=[os.readlink('/proc/self/ns/'+k) for k in 'user mnt pid net ipc uts'.split()]
    return ['/usr/bin/bwrap','--unshare-user','--unshare-pid','--unshare-net','--unshare-ipc','--unshare-uts',
      '--new-session','--die-with-parent','--cap-drop','ALL','--clearenv',
      '--ro-bind','/usr','/usr','--symlink','usr/lib','/lib','--symlink','usr/lib64','/lib64','--symlink','usr/bin','/bin',
      '--dev','/dev','--proc','/proc','--tmpfs','/etc','--tmpfs','/tmp','--dir','/tmp/p5',
      '--chdir','/tmp/p5','--','/usr/bin/env','-i','PATH=/usr/bin:/bin','LANG=C','LC_ALL=C',
      'HOME=/tmp/p5/home','XDG_RUNTIME_DIR=/tmp/p5/runtime','/usr/bin/python3','-IB','-c',WORKER,*ids]
SOURCE=b'#!/usr/bin/python3\n"""BH-RPP R6B-P5 v0.1. Standalone disposable synthetic provider test only.\nNo host bus, credential, publication, installation, Git write or fallback.\nThe previous P4 receipt remains scoped to P4. No production broker is wired.\n"""\nimport hashlib, os, re, subprocess as sp, sys, resource\nfrom pathlib import Path\nROOT=Path.home()/\'Desenvolvimento/bonushora/surgical-dev-ops/.local-evidence/bh-rpp-operational/candidate\'\nHEAD=\'f278fb7575473c8fdaaa726286f682b1c949cf33\'\nBRANCH=\'qualify/bh-rpp-keyring-r6b-p4-native\'\nPINS={\n    "tests/accelerator/bh-research-publisher-linux-bwrap-physical-probe.test.js": "e60e04285a90c6c1eab397938362b90f48a4944d3b87629d94b78d552f9d04b9",\n    "tests/accelerator/bh-research-publisher-zenodo-credential-broker-offline.test.js": "7b45a10856831d4de403fece241ed487ef7122b8ce1b85afe7e10acad352a167",\n    "tests/accelerator/bh-research-publisher-zenodo-credential-process-isolation-offline.test.js": "93e587fd11ed44c3408d7377cfb69fe60de36671e6689f2b5cd317cdc12b118a",\n    "tools/bh-research-publisher/R6B-P4-LINUX-BWRAP-PHYSICAL-PROBE.md": "b3fffdc11f9a94d3a3e21b9bb58d78d11d5be1f077fe08e0eaa121e26d3603b1",\n    "tools/bh-research-publisher/linux-zenodo-bwrap-physical-probe.js": "c2efe38ffa99700ce2c8c8cc7c87e31a3a817370e20e58777c5a481a8f50ea66",\n    "tools/bh-research-publisher/zenodo-bwrap-physical-probe-worker.js": "ab415478bccfc24d8cc13fa25efea5c8cb40f0e4198d10fe694c5115d8a4987b",\n    "tools/bh-research-publisher/zenodo-credential-broker-offline.js": "47efb9f4c401d569e9ec001da8f971e2a6736139b65ba207fbc1e9b816a8f264",\n    "tools/bh-research-publisher/zenodo-credential-process-isolation-offline.js": "7b99a7cf5a056cf4867a92253c6df5b1fb0349fd5a6d13c56dfad78b7e57fc7f",\n    "tools/bh-research-publisher/zenodo-credential-worker-offline.js": "2048507c1fa4344965c9545ee598f2235dfe509e631b3c5bcd54c0457ec2ed69"\n}\nWORKER=r\'\'\'import os,sys,time,subprocess as sp,secrets,contextlib\nfrom pathlib import Path\nstage=\'ISOLATION\'\ndef need(ok):\n    if not ok: raise RuntimeError()\ndef guard():\n    global stage\n    keys=\'user mnt pid net ipc uts\'.split()\n    need(len(sys.argv)==7 and all(os.readlink(\'/proc/self/ns/\'+k)!=v for k,v in zip(keys,sys.argv[1:])))\n    need(not any(Path(p).exists() for p in [\'/home\',\'/run/user\',\'/root\',\'/mnt/data\',\'/var/run\',\'/etc/passwd\']))\n    need(set(os.environ)<=set(\'PATH HOME LANG LC_ALL XDG_RUNTIME_DIR\'.split()))\n    need(os.environ[\'HOME\']==\'/tmp/p5/home\' and os.environ[\'XDG_RUNTIME_DIR\']==\'/tmp/p5/runtime\')\n    need(any(x.startswith(\'CapEff:\') and int(x.split()[1],16)==0 for x in Path(\'/proc/self/status\').read_text().splitlines()))\n    mounts=[x.split() for x in Path(\'/proc/self/mountinfo\').read_text().splitlines()]\n    need([x[4] for x in mounts if x[4]==\'/usr\' and \'ro\' in x[5].split(\',\')]==[\'/usr\'])\n    need(any(x[4]==\'/tmp\' and x[x.index(\'-\')+1]==\'tmpfs\' for x in mounts))\n    stage=\'PRIVATE_HOME\'\n    os.umask(0o077)\n    for name in [\'home\',\'runtime\',\'control\']: Path(name).mkdir(mode=0o700)\n    Path(\'/etc/passwd\').write_text(\'p5:x:%d:%d:Lab:/tmp/p5/home:/bin/false\\n\'%(os.getuid(),os.getgid()))\n    Path(\'/etc/group\').write_text(\'p5:x:%d:\\n\'%os.getgid())\n    Path(\'/etc/machine-id\').write_text(secrets.token_hex(16)+\'\\n\')\n@contextlib.contextmanager\ndef child(*argv):\n    p=sp.Popen(argv,stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.DEVNULL)\n    try: yield p\n    finally:\n        if p.poll() is None:\n            p.terminate()\n            try:p.wait(2)\n            except sp.TimeoutExpired:p.kill();p.wait(2)\ndef waitfor(fn,proc):\n    for _ in range(100):\n        need(proc.poll() is None)\n        if fn():return\n        time.sleep(.04)\n    raise TimeoutError()\ndef lab():\n    global stage\n    stage=\'PYTHON_GIO\'\n    from gi.repository import Gio,GLib\n    V=GLib.Variant\n    stage=\'PRIVATE_BUS\'\n    sock=Path.cwd()/\'runtime/bus\'\n    address=\'unix:path=\'+str(sock)\n    os.environ[\'DBUS_SESSION_BUS_ADDRESS\']=address\n    Path(\'bus.conf\').write_text(\'<busconfig><type>session</type><listen>\'+address+\'</listen><auth>EXTERNAL</auth><policy context="default"><allow user="*"/><allow own="*"/><allow send_destination="*"/><allow receive_sender="*"/></policy></busconfig>\')\n    with child(\'/usr/bin/dbus-daemon\',\'--nofork\',\'--nopidfile\',\'--config-file=\'+str(Path.cwd()/\'bus.conf\')) as bus:\n        waitfor(sock.is_socket,bus)\n        flags=Gio.DBusConnectionFlags\n        conn=Gio.DBusConnection.new_for_address_sync(address,flags.AUTHENTICATION_CLIENT|flags.MESSAGE_BUS_CONNECTION,None,None)\n        def call(dest,path,iface,method,sig=None,args=()):\n            return conn.call_sync(dest,path,iface,method,V(sig,args) if sig else None,None,Gio.DBusCallFlags.NO_AUTO_START,1800,None).unpack()\n        db=\'org.freedesktop.DBus\'\n        def query(method,name):return call(db,\'/org/freedesktop/DBus\',db,method,\'(s)\',(name,))[0]\n        name=\'org.freedesktop.secrets\'\n        need(not query(\'NameHasOwner\',name))\n        stage=\'DAEMON_START\'\n        with child(\'/usr/bin/gnome-keyring-daemon\',\'--foreground\',\'--components=secrets\',\'--control-directory=\'+str(Path.cwd()/\'control\')) as daemon:\n            waitfor(lambda:query(\'NameHasOwner\',name),daemon)\n            stage=\'DAEMON_IDENTITY\'\n            owner=query(\'GetNameOwner\',name)\n            need(query(\'GetConnectionUnixProcessID\',owner)==daemon.pid)\n            prefix=\'org.freedesktop.Secret.\'\n            root=\'/org/freedesktop/secrets\'\n            def api(p,i,m,s=None,a=()):return call(owner,p,prefix+i,m,s,a)\n            stage=\'SESSION_COLLECTION\'\n            col=root+\'/collection/session\'\n            attrs={\'application\':\'bh-rpp-p5-lab\',\'run\':secrets.token_hex(12)}\n            def find():return api(col,\'Collection\',\'SearchItems\',\'(a{ss})\',(attrs,))[0]\n            need(find()==[])\n            stage=\'OPEN_SYNTHETIC\'\n            _,session=api(root,\'Service\',\'OpenSession\',\'(sv)\',(\'plain\',V(\'s\',\'\')))\n            need(session.startswith(root+\'/session/\'))\n            stage=\'CREATE_SYNTHETIC\'\n            value=b\'BH-P5-FIXTURE-\'+secrets.token_hex(16).encode()\n            props={prefix+\'Item.Label\':V(\'s\',\'BH-P5 temporary fixture\'),prefix+\'Item.Attributes\':V(\'a{ss}\',attrs)}\n            item,prompt=api(col,\'Collection\',\'CreateItem\',\'(a{sv}(oayays)b)\',(props,(session,b\'\',value,\'text/plain\'),False))\n            need(prompt==\'/\' and item.startswith(col+\'/\'))\n            stage=\'UNIQUE_MATCH\'\n            need(find()==[item])\n            stage=\'COMPARE_SYNTHETIC\'\n            sid,param,data,kind=api(item,\'Item\',\'GetSecret\',\'(o)\',(session,))[0]\n            need(sid==session and not param and secrets.compare_digest(bytes(data),value))\n            stage=\'DELETE_SYNTHETIC\'\n            need(api(item,\'Item\',\'Delete\')==(\'/\',) and find()==[])\n            stage=\'CLOSE\'\n            api(session,\'Session\',\'Close\')\n            need(query(\'GetNameOwner\',name)==owner and daemon.poll() is None)\n            conn.close_sync(None)\nif __name__==\'__main__\':\n    try:\n        guard()\n        lab()\n        print(\'P5_PRIVATE_SYNTHETIC_OK\')\n    except Exception:\n        print(\'BLOCKED_\'+stage)\n        sys.exit(3)\n\'\'\'\nENV={\'PATH\':\'/usr/bin:/bin\',\'LANG\':\'C\',\'LC_ALL\':\'C\'}\ndef need(x,code):\n    if not x:raise ValueError(code)\ndef git(*args):\n    r=sp.run([\'/usr/bin/git\',\'--no-optional-locks\',*args],cwd=ROOT,env=dict(ENV,GIT_NO_LAZY_FETCH=\'1\',HOME=str(Path.home()),GIT_TERMINAL_PROMPT=\'0\'),stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL,timeout=10)\n    need(r.returncode==0,\'GIT_READ\')\n    return r.stdout.decode().strip()\ndef baseline():\n    need(ROOT.is_dir() and ROOT.resolve()==ROOT,\'CHECKOUT\')\n    need(git(\'rev-parse\',\'--show-toplevel\')==str(ROOT) and git(\'rev-parse\',\'HEAD\')==HEAD and git(\'branch\',\'--show-current\')==BRANCH,\'P4_IDENTITY\')\n    need(not git(\'-c\',\'core.fsmonitor=false\',\'status\',\'--porcelain=v1\',\'--untracked-files=all\'),\'WORKTREE\')\n    for p,h in PINS.items():\n        f=ROOT/p\n        need(f.resolve()==f and f.is_file() and hashlib.sha256(f.read_bytes()).hexdigest()==h,\'P4_HASH\')\ndef preflight():\n    for name in [\'bwrap\',\'dbus-daemon\',\'gnome-keyring-daemon\',\'env\',\'python3\']:\n        p=Path(\'/usr/bin\')/name\n        need(p.is_file() and os.access(p,os.X_OK),\'MISSING_\'+name)\n        f=p.resolve()\n        need(f.parent==Path(\'/usr/bin\') and f.stat().st_uid==0 and not f.stat().st_mode&0o6022,\'BINARY_\'+name)\n    need(sp.check_output([\'/usr/bin/bwrap\',\'--version\'],env=ENV,timeout=4).strip()==b\'bubblewrap 0.6.1\',\'BWRAP_VERSION\')\ndef command():\n    ids=[os.readlink(\'/proc/self/ns/\'+k) for k in \'user mnt pid net ipc uts\'.split()]\n    return [\'/usr/bin/bwrap\',\'--unshare-user\',\'--unshare-pid\',\'--unshare-net\',\'--unshare-ipc\',\'--unshare-uts\',\n      \'--new-session\',\'--die-with-parent\',\'--cap-drop\',\'ALL\',\'--clearenv\',\n      \'--ro-bind\',\'/usr\',\'/usr\',\'--symlink\',\'usr/lib\',\'/lib\',\'--symlink\',\'usr/lib64\',\'/lib64\',\'--symlink\',\'usr/bin\',\'/bin\',\n      \'--dev\',\'/dev\',\'--proc\',\'/proc\',\'--tmpfs\',\'/etc\',\'--tmpfs\',\'/tmp\',\'--dir\',\'/tmp/p5\',\n      \'--chdir\',\'/tmp/p5\',\'--\',\'/usr/bin/env\',\'-i\',\'PATH=/usr/bin:/bin\',\'LANG=C\',\'LC_ALL=C\',\n      \'HOME=/tmp/p5/home\',\'XDG_RUNTIME_DIR=/tmp/p5/runtime\',\'/usr/bin/python3\',\'-IB\',\'-c\',WORKER,*ids]\ndef validate(r):\n    if r.returncode==3 and re.fullmatch(rb\'BLOCKED_[A-Z_]{2,40}\\n\',r.stdout):\n        raise ValueError(r.stdout.decode().strip()[8:])\n    need(r.returncode==0 and r.stdout==b\'P5_PRIVATE_SYNTHETIC_OK\\n\',\'SANDBOX_OR_RECEIPT\')\ndef main():\n    need(len(sys.argv)==1 and os.getuid()!=0 and os.geteuid()==os.getuid(),\'OPERATOR\')\n    os.umask(0o077)\n    resource.setrlimit(resource.RLIMIT_CORE,(0,0))\n    baseline()\n    print(\'P4_BASELINE=\'+HEAD,flush=True)\n    preflight()\n    print(\'P5_LAB=STARTING\',flush=True)\n    result=sp.run(command(),cwd=\'/\',env=ENV,timeout=30,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL)\n    validate(result)\n    baseline()\n    print(\'PRIVATE_BUS_AND_PROVIDER_PID=PASS\\nSYNTHETIC_CREATE_FIND_COMPARE_DELETE=PASS\\nP4_POSTCHECK=PASS\\nP5_NATIVE_EPHEMERAL_SYNTHETIC=PASS\')\nif __name__==\'__main__\':\n    rc=0\n    try:main()\n    except Exception as e:\n        msg=str(e) if type(e)==ValueError and re.fullmatch(\'[A-Za-z0-9_-]{1,64}\',str(e)) else type(e).__name__\n        print(\'P5_BLOCKED=\'+msg)\n        rc=3\n    print(\'PERSONAL_KEYRING=OUT_OF_SCOPE\\nZENODO_AUTHORIZATION=NONE\\nBH_RPP_GLOBAL_GREEN=FALSE\')\n    sys.exit(rc)\n'
DIGEST='dc0ef8d15fb500501fe1206de415261d7e3a29f58e21044fb1bbab613a014e35'
import secrets,contextlib
DEST='qualify/bh-rpp-keyring-r6b-p5-native'
D='tools/bh-research-publisher/'
P5=D+'BH-RPP-R6B-P5-LAB-v0.1.py'
NODE=Path.home()/'.nvm/versions/node/v24.18.0/bin/node'
JS="'use strict';\nconst a=require('node:assert/strict'),fs=require('node:fs');\nconst id=process.argv[1],parent=process.argv.slice(2);\na.match(id,/^[0-9a-f]{24}$/);\na.equal(parent.length,6);\nconst names=['user','mnt','pid','net','ipc','uts'];\nfor(const [i,k] of names.entries()){\n const actual=fs.readlinkSync('/proc/self/ns/'+k);\n a.match(actual,new RegExp('^'+k+':\\\\[[0-9]+\\\\]$'));\n a.notEqual(actual,parent[i]);\n}\na.deepEqual(Object.keys(process.env).sort(),['HOME','LANG','LC_ALL','PATH']);\nfor(const p of ['/home','/root','/run/user','/tmp/p5'])a.equal(fs.existsSync(p),false);\na.match(fs.readFileSync('/proc/self/status','utf8'),/^CapEff:\\s*0+$/m);\nconst mounts=fs.readFileSync('/proc/self/mountinfo','utf8').split('\\n').map(s=>s.split(' ')).filter(x=>x[4]==='/usr');\na.equal(mounts.length,1);a.ok(mounts[0][5].split(',').includes('ro'));\nconst {handle}=require('./zenodo-credential-worker-offline.js');\nconst digest=require('node:crypto').createHash('sha256').update('P6-SYNTHETIC-'+id).digest('hex');\nconst now=Date.now();\nconst grant={mode:'SYNTHETIC_ONLY',origin:'https://sandbox.zenodo.org',collection:'BH-RPP',\n itemLabel:'BH-RPP-SANDBOX-v1.1',accountId:123,manifestSha256:digest,\n validFrom:new Date(now-1000).toISOString(),expiresAt:new Date(now+60000).toISOString(),\n operations:['LIST_DEPOSITIONS'],depositIds:[]};\nconst request={operation:'LIST_DEPOSITIONS',accountId:123,manifestSha256:digest,requestId:'p6-'+id};\nfunction verify(q,reason,uses){\n const res=handle(JSON.stringify({schema:'bh.rpp.r6b.p3.worker-request.v1',grant,request:q})+'\\n');\n a.deepEqual(res,{schema:'bh.rpp.r6b.p3.worker-result.v1',status:'BLOCKED',reason,\n syntheticSecretUses:uses,secretReads:0,networkRequests:0,remoteEffects:0});\n}\nverify({...request,manifestSha256:'0'.repeat(64)},'BLOCKED_OFFLINE_BROKER_DENIAL',0);\nverify(request,'BLOCKED_SYNTHETIC_CHILD_ONLY',1);\nconsole.log('P6_BROKER_SCOPED_'+id);\n"
def sha(b):return hashlib.sha256(b).hexdigest()
def clean():
    return git('-c','core.fsmonitor=false','status','--porcelain=v1','--untracked-files=all')==''
def pins():
    for p,h in PINS.items():
        f=ROOT/p
        need(f.resolve()==f and f.is_file() and sha(f.read_bytes())==h,'PIN')
def check_commit(h):
    need(git('branch','--show-current')==DEST and git('rev-parse','HEAD')==h and git('rev-parse','refs/heads/'+BRANCH)==HEAD,'IDENTITY')
    need(git('rev-list','--parents','-n','1',h)==h+' '+HEAD and git('diff','--name-status',HEAD,h)=='A\t'+P5,'COMMIT_SCOPE')
    need(git('rev-parse',h+':'+P5)==git('hash-object','--no-filters',P5),'BLOB')
    f=ROOT/P5
    need(f.resolve()==f and f.read_bytes()==SOURCE and clean(),'POSTCHECK')
    pins()
def commit():
    need(ROOT.resolve()==ROOT and ROOT.is_dir() and git('rev-parse','--show-toplevel')==str(ROOT),'CHECKOUT')
    pins()
    if git('branch','--show-current')==DEST:
        h=git('rev-parse','HEAD')
        if h!=HEAD:
            check_commit(h)
            return h
        need(clean(),'WORKTREE')
    else:
        baseline()
        need(not git('branch','--list',DEST),'BRANCH_COLLISION')
    for marker in ['MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-apply','rebase-merge','sequencer','index.lock']:
        need(not (ROOT/git('rev-parse','--git-path',marker)).exists(),'GIT_BUSY')
    f=ROOT/P5
    need(f.resolve()==f and not f.exists() and not git('ls-tree',HEAD,'--',P5),'TARGET_EXISTS')
    git('var','GIT_AUTHOR_IDENT');git('var','GIT_COMMITTER_IDENT')
    if git('branch','--show-current')==BRANCH:
        git('switch','--no-track','-c',DEST,HEAD)
    need(git('branch','--show-current')==DEST and git('rev-parse','HEAD')==HEAD and clean(),'BRANCH')
    with f.open('xb') as out:out.write(SOURCE)
    git('add','--',P5)
    need(git('diff','--cached','--name-status')=='A\t'+P5 and git('rev-parse',':'+P5)==git('hash-object','--no-filters',P5) and f.read_bytes()==SOURCE,'INDEX')
    need(git('branch','--show-current')==DEST and git('rev-parse','HEAD')==HEAD,'CHANGED')
    git('commit','--only','-m','BH-RPP R6B-P5: archive qualified synthetic lab v0.1 (requires P4 checkout)','--',P5)
    h=git('rev-parse','HEAD')
    check_commit(h)
    return h
def provider(run):
    cmd=command()
    need(cmd[-7]==WORKER and WORKER.count('secrets.token_hex(12)')==1,'WORKER')
    cmd[-7]=WORKER.replace('secrets.token_hex(12)',repr(run)).replace("print('P5_PRIVATE_SYNTHETIC_OK')","print('P6_PROVIDER_'+attrs_id)").replace("        lab()","        attrs_id=lab()").replace("            conn.close_sync(None)","            conn.close_sync(None)\n            return attrs['run']")
    return cmd
def broker(run):
    ids=[os.readlink('/proc/self/ns/'+k) for k in 'user mnt pid net ipc uts'.split()]
    args=['/usr/bin/bwrap','--unshare-user','--uid','0','--gid','0','--unshare-pid','--unshare-ipc','--unshare-net','--unshare-uts',
    '--new-session','--die-with-parent','--cap-drop','ALL','--clearenv','--unsetenv','PWD','--setenv','PATH','/usr/bin:/bin',
    '--setenv','HOME','/nonexistent','--setenv','LANG','C','--setenv','LC_ALL','C','--ro-bind','/usr','/usr',
    '--symlink','usr/lib','/lib','--symlink','usr/lib64','/lib64','--proc','/proc','--dev','/dev','--dir','/sandbox',
    '--ro-bind',str(NODE),'/sandbox/node']
    for file in ['zenodo-credential-worker-offline.js','zenodo-credential-broker-offline.js']:
        args+=['--ro-bind',str(ROOT/D/file),'/sandbox/'+file]
    return args+['--chdir','/sandbox','--','/usr/bin/env','--unset=PWD','/sandbox/node','-e',JS,run,*ids]
def proof(args,expected,label):
    r=sp.run(args,cwd='/',env=ENV,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL,timeout=30)
    if label=='PROVIDER' and r.returncode==3 and re.fullmatch(rb'BLOCKED_[A-Z_]{2,40}\n',r.stdout):
        raise ValueError(r.stdout.decode().strip())
    need(r.returncode==0 and r.stdout==(expected+'\n').encode(),label+'_RECEIPT')
def integration(h):
    run=secrets.token_hex(12)
    proof(provider(run),'P6_PROVIDER_'+run,'PROVIDER')
    print('P6_PRIVATE_PROVIDER_CLOSED=PASS',flush=True)
    check_commit(h)
    proof(broker(run),'P6_BROKER_SCOPED_'+run,'BROKER')
    check_commit(h)
    print('P6_BROKER_BINDING_DENIAL=PASS\nP6_BROKER_SYNTHETIC_ONLY=PASS\nP6_SCOPED_SEQUENCE=PASS')
def main():
    global SOURCE
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    need(len(sys.argv)==1 and os.getuid()!=0 and os.geteuid()==os.getuid(),'OPERATOR')
    need(sha(SOURCE)==DIGEST,'P5_SOURCE')
    preflight()
    need(NODE.is_file() and NODE.resolve()==NODE and NODE.stat().st_uid==os.getuid() and not NODE.stat().st_mode&0o6022,'NODE')
    need(sp.check_output([NODE,'--version'],env=ENV,timeout=4).strip()==b'v24.18.0','NODE_VERSION')
    h=commit()
    print('P5_LOCAL_VERIFIED='+h+'\nBRANCH='+DEST,flush=True)
    integration(h)
if __name__=='__main__':
    rc=0
    try:main()
    except Exception as e:
        rc=3
        code=str(e) if type(e)==ValueError and re.fullmatch('[a-zA-Z0-9_-]{1,70}',str(e)) else type(e).__name__
        print('BLOCKED='+code+'\nPRESERVE_CHECKOUT=YES')
    print('ZENODO_AUTHORIZATION=NONE\nBH_RPP_GLOBAL_GREEN=FALSE')
    sys.exit(rc)
