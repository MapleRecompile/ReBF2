"""Package only the deployable Worker. Never include local credentials or state."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[2]
source = root / 'cloudflare/bf2-signal'
out = root / 'build/ReBF2-signal.zip'
out.parent.mkdir(exist_ok=True)
with ZipFile(out, 'w') as bundle:
    bundle.writestr(ZipInfo('LICENSE'), (root / 'LICENSE').read_bytes(), compress_type=ZIP_DEFLATED)
    for name in ('README.md', 'wrangler.jsonc', 'package.json', 'dev.vars.example',
                 'src/index.mjs', 'src/group.mjs', 'src/directory.mjs', 'quota.mjs'):
        path = source / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(name)
        bundle.writestr(ZipInfo(name), path.read_bytes(), compress_type=ZIP_DEFLATED)
print(out.name, out.stat().st_size)
