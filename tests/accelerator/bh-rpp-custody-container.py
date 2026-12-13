"""Disposable container only. No host mounts except the read-only source."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time

ROOT = Path('/opt/bonushora/bh-rpp')
APP = ROOT/'tools/bh-research-publisher'
STATE = Path('/var/lib/bonushora/bh-rpp')
POLICY = Path('/etc/bonushora/bh-rpp/read-once.json')
SOCK = Path('/run/bh-rpp-custody.sock')
SLOT = STATE/'BH-RPP-LINUX-READ-01.consumed'
WORK = Path('/tmp/publisher')
PUB = 24001
SERVICE = 24002
NODE = ROOT/'bin/node'
CLI = APP/'bh-publish.js'
sha = lambda data: hashlib.sha256(data).hexdigest()


def check(ok):
    if not ok:
        raise AssertionError('custody check failed')


def as_user(args, uid=PUB, **kw):
    return subprocess.run(args, user=uid, group=uid, extra_groups=[], env={'PATH':'/usr/bin:/bin'},
                          cwd=WORK, capture_output=True, timeout=20, **kw)


def cli(*args, code=0):
    result = as_user([NODE, CLI, *args])
    check(result.returncode == code)
    return json.loads(result.stdout)


def write(name, value):
    f = WORK/name
    f.write_text(json.dumps(value, separators=(',', ':'))+'\n')
    os.chown(f, PUB, PUB)


def stamp(offset):
    return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(time.time()+offset))


def setup():
    check(not sys.flags.optimize and Path('/.dockerenv').is_file() and os.geteuid() == 0)
    check(Path('/input').is_mount() and not any(p.exists() for p in [ROOT, STATE, POLICY, SOCK, WORK]))
    os.umask(0o022)
    for sub in ['tools/bh-research-publisher', 'protocols/v2.4']:
        shutil.copytree(Path('/input')/sub, ROOT/sub)
    for sub in ['package.json','accelerator/core/containment-profile-loader.js',
                'accelerator/core/mutation-durability.js'] + [
                    'accelerator/adapters/'+n+'.js' for n in ['bh-rpp-synthetic-host','bh-rpp-host-process',
                    'bh-rpp-custody-client','bh-rpp-linux-policy','filesystem-durability-adapter',
                    'windows-native-durability-bridge']]:
        (ROOT/sub).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(Path('/input')/sub,ROOT/sub)
    NODE.parent.mkdir()
    NODE.symlink_to(shutil.which('node'))
    check(subprocess.check_output([NODE,'--version']).strip()==b'v24.18.0')
    shutil.copytree('/input/tests/accelerator/fixtures/bh-rpp-custody', WORK)
    os.chown(WORK,PUB,PUB)
    (WORK/'journal').mkdir(mode=0o700)
    os.chown(WORK/'journal',PUB,PUB)
    STATE.mkdir(parents=True,mode=0o700)
    os.chown(STATE,SERVICE,SERVICE)
    POLICY.parent.mkdir(parents=True)
    approval = cli('--simulation-request','--manifest','publication.json')['approvalRequest']
    approval['expiresAt'] = stamp(300)
    write('approval.json',approval)
    policy = dict(schema='bh.rpp.linux.offline-policy.v1', contract='BH-RPP-LINUX-READ-01',
                  operation='READ_DEPOSITION',externalEgress=False,accountId=1,
                  profileSha256='9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2',
                  hostUid=PUB,manifestSha256=approval['manifestSha256'],
                  approvalSha256=sha((WORK/'approval.json').read_bytes()),depositId=17,
                  validFrom=stamp(-2),expiresAt=approval['expiresAt'])
    POLICY.write_text(json.dumps(policy,separators=(',',':'))+'\n')
    POLICY.chmod(0o444)
    for uid in [PUB,SERVICE]:
        script = 'import os,sys; sys.exit(int(any(os.access(x,os.W_OK) for x in sys.argv[1:])))'
        check(as_user([sys.executable,'-c',script,POLICY,POLICY.parent,APP,APP/'custody',NODE.parent],uid).returncode==0)
    check(as_user([sys.executable,'-c',script,STATE,STATE.parent]).returncode==0)
    print('POLICY_AND_SOURCE_READ_ONLY=true PUBLISHER_STATE_WRITE=false',flush=True)
    args = ['--manifest','publication.json','--approval','approval.json','--journal','journal',
            '--observe','observation.json']
    for phase,kind,draft in [('UNBOUND','ABSENT',None),('CREATE_INTENT','DRAFT','17'),('DRAFT_BOUND','DRAFT','17')]:
        write('observation.json',dict(schema='bh.rpp.synthetic-observation.v1',expectedPhase=phase,
                                     kind=kind,draftId=draft,reservedDoi=None))
        cli('--simulate',*args)
    write('observation.json',dict(schema='bh.rpp.synthetic-observation.v1',expectedPhase='RESERVE_INTENT',
                                   kind='DRAFT',draftId='17',reservedDoi='10.5072/zenodo.17'))
    return ['--simulate-custodied',*args,'--platform-fixture','platforms.json']


def attempt(args,drop=False):
    # Emulate Accept=yes with a real kernel socket. Each connection gets a fresh UID-separated worker.
    with socket.socket(socket.AF_UNIX) as listener:
        listener.bind(str(SOCK))
        os.chown(SOCK,0,PUB)
        SOCK.chmod(0o660)
        listener.listen(1)
        listener.settimeout(10)
        try:
            with subprocess.Popen([NODE,CLI,*args],cwd=WORK,user=PUB,group=PUB,extra_groups=[],
                                  env={},stdout=subprocess.PIPE,stderr=subprocess.PIPE) as client:
                conn,_ = listener.accept()
                with conn:
                    worker=subprocess.run([sys.executable,'-I','-S','-B',APP/'custody/peer.py'],
                                          stdin=conn, stdout=subprocess.DEVNULL if drop else conn,
                                          cwd=ROOT,user=SERVICE,group=SERVICE,extra_groups=[],env={},timeout=10)
                    check(worker.returncode==0)
                output,_ = client.communicate(timeout=12)
                return client.returncode,json.loads(output)
        finally:
            SOCK.unlink()


if __name__=='__main__':
    args=setup()
    check(cli(*args,code=1)['reason']=='CUSTODY_UNCONFIRMED' and not SLOT.exists())
    print('MISSING_SERVICE_BLOCKED=true',flush=True)
    loss=sys.argv[1]=='loss'
    code,result=attempt(args,loss)
    check(SLOT.is_file() and SLOT.stat().st_uid==SERVICE)
    before=SLOT.read_bytes()
    check(json.loads(before)['policySha256']==sha(POLICY.read_bytes()))
    if loss:
        check(code==1 and result['reason']=='CUSTODY_UNCONFIRMED' and 'hostDecision' not in result)
    else:
        check(code==0 and result['offlineConsumption']['boundary']=='LOCAL_CUSTODY_SERVICE')
        check(result['hostDecision']['fixtureCalls']==1 and result['operationalStatus']=='BLOCKED')
    code,second=attempt(args)
    check(code==1 and second['reason']=='ALREADY_CONSUMED' and SLOT.read_bytes()==before)
    print('CASE='+sys.argv[1]+' RESTART_BLOCKED=true MARKER_UNCHANGED=true GLOBAL_GREEN=false')
