#!/usr/bin/python3
"""BH-RPP R6B-P5 v0.1. Standalone disposable synthetic provider test only.
No host bus, credential, publication, installation, Git write or fallback.
The previous P4 receipt remains scoped to P4. No production broker is wired.
"""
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
    need(r.returncode==0,'GIT_READ')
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
def validate(r):
    if r.returncode==3 and re.fullmatch(rb'BLOCKED_[A-Z_]{2,40}\n',r.stdout):
        raise ValueError(r.stdout.decode().strip()[8:])
    need(r.returncode==0 and r.stdout==b'P5_PRIVATE_SYNTHETIC_OK\n','SANDBOX_OR_RECEIPT')
def main():
    need(len(sys.argv)==1 and os.getuid()!=0 and os.geteuid()==os.getuid(),'OPERATOR')
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    baseline()
    print('P4_BASELINE='+HEAD,flush=True)
    preflight()
    print('P5_LAB=STARTING',flush=True)
    result=sp.run(command(),cwd='/',env=ENV,timeout=30,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.DEVNULL)
    validate(result)
    baseline()
    print('PRIVATE_BUS_AND_PROVIDER_PID=PASS\nSYNTHETIC_CREATE_FIND_COMPARE_DELETE=PASS\nP4_POSTCHECK=PASS\nP5_NATIVE_EPHEMERAL_SYNTHETIC=PASS')
if __name__=='__main__':
    rc=0
    try:main()
    except Exception as e:
        msg=str(e) if type(e)==ValueError and re.fullmatch('[A-Za-z0-9_-]{1,64}',str(e)) else type(e).__name__
        print('P5_BLOCKED='+msg)
        rc=3
    print('PERSONAL_KEYRING=OUT_OF_SCOPE\nZENODO_AUTHORIZATION=NONE\nBH_RPP_GLOBAL_GREEN=FALSE')
    sys.exit(rc)
