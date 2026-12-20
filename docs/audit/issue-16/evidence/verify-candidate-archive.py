from pathlib import Path
from hashlib import sha256
import json, shutil, struct, sys, zipfile

outer,expected,commit=Path(sys.argv[1]),sys.argv[2],sys.argv[3]
def digest(p):
    with p.open('rb') as f:
        from hashlib import file_digest
        return file_digest(f,'sha256').hexdigest()
with zipfile.ZipFile(outer) as container:
    names=container.namelist()
    want='DCH-Goose16-'+commit[:7]+'-Windows-x64.zip'
    assert names==[want],names
    assert container.testzip() is None
    inner=outer.parent/want
    with container.open(want) as origin,inner.open('wb') as dest:
        shutil.copyfileobj(origin,dest)
    assert digest(inner)==expected
checks={
 'goose/Goose.exe':'432b2fde411299a34eb0b400b57190bd8aa8eedf5f788bc4fc5f3c58a2d8757d',
 'goose/resources/bin/goose.exe':'b2bce1eabef581ddb9d3c465b01b8026de4e70fca13fb5ed5cd418a95f155abf',
 'goose/resources/app.asar':'bdeabf319e0ff13c4ed675f02f2cb6ec7611163f2d8f9250bbce8ec7334fe9b4',
 'assets/lesson-svg-renderer.js':'56dfedd86710c605382144ca679654297aeeb9cd527bd15695682a639850e5d2',
}
with zipfile.ZipFile(inner) as z:
    assert z.testzip() is None
    assert z.read('DCH-BUILD-SHA.txt').decode('ascii').strip()==commit
    assert all('/../' not in '/'+n and not n.startswith(('/', '\\')) for n in z.namelist())
    must=['sidecar/dch-lesson-mcp.cjs','sidecar/dch-project-mcp.cjs','node/LICENSE','README.md','PROJECTS-PROOF.md','prepare-profile.cjs','launch-stock.cjs','assets/synthetic.html']
    for n in must:
        assert z.getinfo(n).file_size>0,n
    for n,h in checks.items():
        assert sha256(z.read(n)).hexdigest()==h,n
    for n in ('goose/Goose.exe','goose/resources/bin/goose.exe','node/node.exe'):
        header=z.read(n)[:4096]
        pe=struct.unpack_from('<I',header,0x3c)[0]
        assert header[:2]==b'MZ' and header[pe:pe+4]==b'PE\0\0' and struct.unpack_from('<H',header,pe+4)[0]==0x8664,n
    assert not any('a-11-1-2-les-a-0189' in n or n.endswith('manifest.json') and 'goose/' not in n and 'node_modules' not in n for n in z.namelist())
    inventory=json.loads(z.read('sidecar/THIRD_PARTY/inventory.json'))
    print(json.dumps({'zip':inner.name,'bytes':inner.stat().st_size,'sha256':expected,'sha':commit,'outerSha256':digest(outer),'outerAndInnerCRC':True,'windowsExeMachine':'x64','officialCoreHashesVerified':True,'thirdPartyPackageCount':len(inventory),'fileCount':len(z.namelist())},indent=2))
