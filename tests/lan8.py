"""Check the actual release archives, including the URLs browsers will cache."""
import hashlib
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

LICENSE = (Path(__file__).resolve().parents[1] / 'LICENSE').read_bytes()


def names(z):
    paths = set(z.namelist())
    assert len(paths) == len(z.namelist()) and not z.testzip()
    assert all(not p.startswith('/') and '..' not in p.split('/') and '\\' not in p for p in paths)
    return paths


def player(path):
    with ZipFile(path) as z:
        files = names(z)
        assert z.read('LICENSE') == LICENSE
        assert {'web/desktop.mjs', 'tools/local_rooms.mjs', 'tools/public_server.mjs',
                'tools/udp_bridge.mjs', 'web/internet_menu.mjs', 'play.sh', 'play.bat', 'bf2/'} <= files
        assert not any(p.startswith(('bf2/', 'web/online_', 'web/rtc_', 'cloudflare/', 'tools/lan/'))
                       for p in files - {'bf2/'})
        for p in files:
            if p.endswith('.mjs'):
                assert b'bf2-signal' not in z.read(p), p
        for row in z.read('build/web/SHA256SUMS').decode().splitlines():
            digest, name = row.split()
            assert hashlib.sha256(z.read('build/web/'+name)).hexdigest() == digest
    print('Download isolation and Wasm hashes OK')


def cloud(path):
    with ZipFile(path) as z:
        assert names(z) == {'README.md', 'LICENSE', 'wrangler.jsonc', 'package.json', 'dev.vars.example',
                            'src/index.mjs', 'src/group.mjs', 'src/directory.mjs', 'quota.mjs'}
        assert z.read('LICENSE') == LICENSE
        assert json.loads(z.read('package.json'))['license'] == 'AGPL-3.0-only'
        conf = json.loads(z.read('wrangler.jsonc'))
        assert 'GROUP_SECRET' not in conf['vars']
        assert conf['durable_objects']['bindings'][0]['class_name'] == 'NetworkDirectory'
        return conf['routes'][0]['pattern']


def site(path, host):
    with ZipFile(path) as z:
        files = names(z)
        prefix = 'ReBF2/client/'
        assert z.read(prefix+'licenses/AGPL-3.0-only.txt') == LICENSE
        assert all(re.fullmatch(r'ReBF2(-isolate\.js|\.html|/launch\.css)|images/bf2\.png|'
                                r'ReBF2/client/(ZSTD-LICENSE|licenses/(?:[\w-]+|AGPL-3\.0-only)\.txt|'
                                r'(loader|worker|render_worker|io)\.mjs)', p) for p in files)
        assert z.namelist()[-1] == 'ReBF2.html'
        entry = z.read('ReBF2.html').decode()
        version = re.search(r'client/loader\.mjs\?v=([0-9a-f]{16})"', entry)[1]
        loader = z.read(prefix+'loader.mjs').decode()
        worker = z.read(prefix+'worker.mjs').decode()
        assert 'wss://'+host+'/v1' in loader and 'api.bflist.io' in loader
        assert not any(s in loader for s in ('Pair manually', 'Private PIN', 'ws://127.', 'ws://localhost'))
        assert 'worker.mjs?v='+version in loader
        for child in ('io', 'render_worker'):
            assert child+'.mjs?v='+version in worker
            assert prefix+child+'.mjs' in files
        assert 'resource2.19930724.xyz/game/battlefield2/client/' in worker
        print('Website cache keys and Worker endpoint OK', version)


if __name__ == '__main__':
    player(sys.argv[1])
    if len(sys.argv) > 2:
        site(sys.argv[2], cloud(sys.argv[3]))
